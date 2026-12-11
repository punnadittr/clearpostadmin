import Link from 'next/link'
import { ArrowRight, ChevronRight, FileText, Paperclip, Plane } from 'lucide-react'
import { AiTriagePill } from '@/components/ai-triage-badges'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { parseStoredOverviewRow, type CaseAiOverviewDbRow } from '@/lib/ai-overview'
import { formatBangkokDate, formatRelativeThaiTime } from '@/lib/submissions'
import type { UnifiedCaseItem } from '@/lib/unified-cases'

function FormSourceBadge({ caseType }: { caseType: UnifiedCaseItem['caseType'] }) {
    if (caseType === 'suvarnabhumi') {
        return (
            <Badge
                variant="outline"
                className="gap-1 border-teal-200/90 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700"
            >
                <Plane className="h-3 w-3 shrink-0" />
                Suvarnabhumi
            </Badge>
        )
    }

    return (
        <Badge
            variant="outline"
            className="gap-1 border-blue-200/90 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#1d4ed8]"
        >
            <FileText className="h-3 w-3 shrink-0" />
            Import Form
        </Badge>
    )
}

export function UnifiedCasesList({
    items,
    aiMap,
}: {
    items: UnifiedCaseItem[]
    aiMap: Map<string, CaseAiOverviewDbRow>
}) {
    return (
        <>
            {/* Mobile-First Elevated Cards */}
            <div className="space-y-3 bg-slate-100/80 p-3 sm:p-4 md:hidden">
                {items.map((item) => {
                    const aiRow = aiMap.get(item.key)
                    const aiHeadline = parseStoredOverviewRow(aiRow)?.overview.headline
                    const accentClass =
                        item.caseType === 'suvarnabhumi'
                            ? 'border-l-teal-500'
                            : 'border-l-[#1d4ed8]'

                    return (
                        <Link
                            key={item.key}
                            href={item.href}
                            className={`block overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition-all active:scale-[0.99] active:bg-slate-50/80 ${accentClass}`}
                        >
                            {/* Card Header: Form Source + Case ID + Relative Time */}
                            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                    <FormSourceBadge caseType={item.caseType} />
                                    <span className="font-mono text-xs font-semibold text-slate-600">
                                        {item.displayId}
                                    </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-700 tabular-nums">
                                    <span>{formatRelativeThaiTime(item.createdAt)}</span>
                                    <ChevronRight className="h-4 w-4 text-slate-400" />
                                </div>
                            </div>

                            {/* Card Body: Customer + AI Pill + Summary + Status/Tracking */}
                            <div className="space-y-2 px-3.5 py-3">
                                <div className="flex items-start justify-between gap-2">
                                    <p className="min-w-0 truncate text-[15px] font-bold text-slate-900">
                                        {item.fullName}
                                    </p>
                                    <AiTriagePill row={aiRow} className="shrink-0" />
                                </div>
                                <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                                    {aiHeadline || item.description}
                                </p>
                                {(item.statusLabel || item.trackingNumber) && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        {item.statusLabel && item.statusBadgeClass && (
                                            <Badge
                                                variant="outline"
                                                className={`text-[10px] font-medium ${item.statusBadgeClass}`}
                                            >
                                                {item.statusLabel}
                                            </Badge>
                                        )}
                                        {item.trackingNumber && (
                                            <span className="max-w-[180px] truncate rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-700">
                                                {item.trackingNumber}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Card Footer: Carrier + Files + Exact Date */}
                            <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/40 px-3.5 py-2 text-[11px] text-slate-500">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span className="truncate font-medium text-slate-600">
                                        {item.carrierLabel}
                                    </span>
                                    {item.attachmentCount > 0 && (
                                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 tabular-nums">
                                            <Paperclip className="h-3 w-3" />
                                            {item.attachmentCount}
                                        </span>
                                    )}
                                </div>
                                <span className="shrink-0 tabular-nums">
                                    {formatBangkokDate(item.createdAt)}
                                </span>
                            </div>
                        </Link>
                    )
                })}
            </div>

            {/* Desktop Unified Table */}
            <div className="hidden md:block">
                <Table>
                    <TableHeader>
                        <TableRow className="border-slate-100 bg-slate-50/40 hover:bg-slate-50/40">
                            <TableHead className="w-[155px] pl-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Form &amp; Case
                            </TableHead>
                            <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Customer
                            </TableHead>
                            <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Carrier &amp; Tracking
                            </TableHead>
                            <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Summary &amp; AI
                            </TableHead>
                            <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Files
                            </TableHead>
                            <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Submitted
                            </TableHead>
                            <TableHead className="pr-5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                <span className="sr-only">Open</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {items.map((item) => {
                            const aiRow = aiMap.get(item.key)
                            const aiHeadline = parseStoredOverviewRow(aiRow)?.overview.headline
                            return (
                                <TableRow
                                    key={item.key}
                                    className="border-slate-100 transition-colors hover:bg-slate-50/70"
                                >
                                    <TableCell className="pl-5 align-top">
                                        <div className="flex flex-col items-start gap-1.5">
                                            <FormSourceBadge caseType={item.caseType} />
                                            <Link
                                                href={item.href}
                                                className="font-mono text-xs font-semibold text-[#1d4ed8] hover:underline"
                                            >
                                                {item.displayId}
                                            </Link>
                                        </div>
                                    </TableCell>
                                    <TableCell className="max-w-52 align-top">
                                        <Link
                                            href={item.href}
                                            className="block truncate font-semibold text-slate-900 hover:text-[#1d4ed8]"
                                        >
                                            {item.fullName}
                                        </Link>
                                        <p className="mt-0.5 truncate text-xs text-slate-500">
                                            {item.contactSummary}
                                        </p>
                                    </TableCell>
                                    <TableCell className="align-top">
                                        <span className="text-xs font-medium text-slate-700">
                                            {item.carrierLabel}
                                        </span>
                                        <p className="mt-1 font-mono text-xs text-slate-500">
                                            {item.trackingNumber || '—'}
                                        </p>
                                    </TableCell>
                                    <TableCell className="max-w-72 align-top whitespace-normal">
                                        <div className="space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <AiTriagePill row={aiRow} />
                                                {item.statusLabel && item.statusBadgeClass && (
                                                    <Badge
                                                        variant="outline"
                                                        className={`text-[10px] font-medium ${item.statusBadgeClass}`}
                                                    >
                                                        {item.statusLabel}
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                                                {aiHeadline || item.description}
                                            </p>
                                        </div>
                                    </TableCell>
                                    <TableCell className="align-top text-xs text-slate-500 tabular-nums">
                                        {item.attachmentCount > 0 ? (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                                <Paperclip className="h-3 w-3" />
                                                {item.attachmentCount}
                                            </span>
                                        ) : (
                                            '—'
                                        )}
                                    </TableCell>
                                    <TableCell className="align-top text-xs tabular-nums">
                                        <span className="block font-semibold text-slate-800">
                                            {formatRelativeThaiTime(item.createdAt)}
                                        </span>
                                        <span className="mt-0.5 block text-[11px] text-slate-400">
                                            {formatBangkokDate(item.createdAt)}
                                        </span>
                                    </TableCell>
                                    <TableCell className="pr-5 text-right align-top">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 rounded-lg text-xs text-[#1d4ed8] hover:bg-blue-50 hover:text-[#1d4ed8]"
                                            asChild
                                        >
                                            <Link href={item.href}>
                                                View
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
            </div>
        </>
    )
}
