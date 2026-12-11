import { cn } from '@/lib/utils'

export function ClearpostMark({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={cn('h-7 w-7', className)}
            aria-hidden="true"
        >
            <rect width="32" height="32" rx="8" fill="currentColor" fillOpacity="0.12" />
            <path
                d="M16 6L25 11.2V20.8L16 26L7 20.8V11.2L16 6Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
            />
            <path
                d="M7 11.2L16 16.4L25 11.2"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
            />
            <path
                d="M16 16.4V26"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
            />
        </svg>
    )
}
