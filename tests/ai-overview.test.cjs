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
const aiLib = load('src/lib/ai-overview.ts')

const VALID_UUID = '12345678-1234-4234-8234-123456789abc'

const validOverviewJson = JSON.stringify({
    readiness: 'needs_info',
    headline: 'ลูกค้าส่งพัสดุผ่าน DHL และต้องการประเมินค่าเคลียร์',
    urgency: {
        level: 'high',
        reason: 'พัสดุติดกักกับขนส่งด่วน มีโอกาสเกิดค่าเก็บรักษา',
    },
    importance: {
        level: 'medium',
        reason: 'สินค้าทั่วไป 2 ชิ้น มูลค่าปานกลาง',
    },
    clearanceDifficulty: {
        level: 'hard',
        reason: 'อาจต้องตรวจสอบใบอนุญาต กสทช. และแบตเตอรี่ลิเธียม',
    },
    customerIntent: 'ต้องการให้ช่วยเคลียร์พัสดุที่ติดด่านและแจ้งค่าใช้จ่าย',
    itemsSummary: ['หูฟังไร้สาย 2 ชิ้น'],
    missingInfo: [
        {
            field: 'Commercial Invoice',
            reason: 'ต้องใช้ใบแจ้งหนี้เพื่อตรวจสอบมูลค่าสินค้า',
            priority: 'high',
        },
    ],
    clearanceNotes: ['ตรวจสอบว่ามีแบตเตอรี่ลิเธียมหรือไม่'],
})

test('parseCaseAiOverview validates JSON and rejects malformed payloads', () => {
    const parsed = aiLib.parseCaseAiOverview(validOverviewJson)
    assert.equal(parsed.readiness, 'needs_info')
    assert.equal(parsed.urgency.level, 'high')
    assert.equal(parsed.importance.level, 'medium')
    assert.equal(parsed.clearanceDifficulty.level, 'hard')
    assert.equal(parsed.missingInfo.length, 1)

    assert.throws(() => aiLib.parseCaseAiOverview('not-json'), /ไม่ถูกต้อง/)
    assert.throws(() => aiLib.parseCaseAiOverview(JSON.stringify({ readiness: 'unknown' })), /ไม่ครบถ้วน/)

    const badRating = JSON.parse(validOverviewJson)
    badRating.urgency = { level: 'extreme', reason: 'test' }
    assert.throws(() => aiLib.parseCaseAiOverview(JSON.stringify(badRating)), /ไม่ครบถ้วน/)

    const emptyReason = JSON.parse(validOverviewJson)
    emptyReason.clearanceDifficulty = { level: 'easy', reason: '   ' }
    assert.throws(() => aiLib.parseCaseAiOverview(JSON.stringify(emptyReason)), /ไม่ครบถ้วน/)
})

