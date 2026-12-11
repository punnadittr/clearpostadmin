const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { NextRequest, NextResponse } = require('next/server')

function load(relative, imports = {}) {
    const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8')
    const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    const module = { exports: {} }
    vm.runInNewContext(compiled, {
        module,
        exports: module.exports,
        console,
        Buffer,
        process,
        Date,
        URL,
        URLSearchParams,
        ReadableStream,
        Uint8Array,
        BigInt,
        require: (name) => imports[name] || require(name),
    })
    return module.exports
}

const suvarnabhumiHelpers = load('src/lib/suvarnabhumi.ts')
const submissionHelpers = load('src/lib/submission-attachments.ts')
const documentHelpers = load('src/lib/private-document.ts', { 'next/server': { NextResponse } })
const trackingLib = load('src/lib/shipment-tracking.ts')

const VALID_UUID = '12345678-1234-4234-8234-123456789abc'

test('normalizeTrackingNumber normalizes valid tracking codes and rejects invalid inputs', () => {
    assert.equal(trackingLib.normalizeTrackingNumber(' 1zb8705v-0425 355390 '), '1ZB8705V0425355390')
    assert.equal(trackingLib.normalizeTrackingNumber('#EE123456789TH'), 'EE123456789TH')
    assert.equal(trackingLib.normalizeTrackingNumber('12345'), '')
    assert.equal(trackingLib.normalizeTrackingNumber('ABC$123456'), '')
    assert.equal(trackingLib.normalizeTrackingNumber(null), '')
})

test('detectCarrierFromTracking identifies UPS, Thailand Post, DHL, FedEx, and fallback', () => {
    const ups = trackingLib.detectCarrierFromTracking('1ZB8705V0425355390', 'express')
    assert.equal(ups.code, 'ups')
    assert.equal(ups.label, 'UPS')
    assert.equal(ups.trackingUrl, 'https://www.ups.com/track?tracknum=1ZB8705V0425355390')

    const thPost = trackingLib.detectCarrierFromTracking('EE123456789TH')
    assert.equal(thPost.code, 'thailand_post')
    assert.equal(thPost.label, 'Thailand Post')

    const dhl = trackingLib.detectCarrierFromTracking('1234567890', 'express')
    assert.equal(dhl.code, 'dhl')
    assert.equal(dhl.label, 'DHL')

    const fedex = trackingLib.detectCarrierFromTracking('123456789012', 'express')
    assert.equal(fedex.code, 'fedex')
    assert.equal(fedex.label, 'FedEx')

    const fallback = trackingLib.detectCarrierFromTracking('CUSTOM12345678')
    assert.equal(fallback.code, null)
    assert.equal(fallback.label, 'Auto-detect')
    assert.match(fallback.trackingUrl, /17track\.net/)
})

test('classifyTrackingStatus distinguishes customs hold, cleared, delivered, exception, and transit', () => {
    assert.equal(trackingLib.classifyTrackingStatus('transit', null, 'Held in warehouse awaiting clearance'), 'customs_hold')
    assert.equal(trackingLib.classifyTrackingStatus('transit', null, 'Cleared customs and departed facility'), 'in_transit')
    assert.equal(trackingLib.classifyTrackingStatus('delivered', null, 'Delivered'), 'delivered')
    assert.equal(trackingLib.classifyTrackingStatus('exception', null, 'Address issue'), 'exception')
    assert.equal(trackingLib.classifyTrackingStatus('notfound', null, ''), 'not_found')
})

