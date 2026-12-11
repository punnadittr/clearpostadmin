'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
    AlertCircle,
    CheckCircle2,
    ClipboardList,
    Clock,
    Database,
    FileWarning,
    Flag,
    Gauge,
    Lightbulb,
    Loader2,
    MessageSquareText,
    Package,
    Paperclip,
    RefreshCw,
    Sparkles,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
    formatGeminiModelLabel,
    isFallbackGeminiModel,
    type CaseAiOverviewResponse,
    type CaseAiOverviewStatus,
    type ClearanceDifficultyLevel,
    type ImportanceLevel,
    type UrgencyLevel,
} from '@/lib/ai-overview'

const POLL_INTERVAL_MS = 2500
const MAX_POLL_ATTEMPTS = 72

const readinessConfig = {
    ready: {
        label: 'ข้อมูลพร้อมเบื้องต้น',
        className: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-transparent',
    },
    needs_info: {
        label: 'ยังขาดข้อมูล',
        className: 'bg-amber-100 text-amber-800 hover:bg-amber-100 border-transparent',
    },
    urgent_review: {
        label: 'ต้องตรวจเพิ่มเป็นพิเศษ',
        className: 'bg-rose-100 text-rose-700 hover:bg-rose-100 border-transparent',
    },
} as const

const urgencyConfig: Record<
    UrgencyLevel,
    { label: string; score: number; surface: string; badge: string; bar: string }
> = {
    critical: {
        label: 'ด่วนมาก',
        score: 4,
        surface: 'border-rose-200/80 bg-rose-50/50',
        badge: 'bg-rose-100 text-rose-700 hover:bg-rose-100 border-transparent',
        bar: 'bg-rose-500',
    },
    high: {
        label: 'เร่งด่วน',
        score: 3,
        surface: 'border-amber-200/80 bg-amber-50/50',
        badge: 'bg-amber-100 text-amber-800 hover:bg-amber-100 border-transparent',
        bar: 'bg-amber-500',
    },
    medium: {
        label: 'ปานกลาง',
        score: 2,
        surface: 'border-sky-200/80 bg-sky-50/50',
        badge: 'bg-sky-100 text-sky-700 hover:bg-sky-100 border-transparent',
        bar: 'bg-sky-500',
    },
    low: {
        label: 'ไม่เร่งด่วน',
        score: 1,
        surface: 'border-slate-200/80 bg-slate-50/60',
        badge: 'bg-slate-100 text-slate-700 hover:bg-slate-100 border-transparent',
        bar: 'bg-slate-400',
    },
}

const importanceConfig: Record<
    ImportanceLevel,
    { label: string; score: number; surface: string; badge: string; bar: string }
> = {
    high: {
        label: 'สำคัญมาก',
        score: 3,
        surface: 'border-indigo-200/80 bg-indigo-50/50',
        badge: 'bg-indigo-100 text-indigo-700 hover:bg-indigo-100 border-transparent',
        bar: 'bg-[#1d4ed8]',
    },
    medium: {
        label: 'ปานกลาง',
        score: 2,
        surface: 'border-sky-200/80 bg-sky-50/50',
        badge: 'bg-sky-100 text-sky-700 hover:bg-sky-100 border-transparent',
        bar: 'bg-sky-500',
    },
    low: {
        label: 'ทั่วไป',
        score: 1,
        surface: 'border-slate-200/80 bg-slate-50/60',
        badge: 'bg-slate-100 text-slate-700 hover:bg-slate-100 border-transparent',
        bar: 'bg-slate-400',
    },
}

const difficultyConfig: Record<
    ClearanceDifficultyLevel,
    { label: string; score: number; surface: string; badge: string; bar: string }
> = {
    easy: {
        label: 'ง่าย',
        score: 1,
        surface: 'border-emerald-200/80 bg-emerald-50/50',
        badge: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-transparent',
        bar: 'bg-emerald-500',
    },
    moderate: {
        label: 'ปานกลาง',
        score: 2,
        surface: 'border-sky-200/80 bg-sky-50/50',
        badge: 'bg-sky-100 text-sky-700 hover:bg-sky-100 border-transparent',
        bar: 'bg-sky-500',
    },
    hard: {
        label: 'ยาก',
        score: 3,
        surface: 'border-amber-200/80 bg-amber-50/50',
        badge: 'bg-amber-100 text-amber-800 hover:bg-amber-100 border-transparent',
        bar: 'bg-amber-500',
    },
    very_hard: {
        label: 'ยากมาก',
        score: 4,
        surface: 'border-rose-200/80 bg-rose-50/50',
        badge: 'bg-rose-100 text-rose-700 hover:bg-rose-100 border-transparent',
        bar: 'bg-rose-500',
    },
}

