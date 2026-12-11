'use client'

import { LogOut } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { signout } from '@/app/login/actions'

function getInitials(email?: string | null): string {
    if (!email) return 'AD'
    return email.slice(0, 2).toUpperCase()
}

export function UserNav({ user }: { user: User }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    className="relative h-9 w-9 rounded-full border border-slate-200/80 bg-slate-50 p-0 hover:bg-slate-100"
                    aria-label="Account menu"
                >
                    <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-[#0f172a] text-xs font-semibold text-white">
                            {getInitials(user.email)}
                        </AvatarFallback>
                    </Avatar>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-60 rounded-xl border-slate-200 p-1.5" align="end" forceMount>
                <DropdownMenuLabel className="px-2.5 py-2 font-normal">
                    <div className="flex flex-col space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Clearpost Admin
                        </p>
                        <p className="truncate text-sm font-medium text-slate-900">
                            {user.email}
                        </p>
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    onClick={() => signout()}
                    className="cursor-pointer rounded-lg px-2.5 py-2 text-sm text-rose-600 focus:bg-rose-50 focus:text-rose-700"
                >
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

export function SidebarUserFooter({ user }: { user: User }) {
    return (
        <div className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
                <Avatar className="h-8 w-8 shrink-0">
                    <AvatarFallback className="bg-[#1d4ed8] text-xs font-semibold text-white">
                        {getInitials(user.email)}
                    </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">Admin</p>
                    <p className="truncate text-[11px] text-slate-400">{user.email}</p>
                </div>
            </div>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => signout()}
                className="h-8 w-8 shrink-0 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Sign out"
                title="Sign out"
            >
                <LogOut className="h-4 w-4" />
            </Button>
        </div>
    )
}
