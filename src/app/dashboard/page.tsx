import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { UnifiedCasesList } from '@/components/unified-cases-list'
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
} from '@/lib/unified-cases'
import type { FormSubmission } from '@/types'
import { createClient } from '@/utils/supabase/server'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Overview | Clearpost Ops' }

export default async function DashboardPage() {
    const supabase = await createClient()

    const [totalSubRes, totalSuvRes, analyzedRes, recentSubRes, recentSuvRes] = await Promise.all([
        supabase.from('form_submissions').select('id', { count: 'exact', head: true }),
        supabase.from(SUVARNABHUMI_TABLE).select('id', { count: 'exact', head: true }),
        supabase
            .from(CASE_AI_OVERVIEWS_TABLE)
            .select('case_id', { count: 'exact', head: true })
            .eq('status', 'ready'),
        supabase
            .from('form_submissions')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(12)
            .returns<FormSubmission[]>(),
        supabase
            .from(SUVARNABHUMI_TABLE)
            .select(SUVARNABHUMI_COLUMNS)
            .order('created_at', { ascending: false })
            .limit(12)
            .returns<SuvarnabhumiRequest[]>(),
    ])

    const totalSubmissions = totalSubRes.error ? 0 : (totalSubRes.count ?? 0)
    const totalSuvarnabhumi = totalSuvRes.error ? 0 : (totalSuvRes.count ?? 0)
    const analyzedCount = analyzedRes.error ? 0 : (analyzedRes.count ?? 0)

    const recentCases = mergeUnifiedCases([
        ...(recentSubRes.data || []).map(normalizeSubmissionCase),
        ...(recentSuvRes.data || []).map(normalizeSuvarnabhumiCase),
    ]).slice(0, 12)

    const aiMap = new Map<string, CaseAiOverviewDbRow>()
    const subIds = recentCases.filter((c) => c.caseType === 'submission').map((c) => c.caseId)
    const suvIds = recentCases.filter((c) => c.caseType === 'suvarnabhumi').map((c) => c.caseId)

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

    const totalCases = totalSubmissions + totalSuvarnabhumi
    const aiCoverage =
        totalCases > 0 ? Math.min(100, Math.round((analyzedCount / totalCases) * 100)) : 0

    return (
        <div className="space-y-5">
            {/* Compact Header */}
            <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    Overview
                </h1>
                <p className="text-xs text-slate-500">
                    ภาพรวมเคสล่าสุดและสถานะการวิเคราะห์ AI
                </p>
            </div>

            {/* Compact 3-Column KPI Strip */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <Link
                    href="/dashboard/submissions?form=assessment"
                    className="rounded-2xl bg-white p-3.5 ring-1 ring-slate-900/[0.06] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:ring-slate-900/[0.12] sm:p-5"
                >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:text-xs">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1d4ed8]" />
                        <span className="truncate">Import</span>
                    </div>
                    <div className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 tabular-nums sm:mt-2 sm:text-3xl">
                        {totalSubmissions}
                    </div>
                </Link>

                <Link
                    href="/dashboard/submissions?form=suvarnabhumi"
                    className="rounded-2xl bg-white p-3.5 ring-1 ring-slate-900/[0.06] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:ring-slate-900/[0.12] sm:p-5"
                >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:text-xs">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                        <span className="truncate">Suvarnabhumi</span>
                    </div>
                    <div className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 tabular-nums sm:mt-2 sm:text-3xl">
                        {totalSuvarnabhumi}
                    </div>
                </Link>

                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-slate-900/[0.06] shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:text-xs">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                        <span className="truncate">AI พร้อม</span>
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5 sm:mt-2">
                        <span className="text-xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                            {analyzedCount}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums sm:text-xs">
                            {aiCoverage}%
                        </span>
                    </div>
                </div>
            </div>

            {/* Unified Recent Cases (No Outer Box on Mobile) */}
            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                        เคสล่าสุด
                    </h2>
                    <Link
                        href="/dashboard/submissions"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1d4ed8] hover:underline"
                    >
                        ดูทั้งหมด
                        <ArrowRight className="h-3 w-3" />
                    </Link>
                </div>

                {recentCases.length === 0 ? (
                    <div className="ops-card px-5 py-10 text-center text-sm text-slate-500">
                        ยังไม่มีเคสในระบบ
                    </div>
                ) : (
                    <UnifiedCasesList items={recentCases} aiMap={aiMap} />
                )}
            </section>
        </div>
    )
}