function isValidRatedDimension(value: unknown, allowedLevels: readonly string[]): boolean {
    if (!value || typeof value !== 'object') return false
    const record = value as Record<string, unknown>
    return (
        typeof record.level === 'string' &&
        allowedLevels.includes(record.level) &&
        typeof record.reason === 'string' &&
        record.reason.trim().length > 0
    )
}

function isValidOverviewResponse(value: unknown): value is CaseAiOverviewResponse {
    if (!value || typeof value !== 'object') return false
    const record = value as Record<string, unknown>
    if (!record.overview || typeof record.overview !== 'object') return false
    if (!record.meta || typeof record.meta !== 'object') return false
    const overview = record.overview as Record<string, unknown>
    return (
        typeof overview.headline === 'string' &&
        typeof overview.customerIntent === 'string' &&
        isValidRatedDimension(overview.urgency, ['low', 'medium', 'high', 'critical']) &&
        isValidRatedDimension(overview.importance, ['low', 'medium', 'high']) &&
        isValidRatedDimension(overview.clearanceDifficulty, ['easy', 'moderate', 'hard', 'very_hard']) &&
        Array.isArray(overview.itemsSummary) &&
        Array.isArray(overview.missingInfo) &&
        Array.isArray(overview.clearanceNotes)
    )
}

function formatBangkokTimestamp(iso: string): string {
    try {
        return new Intl.DateTimeFormat('th-TH', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Bangkok',
        }).format(new Date(iso))
    } catch {
        return iso
    }
}

