import { submissionAttachments } from '@/lib/submission-attachments'
import { getSubmissionCarrierLabel, getSubmissionStatusMeta } from '@/lib/submissions'
import { carriers, type SuvarnabhumiRequest } from '@/lib/suvarnabhumi'
import type { FormSubmission } from '@/types'

export type UnifiedFormFilter = 'all' | 'assessment' | 'suvarnabhumi'

export const UNIFIED_PAGE_SIZE = 25

export type UnifiedCaseItem = {
    key: string
    caseType: 'submission' | 'suvarnabhumi'
    caseId: string
    displayId: string
    href: string
    createdAt: string
    fullName: string
    contactSummary: string
    carrierLabel: string
    trackingNumber: string | null
    description: string
    statusLabel: string | null
    statusBadgeClass: string | null
    attachmentCount: number
}

export function parseUnifiedCaseFilters(
    params: Record<string, string | string[] | undefined>,
): { form: UnifiedFormFilter; search: string; page: number } {
    const single = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '')
    const rawForm = single('form')
    const form: UnifiedFormFilter =
        rawForm === 'assessment' || rawForm === 'suvarnabhumi' ? rawForm : 'all'
    // Keep user input out of PostgREST filter syntax; search matches literal text.
    const search = single('q').replace(/[^\p{L}\p{M}\p{N}@+ ._-]/gu, '').trim().slice(0, 120)
    const rawPage = Number(single('page'))
    const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 100000) : 1
    return { form, search, page }
}

export function unifiedCasesUrl({
    form = 'all',
    search = '',
    page = 1,
}: {
    form?: UnifiedFormFilter
    search?: string
    page?: number
}): string {
    const params = new URLSearchParams()
    if (form !== 'all') params.set('form', form)
    if (search) params.set('q', search)
    if (page > 1) params.set('page', String(page))
    return '/dashboard/submissions' + (params.size ? `?${params}` : '')
}

export function normalizeSubmissionCase(sub: FormSubmission): UnifiedCaseItem {
    const statusMeta = getSubmissionStatusMeta(sub.current_status)
    return {
        key: `submission:${sub.id}`,
        caseType: 'submission',
        caseId: String(sub.id),
        displayId: `#${sub.id}`,
        href: `/dashboard/submissions/${sub.id}`,
        createdAt: sub.created_at,
        fullName: sub.full_name || 'Unnamed',
        contactSummary: sub.email || sub.whatsapp_number || 'No contact',
        carrierLabel: getSubmissionCarrierLabel(sub.shipping_carrier),
        trackingNumber: sub.tracking_number || null,
        description: sub.item_description || 'No description',
        statusLabel: statusMeta.label,
        statusBadgeClass: statusMeta.badgeClass,
        attachmentCount: submissionAttachments(sub).length,
    }
}

export function normalizeSuvarnabhumiCase(req: SuvarnabhumiRequest): UnifiedCaseItem {
    return {
        key: `suvarnabhumi:${req.id}`,
        caseType: 'suvarnabhumi',
        caseId: req.id,
        displayId: `SUV-${req.id.slice(0, 6).toUpperCase()}`,
        href: `/dashboard/suvarnabhumi/${req.id}`,
        createdAt: req.created_at,
        fullName: req.full_name || 'Unnamed',
        contactSummary: req.email || req.whatsapp_number || 'No contact',
        carrierLabel: carriers[req.carrier] || req.carrier,
        trackingNumber: req.tracking_number || null,
        description: req.item_description || 'No description',
        statusLabel: null,
        statusBadgeClass: null,
        attachmentCount: Array.isArray(req.attachment_paths) ? req.attachment_paths.length : 0,
    }
}

export function mergeUnifiedCases(items: UnifiedCaseItem[]): UnifiedCaseItem[] {
    return [...items].sort((a, b) => {
        const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt)
        if (Number.isFinite(diff) && diff !== 0) return diff
        return b.key.localeCompare(a.key)
    })
}