test('isActiveBackgroundJob and parseStoredOverviewRow handle DB rows safely', () => {
    const now = Date.parse('2026-12-11T06:00:00Z')

    assert.equal(aiLib.isActiveBackgroundJob({ status: 'pending', updated_at: '2026-12-11T05:59:30Z' }, now), true)
    assert.equal(aiLib.isActiveBackgroundJob({ status: 'pending', updated_at: '2026-12-11T05:55:00Z' }, now), true)
    assert.equal(aiLib.isActiveBackgroundJob({ status: 'pending', updated_at: '2026-12-11T05:49:00Z' }, now), false)
    assert.equal(aiLib.isActiveBackgroundJob({ status: 'processing', updated_at: '2026-12-11T05:57:00Z' }, now), true)
    assert.equal(aiLib.isActiveBackgroundJob({ status: 'processing', updated_at: '2026-12-11T05:55:00Z' }, now), false)
    assert.equal(aiLib.isActiveBackgroundJob({ status: 'ready', updated_at: '2026-12-11T05:59:50Z' }, now), false)

    const parsed = aiLib.parseStoredOverviewRow({
        case_type: 'submission',
        case_id: '79',
        status: 'ready',
        overview: JSON.parse(validOverviewJson),
        meta: {
            model: 'gemini-4-hydrogen',
            generatedAt: '2026-12-11T05:59:00Z',
            attachmentsAnalyzed: ['inv.pdf'],
            attachmentsSkipped: [],
        },
        error_message: null,
        created_at: '2026-12-11T05:59:00Z',
        updated_at: '2026-12-11T05:59:00Z',
    })
    assert.equal(parsed?.overview.urgency.level, 'high')
    assert.equal(aiLib.parseStoredOverviewRow({ status: 'pending', overview: null, meta: null }), null)
    assert.equal(aiLib.formatGeminiModelLabel('gemini-4-hydrogen'), 'Gemini 4 Hydrogen')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-4-hydrogen', 'HIGH'), 'Gemini 4 Hydrogen (High)')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-4-hydrogen', 'MEDIUM'), 'Gemini 4 Hydrogen (Medium)')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-3.8-flash', 'HIGH'), 'Gemini 3.8 Flash (High)')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-3.8-flash'), 'Gemini 3.8 Flash')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-4-neon'), 'Gemini 4 Neon')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-3.5-flash-lite'), 'Gemini 3.5 Flash-Lite')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-3.5-flash-lite', 'HIGH'), 'Gemini 3.5 Flash-Lite (High)')
    assert.equal(aiLib.formatGeminiModelLabel(null), 'Gemini 4 Hydrogen')
    assert.equal(aiLib.formatGeminiModelLabel('gemini-4-pro-exp'), 'Gemini 4 Pro Exp')
    assert.equal(aiLib.isFallbackGeminiModel('gemini-3.8-flash'), true)
    assert.equal(aiLib.isFallbackGeminiModel('gemini-3.5-flash-lite'), true)
    assert.equal(aiLib.isFallbackGeminiModel('gemini-4-hydrogen'), false)
    assert.equal(aiLib.isFallbackGeminiModel(null), false)
    assert.equal(aiLib.isFallbackGeminiModel(undefined), false)
    assert.equal(aiLib.isFallbackGeminiModel(''), false)
})

function buildRouteSubject(routeRelative, {
    user = { id: 'admin-1' },
    allowed = true,
    accessError = null,
    record = null,
    readError = null,
    aiRow = null,
    aiReadError = null,
    upsertError = null,
} = {}) {
    const calls = []
    const client = {
        auth: { getUser: async () => ({ data: { user } }) },
        rpc: async (name) => {
            calls.push(['access', name])
            return { data: allowed, error: accessError }
        },
        from: (table) => {
            calls.push(['table', table])
            if (table === 'case_ai_overviews') {
                return {
                    select: () => ({
                        eq: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({ data: aiRow, error: aiReadError }),
                            }),
                        }),
                    }),
                    upsert: async (payload) => {
                        calls.push(['upsert', table, payload.case_type, payload.case_id, payload.status])
                        return { error: upsertError }
                    },
                }
            }
            return {
                select: () => ({
                    eq: (col, val) => {
                        calls.push(['record', col, val])
                        return {
                            maybeSingle: async () => ({ data: record, error: readError }),
                        }
                    },
                }),
            }
        },
    }

    const routeModule = load(routeRelative, {
        'next/server': { NextResponse },
        '@/utils/supabase/server': { createClient: async () => client },
        '@/lib/ai-overview': aiLib,
        '@/lib/private-document': documentHelpers,
        '@/lib/submission-attachments': submissionHelpers,
        '@/lib/suvarnabhumi': suvarnabhumiHelpers,
    })

    return { GET: routeModule.GET, POST: routeModule.POST, calls }
}

