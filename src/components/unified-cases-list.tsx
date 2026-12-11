import Link from 'next/link'
import { ChevronRight, Paperclip } from 'lucide-react'
import { AiTriagePill } from '@/components/ai-triage-badges'
import { Badge } from '@/components/ui/badge'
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
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                Suvarnabhumi
            </span>
        )
    }

    return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#1d4ed8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1d4ed8]" />
            Import
        </span>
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
            {/* Mobile-First Standalone Cards (Zero Nested Boxes) */}
            <div className="space-y-3 md:hidden">
                {items.map((item) => {
                    const aiRow = aiMap.get(item.key)
                    const aiHeadline = parseStoredOverviewRow(aiRow)?.overview.headline

                    return (
                        <Link
                            key={item.key}
                            href={item.href}
                            className="block rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all active:scale-[0.995] active:bg-slate-50/70"
                        >
                            {/* Row 1: Form Pill + ID + Relative Time */}
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                    <FormSourceBadge caseType={item.caseType} />
                                    <span className="truncate font-mono text-xs text-slate-400">
                                        {item.displayId}
                                    </span>
                                </div>
                                <span className="shrink-0 text-xs font-medium text-slate-500 tabular-nums">
                                    {formatRelativeThaiTime(item.createdAt)}
                                </span>
                            </div>

                            {/* Row 2: Customer Name + AI Triage Pill */}
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                                <p className="min-w-0 truncate text-[15px] font-semibold tracking-tight text-slate-900">
                                    {item.fullName}
                                </p>
                                <AiTriagePill row={aiRow} className="shrink-0" />
                            </div>

                            {/* Row 3: 2-line Summary */}
                            <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-500">
                                {aiHeadline || item.description}
                            </p>

                            {/* Row 4: Quiet Metadata Footer */}
                            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-400">
                                <div className="flex min-w-0 items-center gap-1.5 truncate">
                                    <span className="truncate">{item.carrierLabel}</span>
                                    {item.trackingNumber && (
                                        <span className="truncate font-mono text-slate-500">
                                            · {item.trackingNumber}
                                        </span>
                                    )}
                                    {item.attachmentCount > 0 && (
                                        <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
                                            · <Paperclip className="inline h-3 w-3" /> {item.attachmentCount}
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
            <div className="ops-card hidden overflow-hidden md:block">
                <Table>
                    <TableHeader>
                        <TableRow className="border-slate-100 bg-slate-50/40 hover:bg-slate-50/40">
                            <TableHead className="w-[165px] pl-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
                            <TableHead className="w-10 pr-5 text-right">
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
                                    className="group border-slate-100 transition-colors hover:bg-slate-50/70"
                                >
                                    <TableCell className="py-3.5 pl-5 align-top">
                                        <div className="flex flex-col items-start gap-1.5">
                                            <FormSourceBadge caseType={item.caseType} />
                                            <Link
                                                href={item.href}
                                                className="font-mono text-xs font-medium text-slate-500 hover:text-[#1d4ed8]"
                                            >
                                                {item.displayId}
                                            </Link>
                                        </div>
                                    </TableCell>
                                    <TableCell className="max-w-52 py-3.5 align-top">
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
                                    <TableCell className="py-3.5 align-top">
                                        <span className="text-xs font-medium text-slate-700">
                                            {item.carrierLabel}
                                        </span>
                                        <p className="mt-1 font-mono text-xs text-slate-500">
                                            {item.trackingNumber || '—'}
                                        </p>
                                    </TableCell>
                                    <TableCell className="max-w-72 py-3.5 align-top whitespace-normal">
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
                                    <TableCell className="py-3.5 align-top text-xs text-slate-500 tabular-nums">
                                        {item.attachmentCount > 0 ? (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                                <Paperclip className="h-3 w-3" />
                                                {item.attachmentCount}
                                            </span>
                                        ) : (
                                            '—'
                                        )}
                                    </TableCell>
                                    <TableCell className="py-3.5 align-top text-xs tabular-nums">
                                        <span className="block font-medium text-slate-800">
                                            {formatRelativeThaiTime(item.createdAt)}
                                        </span>
                                        <span className="mt-0.5 block text-[11px] text-slate-400">
                                            {formatBangkokDate(item.createdAt)}
                                        </span>
                                    </TableCell>
                                    <TableCell className="py-3.5 pr-5 text-right align-middle">
                                        <Link
                                            href={item.href}
                                            aria-label={`Open ${item.fullName}`}
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors group-hover:bg-slate-100 group-hover:text-slate-900"
                                        >
                                            <ChevronRight className="h-4 w-4" />
                                        </Link>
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
