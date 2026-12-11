import { Loader2 } from 'lucide-react'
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
                        'inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700',
                        className,
                    )}
                >
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    ด่วนมาก
                </span>
            )
        }
        if (urgency.level === 'high' || readiness === 'urgent_review') {
            return (
                <span
                    className={cn(
                        'inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800',
                        className,
                    )}
                >
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    เร่งด่วน
                </span>
            )
        }
        if (readiness === 'ready') {
            return (
                <span
                    className={cn(
                        'inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700',
                        className,
                    )}
                >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    พร้อมเคลียร์
                </span>
            )
        }
        return (
            <span
                className={cn(
                    'inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600',
                    className,
                )}
            >
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                AI สรุปแล้ว
            </span>
        )
    }

    if (isActiveBackgroundJob(row)) {
        return (
            <span
                className={cn(
                    'inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700',
                    className,
                )}
            >
                <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                กำลังสรุป
            </span>
        )
    }

    return null
}
