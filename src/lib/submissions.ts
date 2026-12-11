export const submissionCarrierLabels: Record<string, string> = {
    thaipost: 'Thailand Post',
    express: 'Express Courier',
    freight: 'Air / Sea Freight',
    handcarry: 'Hand Carry',
    undecided: 'Undecided',
}

export function getSubmissionCarrierLabel(carrier: string | null | undefined): string {
    if (!carrier) return 'Not specified'
    return submissionCarrierLabels[carrier] || carrier
}

export const submissionStatusConfig: Record<
    string,
    { label: string; badgeClass: string }
> = {
    notification: {
        label: 'Received Notice',
        badgeClass: 'border-sky-200 bg-sky-50 text-sky-700',
    },
    held: {
        label: 'Held at Customs',
        badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    },
    documents: {
        label: 'Docs Requested',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    },
    freight_arrival: {
        label: 'Freight Arrival',
        badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    },
    baggage_retained: {
        label: 'Baggage Retained',
        badgeClass: 'border-orange-200 bg-orange-50 text-orange-700',
    },
    preimport: {
        label: 'Pre-Import Check',
        badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
    },
    relocation: {
        label: 'Relocation',
        badgeClass: 'border-teal-200 bg-teal-50 text-teal-700',
    },
    Completed: {
        label: 'Completed',
        badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    },
    Pending: {
        label: 'Pending',
        badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
    },
}

export function getSubmissionStatusMeta(status: string | null | undefined) {
    const key = status || 'Pending'
    return (
        submissionStatusConfig[key] || {
            label: key,
            badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
        }
    )
}

export const submissionLicenseLabels: Record<string, string> = {
    yes: 'Has license',
    no: 'No license',
    unknown: 'Unsure',
}

export function getSubmissionLicenseLabel(license: string | null | undefined): string {
    if (!license) return 'Unknown'
    return submissionLicenseLabels[license] || license
}

export function parseSubmissionFilters(
    params: Record<string, string | string[] | undefined>,
): { search: string; status: string } {
    const single = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '')
    const status = single('status')
    // Keep user input out of PostgREST filter syntax; search matches literal text.
    const search = single('q').replace(/[^\p{L}\p{M}\p{N}@+ ._-]/gu, '').trim().slice(0, 120)
    return {
        search,
        status: Object.hasOwn(submissionStatusConfig, status) ? status : '',
    }
}

export function formatBangkokDate(value: string): string {
    return new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Bangkok',
    }).format(new Date(value))
}

export function safeExternalHttpUrl(raw: string | null | undefined): string | null {
    if (!raw) return null
    try {
        const parsed = new URL(raw.trim())
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.toString()
        }
        return null
    } catch {
        return null
    }
}

export function formatRelativeThaiTime(value: string, nowMs = Date.now()): string {
    const targetMs = Date.parse(value)
    if (!Number.isFinite(targetMs)) return 'เมื่อสักครู่'
    const diffSec = Math.max(0, Math.floor((nowMs - targetMs) / 1000))
    if (diffSec < 60) return 'เมื่อสักครู่'
    const mins = Math.floor(diffSec / 60)
    if (mins < 60) return `${mins} นาทีก่อน`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} ชั่วโมงก่อน`
    const days = Math.floor(hours / 24)
    if (days < 30) return `${days} วันที่แล้ว`
    const months = Math.floor(days / 30)
    if (months < 12) return `${months} เดือนที่แล้ว`
    const years = Math.floor(days / 365)
    return `${years} ปีที่แล้ว`
}
