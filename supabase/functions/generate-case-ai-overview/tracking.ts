import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export type ShipmentTrackingStatus =
    | 'pending'
    | 'in_transit'
    | 'out_for_delivery'
    | 'customs_hold'
    | 'exception'
    | 'delivered'
    | 'not_found'
    | 'unconfigured'
    | 'error'

export type ShipmentTrackingProvider = 'trackingmore' | 'ship24' | 'none'

export type ShipmentTrackingEvent = {
    timestamp: string | null
    status: string
    location: string | null
}

export type ShipmentTrackingSnapshot = {
    trackingNumber: string
    provider: ShipmentTrackingProvider
    carrierCode: string | null
    carrierLabel: string
    status: ShipmentTrackingStatus
    substatus: string | null
    latestMessage: string | null
    latestLocation: string | null
    latestEventAt: string | null
    originCountry: string | null
    destinationCountry: string | null
    estimatedDelivery: string | null
    events: ShipmentTrackingEvent[]
    trackingUrl: string
    fetchedAt: string
    errorMessage?: string | null
}

export type DetectedCarrier = {
    trackingNumber: string
    code: string | null
    label: string
    trackingMoreCode?: string
    ship24Code?: string
    trackingUrl: string
}

export function normalizeTrackingNumber(raw: string | null | undefined): string {
    if (typeof raw !== 'string') return ''
    const normalized = raw.trim().replace(/[\s#-]+/g, '').toUpperCase()
    if (normalized.length < 6 || normalized.length > 64) return ''
    if (/[^A-Z0-9]/.test(normalized)) return ''
    return normalized
}

export function detectCarrierFromTracking(
    rawTrackingNumber: string | null | undefined,
    hintCarrier?: string | null,
): DetectedCarrier {
    const tn = normalizeTrackingNumber(rawTrackingNumber)
    if (!tn) {
        return { trackingNumber: '', code: null, label: 'Unknown', trackingUrl: '' }
    }

    const hint = (hintCarrier || '').trim().toLowerCase()

    if (/^1Z[A-Z0-9]{16}$/.test(tn)) {
        return {
            trackingNumber: tn,
            code: 'ups',
            label: 'UPS',
            trackingMoreCode: 'ups',
            ship24Code: 'ups',
            trackingUrl: `https://www.ups.com/track?tracknum=${encodeURIComponent(tn)}`,
        }
    }

    if (/^[A-Z]{2}\d{9}TH$/.test(tn)) {
        return {
            trackingNumber: tn,
            code: 'thailand_post',
            label: 'Thailand Post',
            trackingMoreCode: 'thailand-post',
            ship24Code: 'thailand-post',
            trackingUrl: `https://track.thailandpost.co.th/?trackNumber=${encodeURIComponent(tn)}`,
        }
    }

    if (/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(tn)) {
        if (hint === 'thaipost' || hint === 'thailand_post') {
            return {
                trackingNumber: tn,
                code: 'thailand_post',
                label: 'Thailand Post',
                trackingMoreCode: 'thailand-post',
                ship24Code: 'thailand-post',
                trackingUrl: `https://track.thailandpost.co.th/?trackNumber=${encodeURIComponent(tn)}`,
            }
        }
        return {
            trackingNumber: tn,
            code: 'intl_post',
            label: 'International Post',
            trackingUrl: `https://track.thailandpost.co.th/?trackNumber=${encodeURIComponent(tn)}`,
        }
    }

    if (hint === 'dhl' || /^(JD|JJD)\d{14,20}$/.test(tn) || /^\d{10}$/.test(tn)) {
        return {
            trackingNumber: tn,
            code: 'dhl',
            label: 'DHL',
            trackingMoreCode: 'dhl',
            ship24Code: 'dhl',
            trackingUrl: `https://www.dhl.com/th-en/home/tracking.html?tracking-id=${encodeURIComponent(tn)}`,
        }
    }

    if (
        hint === 'fedex' ||
        /^\d{12}$/.test(tn) ||
        /^\d{15}$/.test(tn) ||
        /^\d{20}$/.test(tn) ||
        /^\d{22}$/.test(tn)
    ) {
        return {
            trackingNumber: tn,
            code: 'fedex',
            label: 'FedEx',
            trackingMoreCode: 'fedex',
            ship24Code: 'fedex',
            trackingUrl: `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(tn)}`,
        }
    }

    if (hint === 'tnt') {
        return {
            trackingNumber: tn,
            code: 'tnt',
            label: 'TNT',
            trackingMoreCode: 'tnt',
            ship24Code: 'tnt',
            trackingUrl: `https://www.tnt.com/express/en_th/site/tracking.html?searchType=con&cons=${encodeURIComponent(tn)}`,
        }
    }

    if (hint === 'ups') {
        return {
            trackingNumber: tn,
            code: 'ups',
            label: 'UPS',
            trackingMoreCode: 'ups',
            ship24Code: 'ups',
            trackingUrl: `https://www.ups.com/track?tracknum=${encodeURIComponent(tn)}`,
        }
    }

    if (hint === 'thaipost' || hint === 'thailand_post') {
        return {
            trackingNumber: tn,
            code: 'thailand_post',
            label: 'Thailand Post',
            trackingMoreCode: 'thailand-post',
            ship24Code: 'thailand-post',
            trackingUrl: `https://track.thailandpost.co.th/?trackNumber=${encodeURIComponent(tn)}`,
        }
    }

    return {
        trackingNumber: tn,
        code: null,
        label: 'Auto-detect',
        trackingUrl: `https://t.17track.net/en#nums=${encodeURIComponent(tn)}`,
    }
}

export function classifyTrackingStatus(
    rawStatus?: string | null,
    rawSubstatus?: string | null,
    latestMessage?: string | null,
): ShipmentTrackingStatus {
    const rawLower = (rawStatus || '').trim().toLowerCase()
    const combined = [rawStatus, rawSubstatus, latestMessage].filter(Boolean).join(' ').toLowerCase()

    if (rawLower === 'delivered' || /\bdelivered\b|นำจ่ายสำเร็จ/.test(combined)) {
        return 'delivered'
    }

    if (
        /(customs|clearance|brokerage|import scan|held in warehouse|awaiting clearance|clearance delay|documentation required|import duty|tax|ศุลกากร|ติดด่าน|รอเอกสาร|กัก)/.test(
            combined,
        ) &&
        !/(cleared customs|customs cleared|released from customs|released by customs|ปล่อยสินค้า)/.test(
            combined,
        )
    ) {
        return 'customs_hold'
    }

    if (/(out[_\s-]?for[_\s-]?delivery|pickup|ready for pickup|เตรียมนำจ่าย)/.test(combined)) {
        return 'out_for_delivery'
    }

    if (/(exception|undelivered|failed|expired|return|delay|hold|alert|ปัญหา|ตีกลับ)/.test(combined)) {
        return 'exception'
    }

    if (
        /(transit|in_transit|info_received|inforeceived|picked|arrived|departed|facility|hub|sort|รับเข้าระบบ|อยู่ระหว่างขนส่ง)/.test(
            combined,
        )
    ) {
        return 'in_transit'
    }

    if (/(notfound|not_found|not found|unknown)/.test(combined)) {
        return 'not_found'
    }

    return 'pending'
}

export function formatTrackingForAiPrompt(
    snapshot: ShipmentTrackingSnapshot | null | undefined,
): string {
    if (
        !snapshot ||
        snapshot.provider === 'none' ||
        snapshot.status === 'unconfigured' ||
        snapshot.status === 'error'
    ) {
        return ''
    }

    const routeParts = [snapshot.originCountry, snapshot.destinationCountry].filter(Boolean)
    const route = routeParts.length > 0 ? routeParts.join('->') : ''
    const lines = [
        'LiveTracking:',
        `Carrier: ${snapshot.carrierLabel} | Status: ${snapshot.status}${route ? ` | Route: ${route}` : ''}`,
    ]

    if (snapshot.latestMessage) {
        const date = snapshot.latestEventAt ? snapshot.latestEventAt.slice(0, 16).replace('T', ' ') : '-'
        const loc = snapshot.latestLocation || '-'
        const msg =
            snapshot.latestMessage.length > 140
                ? `${snapshot.latestMessage.slice(0, 137)}...`
                : snapshot.latestMessage
        lines.push(`Latest: ${date} | ${loc} | ${msg}`)
    }

    if (snapshot.estimatedDelivery) {
        lines.push(`ETA: ${snapshot.estimatedDelivery.slice(0, 10)}`)
    }

    if (snapshot.events.length > 0) {
        lines.push('RecentEvents:')
        for (const ev of snapshot.events.slice(0, 4)) {
            const date = ev.timestamp ? ev.timestamp.slice(0, 16).replace('T', ' ') : '-'
            const loc = ev.location || '-'
            const st = ev.status.length > 120 ? `${ev.status.slice(0, 117)}...` : ev.status
            lines.push(`- ${date} | ${loc} | ${st}`)
        }
    }

    return lines.join('\n')
}

function formatCourierLabelFromSlug(slug: string | null | undefined, fallback: string): string {
    const s = (slug || '').trim().toLowerCase()
    if (!s) return fallback
    if (s === 'ups') return 'UPS'
    if (s === 'dhl' || s === 'dhl-express') return 'DHL'
    if (s === 'fedex') return 'FedEx'
    if (s === 'tnt') return 'TNT'
    if (s === 'thailand-post') return 'Thailand Post'
    return s
        .split(/[-_]+/)
        .filter(Boolean)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ')
}

type TrackingMoreCheckpoint = {
    checkpoint_date?: string
    tracking_detail?: string
    substatus?: string
    location?: string
}

async function fetchFromTrackingMore(
    trackingNumber: string,
    detected: DetectedCarrier,
    apiKey: string,
): Promise<ShipmentTrackingSnapshot> {
    let courierCode = detected.trackingMoreCode
    if (!courierCode) {
        const detectRes = await fetch('https://api.trackingmore.com/v4/couriers/detect', {
            method: 'POST',
            signal: AbortSignal.timeout(8_000),
            headers: {
                'Content-Type': 'application/json',
                'Tracking-Api-Key': apiKey,
            },
            body: JSON.stringify({ tracking_number: trackingNumber }),
        })
        if (detectRes.ok) {
            const detectJson = await detectRes.json().catch(() => null)
            const firstCode = detectJson?.data?.[0]?.courier_code
            if (typeof firstCode === 'string' && firstCode.trim()) {
                courierCode = firstCode.trim()
            }
        }
    }

    const createRes = await fetch('https://api.trackingmore.com/v4/trackings/create', {
        method: 'POST',
        signal: AbortSignal.timeout(12_000),
        headers: {
            'Content-Type': 'application/json',
            'Tracking-Api-Key': apiKey,
        },
        body: JSON.stringify({
            tracking_number: trackingNumber,
            ...(courierCode ? { courier_code: courierCode } : {}),
        }),
    })

    const createJson = await createRes.json().catch(() => null)
    const metaCode = Number(createJson?.meta?.code ?? createRes.status)
    let item = createJson?.data as Record<string, unknown> | undefined

    if (metaCode === 4101 || metaCode === 4016) {
        const params = new URLSearchParams({ tracking_numbers: trackingNumber })
        if (courierCode) params.set('courier_code', courierCode)
        const getRes = await fetch(`https://api.trackingmore.com/v4/trackings/get?${params.toString()}`, {
            method: 'GET',
            signal: AbortSignal.timeout(10_000),
            headers: {
                'Content-Type': 'application/json',
                'Tracking-Api-Key': apiKey,
            },
        })
        const getJson = await getRes.json().catch(() => null)
        if (!getRes.ok && Number(getJson?.meta?.code ?? getRes.status) !== 200) {
            throw new Error(`TrackingMore GET failed: ${getRes.status}`)
        }
        const data = getJson?.data
        item = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : (data as Record<string, unknown> | undefined)
    } else if (!createRes.ok && metaCode !== 200) {
        throw new Error(`TrackingMore CREATE failed: ${metaCode} ${String(createJson?.meta?.message || '')}`)
    }

    if (!item || typeof item !== 'object') {
        throw new Error('TrackingMore returned empty data')
    }

    const destInfo = (item.destination_info as { trackinfo?: TrackingMoreCheckpoint[] } | null)?.trackinfo ?? []
    const origInfo = (item.origin_info as { trackinfo?: TrackingMoreCheckpoint[] } | null)?.trackinfo ?? []
    const rawCheckpoints = [...destInfo, ...origInfo]

    const seen = new Set<string>()
    const events: ShipmentTrackingEvent[] = []
    for (const cp of rawCheckpoints) {
        const st = (cp.tracking_detail || cp.substatus || '').trim()
        if (!st) continue
        const ts = typeof cp.checkpoint_date === 'string' && cp.checkpoint_date.trim() ? cp.checkpoint_date.trim() : null
        const loc = typeof cp.location === 'string' && cp.location.trim() ? cp.location.trim() : null
        const key = `${ts || ''}|${st}`
        if (seen.has(key)) continue
        seen.add(key)
        events.push({ timestamp: ts, status: st, location: loc })
    }

    events.sort((a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0))
    const topEvents = events.slice(0, 6)
    const latestEvent = topEvents[0] ?? null

    const deliveryStatus = typeof item.delivery_status === 'string' ? item.delivery_status : null
    const substatus = typeof item.substatus === 'string' && item.substatus.trim() ? item.substatus.trim() : null
    const latestMessage =
        latestEvent?.status ||
        (typeof item.latest_event === 'string' && item.latest_event.trim() ? item.latest_event.trim() : null) ||
        (typeof item.last_checkpoint_description === 'string' && item.last_checkpoint_description.trim()
            ? item.last_checkpoint_description.trim()
            : null)

    let status = classifyTrackingStatus(deliveryStatus, substatus, latestMessage)
    if (topEvents.length === 0 && !latestMessage) {
        status = deliveryStatus?.toLowerCase() === 'notfound' ? 'not_found' : 'pending'
    }

    const resolvedCourierSlug = typeof item.courier_code === 'string' ? item.courier_code : courierCode || detected.code
    const carrierLabel =
        detected.label === 'Auto-detect'
            ? formatCourierLabelFromSlug(resolvedCourierSlug, 'Auto-detect')
            : detected.label

    return {
        trackingNumber,
        provider: 'trackingmore',
        carrierCode: resolvedCourierSlug || null,
        carrierLabel,
        status,
        substatus,
        latestMessage,
        latestLocation: latestEvent?.location ?? null,
        latestEventAt: latestEvent?.timestamp ?? null,
        originCountry: typeof item.origin_country === 'string' && item.origin_country ? item.origin_country : null,
        destinationCountry:
            typeof item.destination_country === 'string' && item.destination_country ? item.destination_country : null,
        estimatedDelivery:
            typeof item.scheduled_delivery_date === 'string' && item.scheduled_delivery_date
                ? item.scheduled_delivery_date
                : null,
        events: topEvents,
        trackingUrl: detected.trackingUrl,
        fetchedAt: new Date().toISOString(),
        errorMessage: null,
    }
}

async function fetchFromShip24(
    trackingNumber: string,
    detected: DetectedCarrier,
    apiKey: string,
): Promise<ShipmentTrackingSnapshot> {
    const res = await fetch('https://api.ship24.com/public/v1/trackers/track', {
        method: 'POST',
        signal: AbortSignal.timeout(12_000),
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify({
            trackingNumber,
            destinationCountryCode: 'TH',
            ...(detected.ship24Code ? { courierCode: [detected.ship24Code] } : {}),
        }),
    })

    if (!res.ok) {
        const errText = await res.text().catch(() => '')
        throw new Error(`Ship24 failed: ${res.status} ${errText.slice(0, 120)}`)
    }

    const json = await res.json().catch(() => null)
    const tracking = json?.data?.trackings?.[0] as Record<string, unknown> | undefined
    const shipment = (tracking?.shipment as Record<string, unknown> | undefined) ?? {}
    const rawEvents = Array.isArray(tracking?.events) ? (tracking.events as Array<Record<string, unknown>>) : []

    const events: ShipmentTrackingEvent[] = []
    for (const ev of rawEvents) {
        const st = String(ev.status || ev.subStatus || '').trim()
        if (!st) continue
        const ts = typeof ev.occurrenceDatetime === 'string' && ev.occurrenceDatetime.trim() ? ev.occurrenceDatetime.trim() : null
        const loc = typeof ev.location === 'string' && ev.location.trim() ? ev.location.trim() : null
        events.push({ timestamp: ts, status: st, location: loc })
    }

    events.sort((a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0))
    const topEvents = events.slice(0, 6)
    const latestEvent = topEvents[0] ?? null

    const milestone = typeof shipment.statusMilestone === 'string' ? shipment.statusMilestone : null
    const statusCode = typeof shipment.statusCode === 'string' ? shipment.statusCode : null
    let status = classifyTrackingStatus(milestone || statusCode, null, latestEvent?.status)
    if (topEvents.length === 0 && !milestone) {
        status = 'not_found'
    }

    const courierSlug =
        typeof shipment.deliveringCourierCode === 'string' ? shipment.deliveringCourierCode : detected.code
    const carrierLabel =
        detected.label === 'Auto-detect'
            ? formatCourierLabelFromSlug(courierSlug, 'Auto-detect')
            : detected.label

    return {
        trackingNumber,
        provider: 'ship24',
        carrierCode: courierSlug || null,
        carrierLabel,
        status,
        substatus: statusCode,
        latestMessage: latestEvent?.status ?? null,
        latestLocation: latestEvent?.location ?? null,
        latestEventAt: latestEvent?.timestamp ?? null,
        originCountry: typeof shipment.originCountryCode === 'string' ? shipment.originCountryCode : null,
        destinationCountry: typeof shipment.destinationCountryCode === 'string' ? shipment.destinationCountryCode : null,
        estimatedDelivery: typeof shipment.scheduledDeliveryDate === 'string' ? shipment.scheduledDeliveryDate : null,
        events: topEvents,
        trackingUrl: detected.trackingUrl,
        fetchedAt: new Date().toISOString(),
        errorMessage: null,
    }
}

export async function fetchLiveTracking(
    rawTrackingNumber: string | null | undefined,
    hintCarrier?: string | null,
): Promise<ShipmentTrackingSnapshot | null> {
    const detected = detectCarrierFromTracking(rawTrackingNumber, hintCarrier)
    if (!detected.trackingNumber) return null

    const trackingMoreKey = (Deno.env.get('TRACKINGMORE_API_KEY') || '').trim()
    const ship24Key = (Deno.env.get('SHIP24_API_KEY') || '').trim()
    const preferred = (Deno.env.get('TRACKING_PROVIDER') || '').trim().toLowerCase()

    const providers: Array<{ name: 'trackingmore' | 'ship24'; key: string }> =
        preferred === 'ship24'
            ? [
                  ...(ship24Key ? [{ name: 'ship24' as const, key: ship24Key }] : []),
                  ...(trackingMoreKey ? [{ name: 'trackingmore' as const, key: trackingMoreKey }] : []),
              ]
            : [
                  ...(trackingMoreKey ? [{ name: 'trackingmore' as const, key: trackingMoreKey }] : []),
                  ...(ship24Key ? [{ name: 'ship24' as const, key: ship24Key }] : []),
              ]

    if (providers.length === 0) {
        return {
            trackingNumber: detected.trackingNumber,
            provider: 'none',
            carrierCode: detected.code,
            carrierLabel: detected.label,
            status: 'unconfigured',
            substatus: null,
            latestMessage: null,
            latestLocation: null,
            latestEventAt: null,
            originCountry: null,
            destinationCountry: null,
            estimatedDelivery: null,
            events: [],
            trackingUrl: detected.trackingUrl,
            fetchedAt: new Date().toISOString(),
            errorMessage: null,
        }
    }

    let lastError = ''
    for (const provider of providers) {
        try {
            if (provider.name === 'trackingmore') {
                return await fetchFromTrackingMore(detected.trackingNumber, detected, provider.key)
            }
            return await fetchFromShip24(detected.trackingNumber, detected, provider.key)
        } catch (err) {
            lastError = err instanceof Error ? err.message : String(err)
            console.log('[tracking-lookup]', {
                stage: 'provider_failed',
                provider: provider.name,
                trackingNumber: detected.trackingNumber,
                error: lastError.slice(0, 200),
            })
        }
    }

    return {
        trackingNumber: detected.trackingNumber,
        provider: providers[0].name,
        carrierCode: detected.code,
        carrierLabel: detected.label,
        status: 'error',
        substatus: null,
        latestMessage: null,
        latestLocation: null,
        latestEventAt: null,
        originCountry: null,
        destinationCountry: null,
        estimatedDelivery: null,
        events: [],
        trackingUrl: detected.trackingUrl,
        fetchedAt: new Date().toISOString(),
        errorMessage: 'ไม่สามารถดึงข้อมูลจากผู้ให้บริการ Tracking API ได้ชั่วคราว กรุณาลองใหม่อีกครั้ง',
    }
}

export async function resolveCaseTrackingSnapshot(
    supabaseAdmin: SupabaseClient,
    params: {
        caseType: 'submission' | 'suvarnabhumi'
        caseId: string
        trackingNumber: string | null | undefined
        carrierHint?: string | null
        force?: boolean
        maxCacheAgeMinutes?: number
    },
): Promise<{ snapshot: ShipmentTrackingSnapshot; source: 'cache' | 'live' | 'unconfigured' } | null> {
    const normalized = normalizeTrackingNumber(params.trackingNumber)
    if (!normalized) return null

    const maxAgeMs = (params.maxCacheAgeMinutes ?? 60) * 60_000

    if (!params.force) {
        const { data: cached } = await supabaseAdmin
            .from('case_tracking_snapshots')
            .select('tracking_number, provider, status, snapshot, fetched_at')
            .eq('case_type', params.caseType)
            .eq('case_id', params.caseId)
            .maybeSingle()

        if (
            cached &&
            cached.tracking_number === normalized &&
            cached.provider !== 'none' &&
            cached.status !== 'error' &&
            cached.status !== 'unconfigured' &&
            Date.now() - Date.parse(String(cached.fetched_at)) < maxAgeMs
        ) {
            return {
                snapshot: cached.snapshot as ShipmentTrackingSnapshot,
                source: 'cache',
            }
        }
    }

    const snapshot = await fetchLiveTracking(normalized, params.carrierHint)
    if (!snapshot) return null

    if (snapshot.provider !== 'none' && snapshot.status !== 'error' && snapshot.status !== 'unconfigured') {
        await supabaseAdmin.from('case_tracking_snapshots').upsert(
            {
                case_type: params.caseType,
                case_id: params.caseId,
                tracking_number: snapshot.trackingNumber,
                provider: snapshot.provider,
                carrier_code: snapshot.carrierCode,
                carrier_label: snapshot.carrierLabel,
                status: snapshot.status,
                snapshot,
                error_message: null,
                fetched_at: snapshot.fetchedAt,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'case_type,case_id' },
        )
    }

    return {
        snapshot,
        source: snapshot.status === 'unconfigured' ? 'unconfigured' : 'live',
    }
}
