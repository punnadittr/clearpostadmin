import { Loader2, Sparkles } from 'lucide-react'
import {
    isActiveBackgroundJob,
    parseStoredOverviewRow,
    type CaseAiOverviewDbRow,
} from '@/lib/ai-overview'
import { cn } from '@/lib/utils'

export function AiTriagePill({
    row,
    className,
}: {
    row: CaseAiOverviewDbRow | null | undefined
    className?: string
}) {
    const stored = parseStoredOverviewRow(row)
    if (stored) {
        const { urgency, readiness } = stored.overview
        if (urgency.level === 'critical') {
            return (
                <span
                    className={cn(
                        'inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700',
                        className,
                    )}
                >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    ด่วนมาก
                </span>
            )
        }
        if (urgency.level === 'high' || readiness === 'urgent_review') {
            return (
                <span
                    className={cn(
                        'inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800',
                        className,
                    )}
                >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    เร่งด่วน
                </span>
            )
        }
        if (readiness === 'ready') {
            return (
                <span
                    className={cn(
                        'inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700',
                        className,
                    )}
                >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    พร้อมเบื้องต้น
                </span>
            )
        }
        return (
            <span
                className={cn(
                    'inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700',
                    className,
                )}
            >
                <Sparkles className="h-3 w-3 shrink-0" />
                AI สรุปแล้ว
            </span>
        )
    }

    if (isActiveBackgroundJob(row)) {
        return (
            <span
                className={cn(
                    'inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700',
                    className,
                )}
            >
                <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                กำลังวิเคราะห์
            </span>
        )
    }

    return null
}
