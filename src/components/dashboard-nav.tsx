'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Inbox, LayoutDashboard } from 'lucide-react'
import { cn } from '@/lib/utils'

export type NavCounts = {
    totalCases?: number
}

const navItems = [
    {
        title: 'Overview',
        shortTitle: 'Overview',
        href: '/dashboard',
        icon: LayoutDashboard,
        countKey: null,
    },
    {
        title: 'All Cases',
        shortTitle: 'Cases',
        href: '/dashboard/submissions',
        icon: Inbox,
        countKey: 'totalCases' as const,
    },
]

export function DashboardNav({
    variant = 'sidebar',
    counts,
    className,
}: {
    variant?: 'sidebar' | 'bottom'
    counts?: NavCounts
    className?: string
}) {
    const pathname = usePathname()

    const isItemActive = (href: string) =>
        href === '/dashboard'
            ? pathname === '/dashboard'
            : pathname.startsWith('/dashboard/submissions') ||
              pathname.startsWith('/dashboard/suvarnabhumi')

    if (variant === 'bottom') {
        return (
            <nav
                aria-label="Mobile navigation"
                className={cn(
                    'grid grid-cols-2 items-stretch px-2 pb-[env(safe-area-inset-bottom)]',
                    className,
                )}
            >
                {navItems.map((item) => {
                    const active = isItemActive(item.href)
                    const count = item.countKey ? counts?.[item.countKey] : undefined
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                'relative flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors',
                                active ? 'text-[#1d4ed8]' : 'text-slate-500 hover:text-slate-900',
                            )}
                        >
                            {active && (
                                <span
                                    aria-hidden="true"
                                    className="absolute top-0 h-[2.5px] w-8 rounded-full bg-[#1d4ed8]"
                                />
                            )}
                            <div className="relative flex items-center justify-center">
                                <item.icon
                                    className={cn(
                                        'h-5 w-5 transition-transform',
                                        active && 'scale-105',
                                    )}
                                />
                                {typeof count === 'number' && count > 0 && (
                                    <span
                                        className={cn(
                                            'absolute -right-3.5 -top-1.5 rounded-full px-1.5 py-[1px] font-mono text-[9px] font-semibold leading-tight tabular-nums',
                                            active
                                                ? 'bg-[#1d4ed8] text-white'
                                                : 'bg-slate-200 text-slate-700',
                                        )}
                                    >
                                        {count > 99 ? '99+' : count}
                                    </span>
                                )}
                            </div>
                            <span className="truncate">{item.shortTitle}</span>
                        </Link>
                    )
                })}
            </nav>
        )
    }

    return (
        <nav aria-label="Sidebar navigation" className={cn('flex flex-col gap-1', className)}>
            {navItems.map((item) => {
                const active = isItemActive(item.href)
                const count = item.countKey ? counts?.[item.countKey] : undefined
                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                            'group relative flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                            active
                                ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                                : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100',
                        )}
                    >
                        {active && (
                            <span
                                aria-hidden="true"
                                className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#3b82f6]"
                            />
                        )}
                        <span className="flex items-center gap-3">
                            <item.icon
                                className={cn(
                                    'h-4 w-4 shrink-0 transition-colors',
                                    active ? 'text-[#60a5fa]' : 'text-slate-400 group-hover:text-slate-200',
                                )}
                            />
                            <span>{item.title}</span>
                        </span>
                        {typeof count === 'number' && (
                            <span
                                className={cn(
                                    'rounded-md px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums',
                                    active
                                        ? 'bg-white/15 text-white'
                                        : 'bg-white/[0.06] text-slate-400 group-hover:text-slate-200',
                                )}
                            >
                                {count}
                            </span>
                        )}
                    </Link>
                )
            })}
        </nav>
    )
}