function LevelMeter({ total, filled, barClass }: { total: number; filled: number; barClass: string }) {
    return (
        <div className="flex gap-1.5" aria-hidden="true">
            {Array.from({ length: total }).map((_, idx) => (
                <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full ${idx < filled ? barClass : 'bg-gray-200/80'}`}
                />
            ))}
        </div>
    )
}

function computeProgressPercent(
    jobStatus: 'checking' | 'pending' | 'processing',
    elapsedSec: number,
): number {
    if (jobStatus === 'checking') return 10
    if (jobStatus === 'pending') {
        return Math.min(24, Math.round(12 + elapsedSec * 3))
    }
    return Math.min(95, Math.round(24 + 71 * (1 - Math.exp(-elapsedSec / 14))))
}

function getActiveStepIndex(
    jobStatus: 'checking' | 'pending' | 'processing',
    elapsedSec: number,
): number {
    if (jobStatus === 'checking' || jobStatus === 'pending') return 0
    if (elapsedSec < 5) return 1
    if (elapsedSec < 16) return 2
    return 3
}

const PROGRESS_STEPS = [
    'รับงานเข้าคิว',
    'อ่านเคสและไฟล์แนบ',
    'วิเคราะห์ด้วย AI',
    'บันทึกลงฐานข้อมูล',
] as const

export function CaseAiOverview({
    endpoint,
    initialData = null,
    initialStatus = null,
    initialError = null,
}: {
    endpoint: string
    initialData?: CaseAiOverviewResponse | null
    initialStatus?: CaseAiOverviewStatus | null
    initialError?: string | null
}) {
    const isInitialActive = initialStatus === 'pending' || initialStatus === 'processing'
    const [data, setData] = useState<CaseAiOverviewResponse | null>(initialData)
    const [loading, setLoading] = useState<boolean>(() => !initialData && initialStatus !== 'failed')
    const [jobStatus, setJobStatus] = useState<'checking' | 'pending' | 'processing'>(() =>
        initialStatus === 'pending' || initialStatus === 'processing' ? initialStatus : 'checking',
    )
    const [elapsedMs, setElapsedMs] = useState<number>(0)
    const [runNonce, setRunNonce] = useState<number>(0)
    const [error, setError] = useState<{ message: string; code?: string } | null>(() =>
        initialStatus === 'failed'
            ? { message: initialError || 'การวิเคราะห์อัตโนมัติไม่สำเร็จ กรุณากดลองใหม่' }
            : null,
    )
    const abortRef = useRef<AbortController | null>(null)
    const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const startPollingRef = useRef<(attempt?: number) => void>(() => {})

    const clearPolling = useCallback(() => {
        if (pollTimerRef.current) {
            clearTimeout(pollTimerRef.current)
            pollTimerRef.current = null
        }
    }, [])

    const startPolling = useCallback(
        (attempt = 0) => {
            clearPolling()
            if (attempt >= MAX_POLL_ATTEMPTS) {
                setLoading(false)
                setError({ message: 'การวิเคราะห์ในเบื้องหลังใช้เวลานานกว่าปกติ กรุณากด "สรุปใหม่"' })
                return
            }

            pollTimerRef.current = setTimeout(async () => {
                abortRef.current?.abort()
                const controller = new AbortController()
                abortRef.current = controller

                try {
                    const res = await fetch(endpoint, {
                        method: 'GET',
                        signal: controller.signal,
                    })
                    const payload = await res.json().catch(() => null)

                    if (res.status === 202) {
                        if (payload && (payload.status === 'pending' || payload.status === 'processing')) {
                            setJobStatus(payload.status)
                        }
                        startPollingRef.current(attempt + 1)
                        return
                    }

                    if (!res.ok) {
                        const message =
                            payload && typeof payload.error === 'string'
                                ? payload.error
                                : 'ไม่สามารถตรวจสอบสถานะ AI Overview ได้'
                        setLoading(false)
                        setError({ message })
                        return
                    }

                    if (payload && payload.status === 'ready' && isValidOverviewResponse(payload)) {
                        setData(payload)
                        setError(null)
                        setLoading(false)
                        return
                    }

                    if (payload && payload.status && payload.status !== 'ready') {
                        setLoading(false)
                        setError({
                            message:
                                typeof payload.error === 'string' && payload.error
                                    ? payload.error
                                    : 'การวิเคราะห์อัตโนมัติไม่สำเร็จ กรุณากดลองใหม่',
                        })
                        return
                    }

                    startPollingRef.current(attempt + 1)
                } catch (err: unknown) {
                    if (err instanceof Error && err.name === 'AbortError') return
                    setLoading(false)
                    setError({ message: 'เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง' })
                }
            }, POLL_INTERVAL_MS)
        },
        [clearPolling, endpoint],
    )

    useEffect(() => {
        startPollingRef.current = startPolling
    }, [startPolling])

    const triggerGeneration = useCallback(
        async (forceRefresh = false) => {
            clearPolling()
            abortRef.current?.abort()
            const controller = new AbortController()
            abortRef.current = controller

            setLoading(true)
            setJobStatus(forceRefresh ? 'pending' : 'checking')
            setElapsedMs(0)
            setRunNonce((n) => n + 1)
            setError(null)

            try {
                const res = await fetch(endpoint, {
                    method: 'POST',
                    signal: controller.signal,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ force: forceRefresh }),
                })

                const payload = await res.json().catch(() => null)

                if (res.status === 202) {
                    if (payload && (payload.status === 'pending' || payload.status === 'processing')) {
                        setJobStatus(payload.status)
                    } else {
                        setJobStatus('pending')
                    }
                    startPolling(0)
                    return
                }

                if (!res.ok) {
                    const message =
                        payload && typeof payload.error === 'string'
                            ? payload.error
                            : 'ไม่สามารถสรุปข้อมูลด้วย AI ได้ในขณะนี้'
                    const code =
                        payload && typeof payload.code === 'string' ? payload.code : undefined
                    setError({ message, code })
                    setLoading(false)
                    return
                }

                if (!isValidOverviewResponse(payload)) {
                    setError({ message: 'ข้อมูลสรุปจาก AI ไม่สมบูรณ์ กรุณาลองใหม่อีกครั้ง' })
                    setLoading(false)
                    return
                }

                setData(payload)
                setError(null)
                setLoading(false)
            } catch (err: unknown) {
                if (err instanceof Error && err.name === 'AbortError') {
                    return
                }
                setError({ message: 'เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง' })
                setLoading(false)
            }
        },
        [clearPolling, endpoint, startPolling],
    )

    useEffect(() => {
        if (initialData || initialStatus === 'failed') {
            return () => {
                clearPolling()
                abortRef.current?.abort()
            }
        }

        const timer = setTimeout(() => {
            if (isInitialActive) {
                startPolling(0)
            } else {
                void triggerGeneration(false)
            }
        }, 0)

        return () => {
            clearTimeout(timer)
            clearPolling()
            abortRef.current?.abort()
        }
    }, [clearPolling, initialData, initialStatus, isInitialActive, startPolling, triggerGeneration])

    useEffect(() => {
        if (!loading) return
        const startedAt = Date.now()
        const interval = setInterval(() => {
            setElapsedMs(Date.now() - startedAt)
        }, 500)
        return () => clearInterval(interval)
    }, [loading, runNonce])

    const elapsedSec = Math.floor(elapsedMs / 1000)
    const progressPercent = computeProgressPercent(jobStatus, elapsedSec)
    const activeStep = getActiveStepIndex(jobStatus, elapsedSec)

    const readiness = data ? readinessConfig[data.overview.readiness] : null
    const urgency = data ? urgencyConfig[data.overview.urgency.level] : null
    const importance = data ? importanceConfig[data.overview.importance.level] : null
    const difficulty = data ? difficultyConfig[data.overview.clearanceDifficulty.level] : null

    return (
        <Card className="ops-card gap-0 overflow-hidden border-slate-200/90 py-0">
            <div className="h-[3px] w-full bg-gradient-to-r from-[#0f172a] via-[#1d4ed8] to-[#0284c7]" />

            <CardHeader className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5 sm:px-5 sm:py-3">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                        <Sparkles className="h-4 w-4 shrink-0 text-[#1d4ed8]" />
                        <CardTitle className="shrink-0 text-sm font-semibold text-slate-900 sm:text-[15px]">
                            AI Overview
                        </CardTitle>
                        {readiness && (
                            <Badge variant="secondary" className={`${readiness.className} px-2 py-0.5 text-[11px]`}>
                                {readiness.label}
                            </Badge>
                        )}
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => triggerGeneration(true)}
                        disabled={loading}
                        aria-label="สรุปใหม่"
                        title="สรุปใหม่"
                        className="h-7 w-7 shrink-0 rounded-lg border-slate-200 bg-white p-0 text-xs text-slate-600 hover:bg-slate-50 sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span className="hidden sm:inline">สรุปใหม่</span>
                    </Button>
                </div>
            </CardHeader>

            <CardContent className="space-y-4 px-4 py-4 sm:space-y-5 sm:px-6 sm:py-5">
                {loading && (
                    <div className="space-y-4" aria-busy="true">
                        <div className="space-y-3 rounded-xl border border-blue-200/70 bg-blue-50/50 p-3.5 sm:p-4">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#1d4ed8]" />
                                    <span className="truncate text-sm font-medium text-slate-900">
                                        {PROGRESS_STEPS[activeStep]}...
                                    </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                                    <span className="text-slate-500">{elapsedSec}s</span>
                                    <span className="font-semibold text-[#1d4ed8]">{progressPercent}%</span>
                                </div>
                            </div>

                            <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#0f172a] via-[#1d4ed8] to-[#0284c7] transition-all duration-500"
                                    style={{ width: `${progressPercent}%` }}
                                />
                            </div>

                            <div className="flex flex-col gap-1 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                                <span>
                                    {jobStatus === 'pending'
                                        ? 'อยู่ในคิวรอวิเคราะห์ (จำกัดไม่เกิน 3 เคสพร้อมกันเพื่อความเสถียร)'
                                        : 'ปกติใช้เวลาประมาณ 10–25 วินาที'}
                                </span>
                                <span>ประมวลผลในเบื้องหลัง (ปิดหน้านี้ได้ ระบบจะบันทึกผลอัตโนมัติ)</span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                                {PROGRESS_STEPS.map((label, idx) => {
                                    const isDone = idx < activeStep
                                    const isCurrent = idx === activeStep
                                    return (
                                        <div
                                            key={label}
                                            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                                                isDone
                                                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                                                    : isCurrent
                                                      ? 'border-blue-200 bg-white text-[#1d4ed8] shadow-sm'
                                                      : 'border-slate-200/70 bg-white/60 text-slate-400'
                                            }`}
                                        >
                                            {isDone ? (
                                                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                                            ) : (
                                                <span
                                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                                        isCurrent ? 'animate-pulse bg-[#1d4ed8]' : 'bg-slate-300'
                                                    }`}
                                                />
                                            )}
                                            <span className="truncate">{label}</span>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <Skeleton className="h-20 w-full rounded-xl" />
                            <Skeleton className="h-20 w-full rounded-xl" />
                            <Skeleton className="h-20 w-full rounded-xl" />
                        </div>
                    </div>
                )}

                {!loading && error && (
                    <div
                        role="alert"
                        className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between"
                    >
                        <div className="flex items-start gap-2.5">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                            <div className="space-y-1">
                                <p className="font-medium">{error.message}</p>
                                <p className="text-xs text-rose-700/80">
                                    ระบบจะลองวิเคราะห์ใหม่อัตโนมัติในเบื้องหลังเป็นระยะ หรือกดลองใหม่ทันทีได้
                                </p>
                            </div>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => triggerGeneration(true)}
                            className="h-9 w-fit shrink-0 border-rose-200 bg-white text-rose-800 hover:bg-rose-50"
                        >
                            ลองใหม่
                        </Button>
                    </div>
                )}

                {!loading && !error && data && urgency && importance && difficulty && (
                    <div className="space-y-4 sm:space-y-5">
                        {/* Headline */}
                        <div className="rounded-xl border border-blue-200/70 bg-blue-50/40 p-3.5 sm:p-4">
                            <p className="break-words text-sm font-medium leading-relaxed text-slate-900 sm:text-[15px]">
                                {data.overview.headline}
                            </p>
                        </div>

                        {/* 3 Triage Assessment Cards */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            {/* Urgency */}
                            <div className={`flex flex-col gap-2.5 rounded-xl border p-3.5 ${urgency.surface}`}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#32325d]">
                                        <Clock className="h-3.5 w-3.5 shrink-0 text-[#6b7c93]" />
                                        ความเร่งด่วน
                                    </span>
                                    <Badge variant="secondary" className={urgency.badge}>
                                        {urgency.label}
                                    </Badge>
                                </div>
                                <LevelMeter total={4} filled={urgency.score} barClass={urgency.bar} />
                                <p className="break-words text-xs leading-relaxed text-[#525f7f] sm:text-[13px]">
                                    {data.overview.urgency.reason}
                                </p>
                            </div>

                            {/* Importance */}
                            <div className={`flex flex-col gap-2.5 rounded-xl border p-3.5 ${importance.surface}`}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#32325d]">
                                        <Flag className="h-3.5 w-3.5 shrink-0 text-[#6b7c93]" />
                                        ความสำคัญ
                                    </span>
                                    <Badge variant="secondary" className={importance.badge}>
                                        {importance.label}
                                    </Badge>
                                </div>
                                <LevelMeter total={3} filled={importance.score} barClass={importance.bar} />
                                <p className="break-words text-xs leading-relaxed text-[#525f7f] sm:text-[13px]">
                                    {data.overview.importance.reason}
                                </p>
                            </div>

                            {/* Clearance Difficulty */}
                            <div className={`flex flex-col gap-2.5 rounded-xl border p-3.5 ${difficulty.surface}`}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#32325d]">
                                        <Gauge className="h-3.5 w-3.5 shrink-0 text-[#6b7c93]" />
                                        ความยากในการเคลียร์
                                    </span>
                                    <Badge variant="secondary" className={difficulty.badge}>
                                        {difficulty.label}
                                    </Badge>
                                </div>
                                <LevelMeter total={4} filled={difficulty.score} barClass={difficulty.bar} />
                                <p className="break-words text-xs leading-relaxed text-[#525f7f] sm:text-[13px]">
                                    {data.overview.clearanceDifficulty.reason}
                                </p>
                            </div>
                        </div>

                        {/* Core Summary Blocks */}
                        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                            <div className="space-y-2 rounded-xl border border-gray-100 bg-gray-50/60 p-3.5 sm:p-4">
                                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b7c93]">
                                    <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                                    ลูกค้าติดต่อมาต้องการอะไร
                                </h3>
                                <p className="break-words text-sm leading-relaxed text-[#525f7f]">
                                    {data.overview.customerIntent}
                                </p>
                            </div>

                            <div className="space-y-2 rounded-xl border border-gray-100 bg-gray-50/60 p-3.5 sm:p-4">
                                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b7c93]">
                                    <Package className="h-3.5 w-3.5 shrink-0" />
                                    รายการสิ่งของในเคส
                                </h3>
                                {data.overview.itemsSummary.length > 0 ? (
                                    <ul className="list-disc space-y-1 pl-4 text-sm leading-relaxed text-[#525f7f]">
                                        {data.overview.itemsSummary.map((item, idx) => (
                                            <li key={idx} className="break-words">
                                                {item}
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="text-sm text-[#6b7c93]">ไม่พบรายละเอียดสิ่งของ</p>
                                )}
                            </div>
                        </div>

                        {/* Missing Info Checklist */}
                        <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b7c93]">
                                    <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                                    ข้อมูล/เอกสารที่ยังขาดเพื่อดำเนินการเคลียร์
                                </h3>
                                <Badge
                                    variant="outline"
                                    className={
                                        data.overview.missingInfo.length === 0
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                            : 'border-amber-200 bg-amber-50 text-amber-800'
                                    }
                                >
                                    {data.overview.missingInfo.length === 0
                                        ? 'ครบถ้วน'
                                        : `ขาด ${data.overview.missingInfo.length} รายการ`}
                                </Badge>
                            </div>

                            {data.overview.missingInfo.length === 0 ? (
                                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-sm text-emerald-800">
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                    <span>ข้อมูลและเอกสารเบื้องต้นเพียงพอสำหรับเริ่มดำเนินการเคลียร์</span>
                                </div>
                            ) : (
                                <ul className="space-y-2">
                                    {data.overview.missingInfo.map((item, idx) => (
                                        <li
                                            key={idx}
                                            className="flex flex-col gap-1.5 rounded-xl border border-gray-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-start sm:gap-3 sm:p-3.5"
                                        >
                                            <Badge
                                                variant="secondary"
                                                className={
                                                    item.priority === 'high'
                                                        ? 'w-fit shrink-0 bg-rose-100 text-rose-700 hover:bg-rose-100'
                                                        : 'w-fit shrink-0 bg-amber-100 text-amber-800 hover:bg-amber-100'
                                                }
                                            >
                                                {item.priority === 'high' ? 'สำคัญ' : 'แนะนำ'}
                                            </Badge>
                                            <div className="min-w-0 text-sm leading-relaxed">
                                                <span className="font-semibold text-[#32325d]">{item.field}: </span>
                                                <span className="break-words text-[#525f7f]">{item.reason}</span>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        {/* Clearance Notes */}
                        {data.overview.clearanceNotes.length > 0 && (
                            <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 sm:p-4">
                                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b7c93]">
                                    <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#1d4ed8]" />
                                    ข้อสังเกต / ขั้นตอนถัดไป
                                </h3>
                                <ul className="list-disc space-y-1 pl-4 text-sm leading-relaxed text-[#525f7f]">
                                    {data.overview.clearanceNotes.map((note, idx) => (
                                        <li key={idx} className="break-words">
                                            {note}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {/* Footer Metadata */}
                        <div className="flex flex-col gap-1.5 border-t border-gray-100 pt-3 text-xs text-[#6b7c93] sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="inline-flex min-w-0 items-center gap-1 break-words">
                                    <Paperclip className="h-3.5 w-3.5 shrink-0" />
                                    วิเคราะห์ไฟล์แนบ: {data.meta.attachmentsAnalyzed.length} ไฟล์
                                    {data.meta.attachmentsAnalyzed.length > 0
                                        ? ` (${data.meta.attachmentsAnalyzed.join(', ')})`
                                        : ''}
                                </span>
                                {data.meta.attachmentsSkipped.length > 0 && (
                                    <span className="inline-flex min-w-0 items-center gap-1 break-words text-amber-700">
                                        <FileWarning className="h-3.5 w-3.5 shrink-0" />
                                        ข้าม {data.meta.attachmentsSkipped.length} ไฟล์ (
                                        {data.meta.attachmentsSkipped
                                            .map((s) => `${s.name}: ${s.reason}`)
                                            .join(', ')}
                                        )
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="inline-flex items-center gap-1 text-emerald-700">
                                    <Database className="h-3 w-3 shrink-0" />
                                    บันทึกในฐานข้อมูลแล้ว
                                </span>
                                <span>·</span>
                                <span>{formatGeminiModelLabel(data.meta.model, data.meta.thinkingLevel)}</span>
                                {isFallbackGeminiModel(data.meta.model) && (
                                    <>
                                        <span>·</span>
                                        <span className="text-amber-700">รออัปเกรดเป็น Hydrogen (High)</span>
                                    </>
                                )}
                                <span>·</span>
                                <span>อัปเดตเมื่อ {formatBangkokTimestamp(data.meta.generatedAt)}</span>
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
