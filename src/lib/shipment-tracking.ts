import { z } from 'zod'

export const CASE_TRACKING_SNAPSHOTS_TABLE = 'case_tracking_snapshots'
export const CASE_TRACKING_SNAPSHOT_COLUMNS =
    'case_type,case_id,tracking_number,provider,carrier_code,carrier_label,status,snapshot,error_message,fetched_at,updated_at'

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

export type CaseTrackingSnapshotDbRow = {
    case_type: 'submission' | 'suvarnabhumi'
    case_id: string
    tracking_number: string
    provider: ShipmentTrackingProvider
    carrier_code: string | null
    carrier_label: string
    status: ShipmentTrackingStatus
    snapshot: unknown
    error_message: string | null
    fetched_at: string
    updated_at: string
}

export const shipmentTrackingEventSchema = z.object({
    timestamp: z.string().nullable(),
    status: z.string().trim().min(1),
    location: z.string().nullable(),
})

export const shipmentTrackingSnapshotSchema = z.object({
    trackingNumber: z.string().trim().min(1),
    provider: z.enum(['trackingmore', 'ship24', 'none']),
    carrierCode: z.string().nullable(),
    carrierLabel: z.string().trim().min(1),
    status: z.enum([
        'pending',
        'in_transit',
        'out_for_delivery',
        'customs_hold',
        'exception',
        'delivered',
        'not_found',
        'unconfigured',
        'error',
    ]),
    substatus: z.string().nullable(),
    latestMessage: z.string().nullable(),
    latestLocation: z.string().nullable(),
    latestEventAt: z.string().nullable(),
    originCountry: z.string().nullable(),
    destinationCountry: z.string().nullable(),
    estimatedDelivery: z.string().nullable(),
    events: z.array(shipmentTrackingEventSchema),
    trackingUrl: z.string(),
    fetchedAt: z.string().trim().min(1),
    errorMessage: z.string().nullable().optional(),
})

export function normalizeTrackingNumber(raw: string | null | undefined): string {
    if (typeof raw !== 'string') return ''
    const normalized = raw.trim().replace(/[\s#-]+/g, '').toUpperCase()
    if (normalized.length < 6 || normalized.length > 64) return ''
    if (/[^A-Z0-9]/.test(normalized)) return ''
    return normalized
}

export type DetectedCarrier = {
    trackingNumber: string
    code: string | null
    label: string
    trackingMoreCode?: string
    ship24Code?: string
    trackingUrl: string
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

export function parseStoredTrackingRow(
    row: CaseTrackingSnapshotDbRow | null | undefined,
): ShipmentTrackingSnapshot | null {
    if (!row) return null
    const parsed = shipmentTrackingSnapshotSchema.safeParse(row.snapshot)
    return parsed.success ? parsed.data : null
}
