import Link from 'next/link'
import { ArrowRight, FileText, Inbox, Plane, Sparkles } from 'lucide-react'
import { UnifiedCasesList } from '@/components/unified-cases-list'
import { Button } from '@/components/ui/button'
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

    const bangkokNow = new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'full',
        timeZone: 'Asia/Bangkok',
    }).format(new Date())

    return (
        <div className="space-y-6">
            {/* Command Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#1d4ed8]">
                        Operations Overview
                    </p>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                        Customs Triage Console
                    </h1>
                    <p className="text-xs text-slate-500 sm:text-sm">{bangkokNow} · Bangkok</p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        className="h-9 rounded-xl bg-[#0f172a] text-white hover:bg-[#1e293b]"
                        asChild
                    >
                        <Link href="/dashboard/submissions">
                            <Inbox className="h-3.5 w-3.5" />
                            All Cases
                        </Link>
                    </Button>
                </div>
            </div>

            {/* 3 KPI Metric Tiles */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
                <Link href="/dashboard/submissions?form=assessment" className="block">
                    <div className="ops-card ops-card-interactive h-full p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-500">
                                Import Form
                            </span>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1d4ed8]">
                                <FileText className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                            {totalSubmissions}
                        </div>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#1d4ed8]">
                            View Import Form <ArrowRight className="h-3 w-3" />
                        </p>
                    </div>
                </Link>

                <Link href="/dashboard/submissions?form=suvarnabhumi" className="block">
                    <div className="ops-card ops-card-interactive h-full p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-500">
                                Suvarnabhumi
                            </span>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                                <Plane className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                            {totalSuvarnabhumi}
                        </div>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-teal-700">
                            View Suvarnabhumi <ArrowRight className="h-3 w-3" />
                        </p>
                    </div>
                </Link>

                <div className="ops-card p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-500">AI Analyzed</span>
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1d4ed8]">
                            <Sparkles className="h-4 w-4" />
                        </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                        <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                            {analyzedCount}
                        </span>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {aiCoverage}%
                        </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Gemini 4 Hydrogen</p>
                </div>
            </div>

            {/* Unified Recent Cases (Newest First) */}
            <section className="ops-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
                    <div className="flex items-center gap-2">
                        <Inbox className="h-4 w-4 text-slate-500" />
                        <h2 className="text-sm font-semibold text-slate-900">
                            Recent Cases
                        </h2>
                        <span className="hidden text-xs text-slate-400 sm:inline">
                            · เรียงจากใหม่ไปเก่า
                        </span>
                    </div>
                    <Link
                        href="/dashboard/submissions"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1d4ed8] hover:underline"
                    >
                        View all
                        <ArrowRight className="h-3 w-3" />
                    </Link>
                </div>

                {recentCases.length === 0 ? (
                    <p className="px-5 py-10 text-center text-sm text-slate-500">
                        No cases yet.
                    </p>
                ) : (
                    <UnifiedCasesList items={recentCases} aiMap={aiMap} />
                )}
            </section>
        </div>
    )
}