test('submissions and suvarnabhumi routes enforce ID validation, auth, admin RPC, and missing record checks', async () => {
    const invalidSub = buildRouteSubject('src/app/dashboard/submissions/[id]/ai-overview/route.ts')
    const invalidSubRes = await invalidSub.POST(new NextRequest('https://admin.example/api', { method: 'POST' }), {
        params: Promise.resolve({ id: 'invalid-id' }),
    })
    assert.equal(invalidSubRes.status, 404)
    assert.equal(invalidSub.calls.length, 0)

    const invalidSuv = buildRouteSubject('src/app/dashboard/suvarnabhumi/[id]/ai-overview/route.ts')
    const invalidSuvRes = await invalidSuv.GET(new NextRequest('https://admin.example/api'), {
        params: Promise.resolve({ id: 'not-a-uuid' }),
    })
    assert.equal(invalidSuvRes.status, 404)
    assert.equal(invalidSuv.calls.length, 0)

    for (const [cfg, expectedStatus] of [
        [{ user: null }, 401],
        [{ allowed: false }, 403],
        [{ accessError: { code: 'FAIL' } }, 503],
    ]) {
        const subj = buildRouteSubject('src/app/dashboard/submissions/[id]/ai-overview/route.ts', cfg)
        const res = await subj.POST(new NextRequest('https://admin.example/api', { method: 'POST' }), {
            params: Promise.resolve({ id: '79' }),
        })
        assert.equal(res.status, expectedStatus)
        assert.equal(res.headers.get('cache-control'), 'private, no-store')
        assert.equal(subj.calls.some((c) => c[0] === 'table'), false)
    }

    const missing = buildRouteSubject('src/app/dashboard/submissions/[id]/ai-overview/route.ts', { record: null })
    const missingRes = await missing.POST(new NextRequest('https://admin.example/api', { method: 'POST' }), {
        params: Promise.resolve({ id: '79' }),
    })
    assert.equal(missingRes.status, 404)
    assert.equal(missing.calls.some((c) => c[0] === 'upsert'), false)
})

test('POST returns 200 from DB when ready, 202 when active, and enqueues pending job when missing or forced', async () => {
    const storedRow = {
        case_type: 'submission',
        case_id: '79',
        status: 'ready',
        overview: JSON.parse(validOverviewJson),
        meta: {
            model: 'gemini-4-hydrogen',
            generatedAt: '2026-12-11T05:59:00Z',
            attachmentsAnalyzed: ['inv.pdf'],
            attachmentsSkipped: [],
        },
        error_message: null,
        created_at: '2026-12-11T05:59:00Z',
        updated_at: '2026-12-11T05:59:00Z',
    }

    const cached = buildRouteSubject('src/app/dashboard/submissions/[id]/ai-overview/route.ts', {
        record: { id: 79 },
        aiRow: storedRow,
    })
    const cachedRes = await cached.POST(new NextRequest('https://admin.example/api', { method: 'POST' }), {
        params: Promise.resolve({ id: '79' }),
    })
    assert.equal(cachedRes.status, 200)
    const cachedBody = await cachedRes.json()
    assert.equal(cachedBody.source, 'database')
    assert.equal(cached.calls.some((c) => c[0] === 'upsert'), false)

    const active = buildRouteSubject('src/app/dashboard/submissions/[id]/ai-overview/route.ts', {
        record: { id: 79 },
        aiRow: { status: 'processing', updated_at: new Date().toISOString() },
    })
    const activeRes = await active.POST(new NextRequest('https://admin.example/api', { method: 'POST' }), {
        params: Promise.resolve({ id: '79' }),
    })
    assert.equal(activeRes.status, 202)
    assert.equal(active.calls.some((c) => c[0] === 'upsert'), false)

    const missing = buildRouteSubject('src/app/dashboard/suvarnabhumi/[id]/ai-overview/route.ts', {
        record: { id: VALID_UUID },
        aiRow: null,
    })
    const missingRes = await missing.POST(new NextRequest('https://admin.example/api', { method: 'POST' }), {
        params: Promise.resolve({ id: VALID_UUID }),
    })
    assert.equal(missingRes.status, 202)
    assert.deepEqual(
        missing.calls.find((c) => c[0] === 'upsert'),
        ['upsert', 'case_ai_overviews', 'suvarnabhumi', VALID_UUID, 'pending'],
    )

    const forced = buildRouteSubject('src/app/dashboard/submissions/[id]/ai-overview/route.ts', {
        record: { id: 79 },
        aiRow: storedRow,
    })
    const forcedRes = await forced.POST(
        new NextRequest('https://admin.example/api', {
            method: 'POST',
            body: JSON.stringify({ force: true }),
        }),
        { params: Promise.resolve({ id: '79' }) },
    )
    assert.equal(forcedRes.status, 202)
    assert.deepEqual(
        forced.calls.find((c) => c[0] === 'upsert'),
        ['upsert', 'case_ai_overviews', 'submission', '79', 'pending'],
    )
})
