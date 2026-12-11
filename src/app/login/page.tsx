import { ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { ClearpostMark } from '@/components/brand-mark'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { safeNextPath } from '@/lib/login-redirect'
import { login } from './actions'
import { SubmitButton } from './submit-button'

export const metadata = {
    title: 'Sign in | Clearpost Ops',
    robots: { index: false, follow: false },
}

export default async function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; next?: string }>
}) {
    const { error, next } = await searchParams
    const nextPath = safeNextPath(next)

    return (
        <div className="min-h-screen bg-[#f6f7f9] lg:grid lg:grid-cols-2">
            {/* Desktop Left Showcase Panel */}
            <div className="hidden flex-col justify-between bg-[#0b1220] p-10 text-slate-100 lg:flex xl:p-14">
                <div className="flex items-center gap-3">
                    <ClearpostMark className="h-9 w-9 text-[#60a5fa]" />
                    <div>
                        <p className="text-base font-bold tracking-tight text-white">
                            Clearpost Ops
                        </p>
                        <p className="text-xs text-slate-400">
                            Customs Clearance Operations Console
                        </p>
                    </div>
                </div>

                <div className="max-w-md space-y-6">
                    <h1 className="text-3xl font-bold leading-tight tracking-tight text-white">
                        Precision customs triage, built for speed.
                    </h1>
                    <p className="text-sm leading-relaxed text-slate-400">
                        Review incoming import assessments and Suvarnabhumi clearance requests with automated Gemini 4 Hydrogen triage, document previews, and direct customer contact tools.
                    </p>
                    <div className="space-y-3 pt-2">
                        <div className="flex items-center gap-3 text-sm text-slate-300">
                            <Sparkles className="h-4 w-4 shrink-0 text-[#60a5fa]" />
                            <span>Automatic AI Overview &amp; missing-document detection</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-slate-300">
                            <Zap className="h-4 w-4 shrink-0 text-[#60a5fa]" />
                            <span>Instant urgency, importance &amp; difficulty scoring</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-slate-300">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-[#60a5fa]" />
                            <span>Admin-only RLS &amp; authenticated document streaming</span>
                        </div>
                    </div>
                </div>

                <p className="text-xs text-slate-500">
                    Clearpost Thailand · Internal Operations
                </p>
            </div>

            {/* Right Sign-In Form Panel */}
            <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6">
                <div className="w-full max-w-sm space-y-6">
                    {/* Mobile Brand Header */}
                    <div className="flex items-center gap-2.5 lg:hidden">
                        <ClearpostMark className="h-8 w-8 text-[#1d4ed8]" />
                        <div>
                            <p className="text-base font-bold tracking-tight text-slate-900">
                                Clearpost Ops
                            </p>
                            <p className="text-xs text-slate-500">Customs Operations Console</p>
                        </div>
                    </div>

                    <div className="ops-card p-6 sm:p-8">
                        <div className="space-y-1.5 pb-6">
                            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                                Sign in
                            </h2>
                            <p className="text-sm text-slate-500">
                                Authorized Clearpost staff only.
                            </p>
                        </div>

                        <form action={login} className="space-y-4">
                            {nextPath && <input type="hidden" name="next" value={nextPath} />}

                            {error && (
                                <div
                                    role="alert"
                                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
                                >
                                    {error}
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <Label htmlFor="email" className="text-xs font-medium text-slate-600">
                                    Email
                                </Label>
                                <Input
                                    id="email"
                                    name="email"
                                    type="email"
                                    placeholder="admin@clearpost.co.th"
                                    required
                                    className="h-11 rounded-xl border-slate-200 bg-white text-sm focus:border-[#1d4ed8] focus:ring-[#1d4ed8]"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="password"
                                    className="text-xs font-medium text-slate-600"
                                >
                                    Password
                                </Label>
                                <Input
                                    id="password"
                                    name="password"
                                    type="password"
                                    required
                                    className="h-11 rounded-xl border-slate-200 bg-white text-sm focus:border-[#1d4ed8] focus:ring-[#1d4ed8]"
                                />
                            </div>

                            <div className="pt-1">
                                <SubmitButton />
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    )
}
