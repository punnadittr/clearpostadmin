'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function CopyButton({
    value,
    label = 'คัดลอก',
    compact = false,
    className,
}: {
    value: string
    label?: string
    compact?: boolean
    className?: string
}) {
    const [copied, setCopied] = useState(false)

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
        } catch {
            // Ignore clipboard errors in restricted contexts.
        }
    }

    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className={cn(
                'min-h-[36px] gap-1.5 border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900',
                compact ? 'h-9 px-2.5' : 'h-9 px-3',
                copied && 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-700',
                className,
            )}
            aria-label={copied ? 'คัดลอกแล้ว' : label}
        >
            {copied ? (
                <>
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    {!compact && <span>คัดลอกแล้ว</span>}
                </>
            ) : (
                <>
                    <Copy className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    {!compact && <span>{label}</span>}
                </>
            )}
        </Button>
    )
}
