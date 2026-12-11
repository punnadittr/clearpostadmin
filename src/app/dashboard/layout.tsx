import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ClearpostMark } from '@/components/brand-mark'
import { DashboardNav } from '@/components/dashboard-nav'
import { SidebarUserFooter, UserNav } from '@/components/user-nav'
import { createClient } from '@/utils/supabase/server'

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
        redirect('/login')
    }

    const [submissionsRes, suvarnabhumiRes] = await Promise.all([
        supabase.from('form_submissions').select('id', { count: 'exact', head: true }),
        supabase
            .from('suvarnabhumi_clearance_requests')
            .select('id', { count: 'exact', head: true }),
    ])

    const subCount = submissionsRes.error ? undefined : (submissionsRes.count ?? undefined)
    const suvCount = suvarnabhumiRes.error ? undefined : (suvarnabhumiRes.count ?? undefined)
    const counts = {
        totalCases:
            typeof subCount === 'number' || typeof suvCount === 'number'
                ? (subCount ?? 0) + (suvCount ?? 0)
                : undefined,
    }

    return (
        <div className="min-h-screen bg-[#f6f7f9] text-[#0f172a]">
            {/* Desktop Obsidian Command Sidebar */}
            <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-800/80 bg-[#0b1220] text-slate-100 lg:flex">
                <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
                    <Link href="/dashboard" className="flex items-center gap-2.5 text-white">
                        <ClearpostMark className="h-8 w-8 text-[#60a5fa]" />
                        <div className="leading-tight">
                            <span className="block text-sm font-bold tracking-tight">Clearpost Ops</span>
                            <span className="block text-[11px] font-medium text-slate-400">
                                Customs Console
                            </span>
                        </div>
                    </Link>
                </div>

                <div className="flex-1 overflow-y-auto px-3 py-5">
                    <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                        Workspace
                    </p>
                    <DashboardNav variant="sidebar" counts={counts} />
                </div>

                <div className="border-t border-white/10 p-3">
                    <SidebarUserFooter user={user} />
                </div>
            </aside>

            {/* Main Viewport */}
            <div className="flex min-h-screen flex-col lg:pl-64">
                {/* Mobile Top Header */}
                <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md lg:hidden">
                    <Link href="/dashboard" className="flex items-center gap-2.5 text-[#0f172a]">
                        <ClearpostMark className="h-7 w-7 text-[#1d4ed8]" />
                        <span className="text-sm font-bold tracking-tight">Clearpost Ops</span>
                    </Link>
                    <UserNav user={user} />
                </header>

                <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
                    {children}
                </main>
            </div>

            {/* Mobile Fixed Bottom Tab Bar */}
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden">
                <DashboardNav variant="bottom" counts={counts} />
            </div>
        </div>
    )
}
