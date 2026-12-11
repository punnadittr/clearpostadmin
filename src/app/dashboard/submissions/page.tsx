import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Inbox, RefreshCw, Search } from 'lucide-react'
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
            dotClass: 'bg-slate-900',
        },
        {
            id: 'assessment' as const,
            label: 'Import Form',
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
        <div className="space-y-4 sm:space-y-5">
            {/* Page Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#1d4ed8]">
                        Unified Triage Inbox
                    </p>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                        All Cases
                    </h1>
                    <p className="text-sm text-slate-500">
                        รวมเคสจากทั้ง Import Assessment และ Suvarnabhumi Form เรียงจากใหม่ไปเก่า
                    </p>
                </div>
                <Button
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-xl border-slate-200 bg-white"
                    asChild
                >
                    <Link href={unifiedCasesUrl({ form, search, page })}>
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh
                    </Link>
                </Button>
            </div>

            {/* Unified Filter + List Card */}
            <div className="ops-card overflow-hidden">
                {/* Mobile-First Segmented Form Filter */}
                <div className="border-b border-slate-100 bg-slate-50/70 p-3 sm:p-4">
                    <div
                        role="tablist"
                        aria-label="Filter by form source"
                        className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/70 p-1"
                    >
                        {formTabs.map((tab) => {
                            const active = form === tab.id
                            return (
                                <Link
                                    key={tab.id}
                                    role="tab"
                                    aria-selected={active}
                                    href={unifiedCasesUrl({ form: tab.id, search, page: 1 })}
                                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
                                        active
                                            ? 'bg-white text-slate-900 shadow-sm'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    <span className={`h-2 w-2 shrink-0 rounded-full ${tab.dotClass}`} />
                                    <span className="truncate">{tab.label}</span>
                                    <span
                                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                                            active
                                                ? 'bg-slate-100 text-slate-800'
                                                : 'bg-slate-200/80 text-slate-600'
                                        }`}
                                    >
                                        {tab.count}
                                    </span>
                                </Link>
                            )
                        })}
                    </div>

                    {/* Search Bar */}
                    <form
                        action="/dashboard/submissions"
                        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                    >
                        {form !== 'all' && <input type="hidden" name="form" value={form} />}
                        <div className="relative flex-1">
                            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <Input
                                id="cases-search"
                                name="q"
                                defaultValue={search}
                                placeholder="ค้นหาชื่อ, เบอร์/อีเมล, Tracking/AWB หรือรายละเอียดสินค้า..."
                                maxLength={120}
                                className="h-11 rounded-xl border-slate-200 bg-white pl-10 text-base sm:h-10 sm:text-sm"
                            />
                        </div>
                        <div className="flex gap-2">
                            <Button
                                type="submit"
                                className="h-11 flex-1 rounded-xl bg-[#0f172a] text-white hover:bg-[#1e293b] sm:h-10 sm:flex-none"
                            >
                                ค้นหา
                            </Button>
                            {(search || form !== 'all') && (
                                <Button
                                    variant="ghost"
                                    className="h-11 rounded-xl sm:h-10"
                                    asChild
                                >
                                    <Link href="/dashboard/submissions">ล้างตัวกรอง</Link>
                                </Button>
                            )}
                        </div>
                    </form>
                </div>

                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-xs md:px-5">
                    <span className="font-semibold text-slate-800 tabular-nums">
                        {fetchError
                            ? 'Cases unavailable'
                            : `${activeTotal} ${activeTotal === 1 ? 'case' : 'cases'}`}
                    </span>
                    <span className="text-slate-500">Newest first · Bangkok time</span>
                </div>

                {fetchError ? (
                    <div role="alert" className="px-5 py-8 text-sm text-rose-700">
                        Could not load cases. Please refresh or sign in again.
                    </div>
                ) : visibleItems.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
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

                {!fetchError && activeTotal > UNIFIED_PAGE_SIZE && (
                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3.5 md:px-5">
                        {page > 1 ? (
                            <Button variant="outline" size="sm" className="h-9 rounded-xl" asChild>
                                <Link href={unifiedCasesUrl({ form, search, page: page - 1 })}>
                                    Previous
                                </Link>
                            </Button>
                        ) : (
                            <Button variant="outline" size="sm" className="h-9 rounded-xl" disabled>
                                Previous
                            </Button>
                        )}
                        <span className="text-xs font-medium text-slate-500 tabular-nums">
                            Page {page} of {pages}
                        </span>
                        {page < pages ? (
                            <Button variant="outline" size="sm" className="h-9 rounded-xl" asChild>
                                <Link href={unifiedCasesUrl({ form, search, page: page + 1 })}>
                                    Next
                                </Link>
                            </Button>
                        ) : (
                            <Button variant="outline" size="sm" className="h-9 rounded-xl" disabled>
                                Next
                            </Button>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
