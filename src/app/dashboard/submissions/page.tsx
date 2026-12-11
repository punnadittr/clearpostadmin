import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Inbox, RefreshCw, Search, X } from 'lucide-react'
import { UnifiedCasesList } from '@/components/unified-cases-list'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
    CASE_AI_OVERVIEW_COLUMNS,
    CASE_AI_OVERVIEWS_TABLE,
    type CaseAiOverviewDbRow,
} from '@/lib/ai-overview'
import {
    SUVARNABHUMI_COLUMNS,
    SUVARNABHUMI_TABLE,
    type SuvarnabhumiRequest,
} from '@/lib/suvarnabhumi'
import {
    mergeUnifiedCases,
    normalizeSubmissionCase,
    normalizeSuvarnabhumiCase,
    parseUnifiedCaseFilters,
    UNIFIED_PAGE_SIZE,
    unifiedCasesUrl,
    type UnifiedCaseItem,
} from '@/lib/unified-cases'
import type { FormSubmission } from '@/types'
import { createClient } from '@/utils/supabase/server'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'All Cases | Clearpost Ops' }

export default async function SubmissionsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
    const { form, search, page } = parseUnifiedCaseFilters(await searchParams)
    const supabase = await createClient()
    const searchPattern = search ? `%${search.replace(/_/g, '\\_')}%` : null
    const searchFilter = searchPattern
        ? `full_name.ilike.${searchPattern},email.ilike.${searchPattern},whatsapp_number.ilike.${searchPattern},tracking_number.ilike.${searchPattern},item_description.ilike.${searchPattern}`
        : null

    let subCountQuery = supabase.from('form_submissions').select('id', { count: 'exact', head: true })
    let suvCountQuery = supabase.from(SUVARNABHUMI_TABLE).select('id', { count: 'exact', head: true })
    if (searchFilter) {
        subCountQuery = subCountQuery.or(searchFilter)
        suvCountQuery = suvCountQuery.or(searchFilter)
    }

    const [subCountRes, suvCountRes] = await Promise.all([subCountQuery, suvCountQuery])
    const totalAssessment = subCountRes.error ? 0 : (subCountRes.count ?? 0)
    const totalSuvarnabhumi = suvCountRes.error ? 0 : (suvCountRes.count ?? 0)
    const totalAll = totalAssessment + totalSuvarnabhumi

    const activeTotal =
        form === 'assessment'
            ? totalAssessment
            : form === 'suvarnabhumi'
              ? totalSuvarnabhumi
              : totalAll
    const pages = Math.max(1, Math.ceil(activeTotal / UNIFIED_PAGE_SIZE))
    const hasCountError = Boolean(subCountRes.error && suvCountRes.error)
    if (!hasCountError && page > pages) {
        redirect(unifiedCasesUrl({ form, search, page: pages }))
    }

    const offset = (page - 1) * UNIFIED_PAGE_SIZE
    const limitEnd = page * UNIFIED_PAGE_SIZE - 1

    let visibleItems: UnifiedCaseItem[] = []
    let fetchError = false

    if (form === 'assessment') {
        let q = supabase.from('form_submissions').select('*')
        if (searchFilter) q = q.or(searchFilter)
        const { data, error } = await q
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(offset, limitEnd)
            .returns<FormSubmission[]>()
        fetchError = Boolean(error)
        visibleItems = (data || []).map(normalizeSubmissionCase)
    } else if (form === 'suvarnabhumi') {
        let q = supabase.from(SUVARNABHUMI_TABLE).select(SUVARNABHUMI_COLUMNS)
        if (searchFilter) q = q.or(searchFilter)
        const { data, error } = await q
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(offset, limitEnd)
            .returns<SuvarnabhumiRequest[]>()
        fetchError = Boolean(error)
        visibleItems = (data || []).map(normalizeSuvarnabhumiCase)
    } else {
        const fetchLimit = page * UNIFIED_PAGE_SIZE
        let subQ = supabase.from('form_submissions').select('*')
        let suvQ = supabase.from(SUVARNABHUMI_TABLE).select(SUVARNABHUMI_COLUMNS)
        if (searchFilter) {
            subQ = subQ.or(searchFilter)
            suvQ = suvQ.or(searchFilter)
        }
        const [subRes, suvRes] = await Promise.all([
            subQ
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })
                .limit(fetchLimit)
                .returns<FormSubmission[]>(),
            suvQ
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })
                .limit(fetchLimit)
                .returns<SuvarnabhumiRequest[]>(),
        ])
        fetchError = Boolean(subRes.error && suvRes.error)
        const merged = mergeUnifiedCases([
            ...(subRes.data || []).map(normalizeSubmissionCase),
            ...(suvRes.data || []).map(normalizeSuvarnabhumiCase),
        ])
        visibleItems = merged.slice(offset, offset + UNIFIED_PAGE_SIZE)
    }

    const aiMap = new Map<string, CaseAiOverviewDbRow>()
    const subIds = visibleItems.filter((i) => i.caseType === 'submission').map((i) => i.caseId)
    const suvIds = visibleItems.filter((i) => i.caseType === 'suvarnabhumi').map((i) => i.caseId)

    const [subAiRes, suvAiRes] = await Promise.all([
        subIds.length > 0
            ? supabase
                  .from(CASE_AI_OVERVIEWS_TABLE)
                  .select(CASE_AI_OVERVIEW_COLUMNS)
                  .eq('case_type', 'submission')
                  .in('case_id', subIds)
                  .returns<CaseAiOverviewDbRow[]>()
            : Promise.resolve({ data: [] as CaseAiOverviewDbRow[] }),
        suvIds.length > 0
            ? supabase
                  .from(CASE_AI_OVERVIEWS_TABLE)
                  .select(CASE_AI_OVERVIEW_COLUMNS)
                  .eq('case_type', 'suvarnabhumi')
                  .in('case_id', suvIds)
                  .returns<CaseAiOverviewDbRow[]>()
            : Promise.resolve({ data: [] as CaseAiOverviewDbRow[] }),
    ])

    for (const row of [...(subAiRes.data || []), ...(suvAiRes.data || [])]) {
        aiMap.set(`${row.case_type}:${row.case_id}`, row)
    }

    const formTabs = [
        {
            id: 'all' as const,
            label: 'ทั้งหมด',
            count: totalAll,
            dotClass: null,
        },
        {
            id: 'assessment' as const,
            label: 'Import',
            count: totalAssessment,
            dotClass: 'bg-[#1d4ed8]',
        },
        {
            id: 'suvarnabhumi' as const,
            label: 'Suvarnabhumi',
            count: totalSuvarnabhumi,
            dotClass: 'bg-teal-500',
        },
    ]

    return (
        <div className="space-y-4">
            {/* Compact Header */}
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                    <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                        เคสทั้งหมด
                    </h1>
                    {!fetchError && (
                        <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                            {activeTotal}
                        </span>
                    )}
                </div>
                <Button
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-xl border-0 bg-white px-3 text-xs text-slate-600 ring-1 ring-slate-900/[0.08] hover:text-slate-900"
                    asChild
                >
                    <Link href={unifiedCasesUrl({ form, search, page })}>
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">รีเฟรช</span>
                    </Link>
                </Button>
            </div>

            {/* Non-truncating Horizontal Filter Pills */}
            <div
                role="tablist"
                aria-label="Filter by form source"
                className="flex items-center gap-2 overflow-x-auto pb-0.5"
            >
                {formTabs.map((tab) => {
                    const active = form === tab.id
                    return (
                        <Link
                            key={tab.id}
                            role="tab"
                            aria-selected={active}
                            href={unifiedCasesUrl({ form: tab.id, search, page: 1 })}
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-all ${
                                active
                                    ? 'bg-[#0f172a] text-white shadow-sm'
                                    : 'bg-white text-slate-600 ring-1 ring-slate-900/[0.08] hover:text-slate-900'
                            }`}
                        >
                            {tab.dotClass && (
                                <span className={`h-1.5 w-1.5 rounded-full ${tab.dotClass}`} />
                            )}
                            <span>{tab.label}</span>
                            <span
                                className={`font-mono text-[11px] tabular-nums ${
                                    active ? 'text-slate-300' : 'text-slate-400'
                                }`}
                            >
                                {tab.count}
                            </span>
                        </Link>
                    )
                })}
            </div>

            {/* Single-Row Inline Search Bar */}
            <form action="/dashboard/submissions" className="flex items-center gap-2">
                {form !== 'all' && <input type="hidden" name="form" value={form} />}
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                        id="cases-search"
                        name="q"
                        defaultValue={search}
                        placeholder="ค้นหาชื่อ, เบอร์, Tracking/AWB..."
                        maxLength={120}
                        className="h-11 rounded-xl border-0 bg-white pl-10 text-base ring-1 ring-slate-900/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:h-10 sm:text-sm"
                    />
                </div>
                <Button
                    type="submit"
                    aria-label="Search"
                    className="h-11 w-11 shrink-0 rounded-xl bg-[#0f172a] text-white hover:bg-[#1e293b] sm:h-10 sm:w-auto sm:px-4"
                >
                    <Search className="h-4 w-4 sm:hidden" />
                    <span className="hidden sm:inline">ค้นหา</span>
                </Button>
                {(search || form !== 'all') && (
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Clear filters"
                        className="h-11 w-11 shrink-0 rounded-xl text-slate-500 hover:bg-white sm:h-10 sm:w-auto sm:px-3"
                        asChild
                    >
                        <Link href="/dashboard/submissions">
                            <X className="h-4 w-4 sm:hidden" />
                            <span className="hidden sm:inline">ล้าง</span>
                        </Link>
                    </Button>
                )}
            </form>

            {/* Cases List (Standalone Mobile Cards / Desktop Table Card) */}
            {fetchError ? (
                <div role="alert" className="ops-card px-5 py-8 text-sm text-rose-700">
                    Could not load cases. Please refresh or sign in again.
                </div>
            ) : visibleItems.length === 0 ? (
                <div className="ops-card flex flex-col items-center gap-3 px-6 py-14 text-center">
                    <Inbox className="h-9 w-9 text-slate-300" />
                    <h2 className="font-semibold text-slate-900">
                        {search || form !== 'all' ? 'ไม่พบเคสที่ตรงกับเงื่อนไข' : 'ยังไม่มีเคสในระบบ'}
                    </h2>
                    <p className="max-w-sm text-sm text-slate-500">
                        {search || form !== 'all'
                            ? 'ลองเปลี่ยนคำค้นหาหรือเลือกดูจากทุกฟอร์ม'
                            : 'เคสใหม่จากทั้ง Import Assessment และ Suvarnabhumi จะแสดงที่นี่'}
                    </p>
                </div>
            ) : (
                <UnifiedCasesList items={visibleItems} aiMap={aiMap} />
            )}

            {/* Pagination */}
            {!fetchError && activeTotal > UNIFIED_PAGE_SIZE && (
                <div className="flex items-center justify-between gap-3 pt-1">
                    {page > 1 ? (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-xl border-0 bg-white ring-1 ring-slate-900/[0.08]"
                            asChild
                        >
                            <Link href={unifiedCasesUrl({ form, search, page: page - 1 })}>
                                Previous
                            </Link>
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-xl border-0 bg-white ring-1 ring-slate-900/[0.08]"
                            disabled
                        >
                            Previous
                        </Button>
                    )}
                    <span className="text-xs font-medium text-slate-500 tabular-nums">
                        Page {page} of {pages}
                    </span>
                    {page < pages ? (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-xl border-0 bg-white ring-1 ring-slate-900/[0.08]"
                            asChild
                        >
                            <Link href={unifiedCasesUrl({ form, search, page: page + 1 })}>
                                Next
                            </Link>
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-xl border-0 bg-white ring-1 ring-slate-900/[0.08]"
                            disabled
                        >
                            Next
                        </Button>
                    )}
                </div>
            )}
        </div>
    )
}