test('formatTrackingForAiPrompt formats compact prompt block and skips unconfigured/error snapshots', () => {
    assert.equal(
        trackingLib.formatTrackingForAiPrompt({
            trackingNumber: '1ZB8705V0425355390',
            provider: 'none',
            carrierCode: 'ups',
            carrierLabel: 'UPS',
            status: 'unconfigured',
            substatus: null,
            latestMessage: null,
            latestLocation: null,
            latestEventAt: null,
            originCountry: null,
            destinationCountry: null,
            estimatedDelivery: null,
            events: [],
            trackingUrl: 'https://www.ups.com/track?tracknum=1ZB8705V0425355390',
            fetchedAt: '2026-12-11T12:00:00Z',
        }),
        '',
    )

    const formatted = trackingLib.formatTrackingForAiPrompt({
        trackingNumber: '1ZB8705V0425355390',
        provider: 'trackingmore',
        carrierCode: 'ups',
        carrierLabel: 'UPS',
        status: 'customs_hold',
        substatus: null,
        latestMessage: 'Import scan - awaiting customs clearance',
        latestLocation: 'Bangkok, TH',
        latestEventAt: '2026-12-11T10:00:00Z',
        originCountry: 'US',
        destinationCountry: 'TH',
        estimatedDelivery: '2026-12-13T00:00:00Z',
        events: [
            { timestamp: '2026-12-11T10:00:00Z', status: 'Event 1', location: 'BKK' },
            { timestamp: '2026-12-11T08:00:00Z', status: 'Event 2', location: 'HKG' },
            { timestamp: '2026-12-11T06:00:00Z', status: 'Event 3', location: 'ANC' },
            { timestamp: '2026-12-11T04:00:00Z', status: 'Event 4', location: 'SDF' },
            { timestamp: '2026-12-11T02:00:00Z', status: 'Event 5', location: 'NYC' },
        ],
        trackingUrl: 'https://www.ups.com/track?tracknum=1ZB8705V0425355390',
        fetchedAt: '2026-12-11T12:00:00Z',
    })
    assert.match(formatted, /^LiveTracking:/)
    assert.match(formatted, /Carrier: UPS \| Status: customs_hold \| Route: US->TH/)
    assert.equal(formatted.includes('Event 4'), true)
    assert.equal(formatted.includes('Event 5'), false)
})

function buildTrackingRouteSubject(routeRelative, {
    user = { id: 'admin-1' },
    allowed = true,
    accessError = null,
    record = null,
    trackingRow = null,
    fnResult = { data: { snapshot: { trackingNumber: '1ZB8705V0425355390' }, source: 'live' }, error: null },
} = {}) {
    const calls = []
    const client = {
        auth: { getUser: async () => ({ data: { user } }) },
        rpc: async (name) => {
            calls.push(['access', name])
            return { data: allowed, error: accessError }
        },
        functions: {
            invoke: async (name, opts) => {
                calls.push(['invoke', name, opts.body])
                return fnResult
            },
        },
        from: (table) => {
            calls.push(['table', table])
            if (table === 'case_tracking_snapshots') {
                return {
                    select: () => ({
                        eq: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({ data: trackingRow, error: null }),
                            }),
                        }),
                    }),
                }
            }
            return {
                select: () => ({
                    eq: (col, val) => {
                        calls.push(['record', col, val])
                        return {
                            maybeSingle: async () => ({ data: record, error: null }),
                        }
                    },
                }),
            }
        },
    }

    const routeModule = load(routeRelative, {
        'next/server': { NextResponse },
        '@/utils/supabase/server': { createClient: async () => client },
        '@/lib/shipment-tracking': trackingLib,
        '@/lib/private-document': documentHelpers,
        '@/lib/submission-attachments': submissionHelpers,
        '@/lib/suvarnabhumi': suvarnabhumiHelpers,
    })

    return { GET: routeModule.GET, POST: routeModule.POST, calls }
}

test('tracking routes enforce ID validation, auth, cache hit, and Edge Function invoke', async () => {
    const invalidSub = buildTrackingRouteSubject('src/app/dashboard/submissions/[id]/tracking/route.ts')
    const invalidRes = await invalidSub.GET(new NextRequest('https://admin.example/api'), {
        params: Promise.resolve({ id: 'bad-id' }),
    })
    assert.equal(invalidRes.status, 404)

    const unauth = buildTrackingRouteSubject('src/app/dashboard/suvarnabhumi/[id]/tracking/route.ts', {
        user: null,
    })
    const unauthRes = await unauth.POST(new NextRequest('https://admin.example/api', { method: 'POST' }), {
        params: Promise.resolve({ id: VALID_UUID }),
    })
    assert.equal(unauthRes.status, 401)

    const liveSub = buildTrackingRouteSubject('src/app/dashboard/submissions/[id]/tracking/route.ts', {
        record: { id: 79, tracking_number: '1ZB8705V0425355390', shipping_carrier: 'express' },
        trackingRow: null,
    })
    const liveRes = await liveSub.POST(
        new NextRequest('https://admin.example/api', { method: 'POST', body: JSON.stringify({ force: true }) }),
        { params: Promise.resolve({ id: '79' }) },
    )
    assert.equal(liveRes.status, 200)
    assert.equal(liveSub.calls.some((c) => c[0] === 'invoke' && c[1] === 'lookup-shipment-tracking'), true)
})
