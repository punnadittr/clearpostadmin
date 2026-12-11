'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    ExternalLink,
    Loader2,
    MapPin,
    RefreshCw,
    Truck,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
    detectCarrierFromTracking,
    type ShipmentTrackingSnapshot,
    type ShipmentTrackingStatus,
} from '@/lib/shipment-tracking'

const STATUS_META: Record<ShipmentTrackingStatus, { label: string; badgeClass: string }> = {
    customs_hold: {
        label: 'ติดศุลกากร / รอดำเนินการ',
        badgeClass: 'bg-amber-100 text-amber-800 hover:bg-amber-100 border-transparent',
    },
    in_transit: {
        label: 'กำลังขนส่ง',
        badgeClass: 'bg-sky-100 text-sky-700 hover:bg-sky-100 border-transparent',
    },
    out_for_delivery: {
        label: 'กำลังนำส่ง',
        badgeClass: 'bg-blue-100 text-blue-700 hover:bg-blue-100 border-transparent',
    },
    delivered: {
        label: 'นำส่งแล้ว',
        badgeClass: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-transparent',
    },
    exception: {
        label: 'มีปัญหา / ล่าช้า',
        badgeClass: 'bg-rose-100 text-rose-700 hover:bg-rose-100 border-transparent',
    },
    not_found: {
        label: 'ยังไม่พบข้อมูลในระบบขนส่ง',
        badgeClass: 'bg-slate-100 text-slate-700 hover:bg-slate-100 border-transparent',
    },
    pending: {
        label: 'รออัปเดตจากขนส่ง',
        badgeClass: 'bg-slate-100 text-slate-700 hover:bg-slate-100 border-transparent',
    },
    unconfigured: {
        label: 'ยังไม่ได้ตั้งค่า Tracking API Key',
        badgeClass: 'bg-amber-100 text-amber-800 hover:bg-amber-100 border-transparent',
    },
    error: {
        label: 'ดึงข้อมูลไม่สำเร็จ',
        badgeClass: 'bg-rose-100 text-rose-700 hover:bg-rose-100 border-transparent',
    },
}

function formatBangkokTimestamp(iso: string | null | undefined): string {
    if (!iso) return '-'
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

export function CaseTrackingCard({
    endpoint,
    trackingNumber,
    carrierHint,
    initialSnapshot = null,
    autoCheckOnMount = false,
}: {
    endpoint: string
    trackingNumber: string
    carrierHint?: string | null
    initialSnapshot?: ShipmentTrackingSnapshot | null
    autoCheckOnMount?: boolean
}) {
    const detected = detectCarrierFromTracking(trackingNumber, carrierHint)
    const [snapshot, setSnapshot] = useState<ShipmentTrackingSnapshot | null>(initialSnapshot)
    const [loading, setLoading] = useState<boolean>(false)
    const [error, setError] = useState<string | null>(null)
    const autoTriggeredRef = useRef(false)

    const fetchTracking = useCallback(
        async (force: boolean) => {
            setLoading(true)
            setError(null)
            try {
                const res = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ force }),
                })
                const payload = await res.json().catch(() => null)
                if (!res.ok) {
                    setError(
                        payload && typeof payload.error === 'string'
                            ? payload.error
                            : 'ไม่สามารถตรวจสอบสถานะพัสดุได้ในขณะนี้',
                    )
                    setLoading(false)
                    return
                }
                if (payload && payload.snapshot) {
                    setSnapshot(payload.snapshot as ShipmentTrackingSnapshot)
                }
            } catch {
                setError('เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง')
            } finally {
                setLoading(false)
            }
        },
        [endpoint],
    )

    useEffect(() => {
        if (autoCheckOnMount && !initialSnapshot && !autoTriggeredRef.current) {
            autoTriggeredRef.current = true
            void fetchTracking(false)
        }
    }, [autoCheckOnMount, fetchTracking, initialSnapshot])

    const carrierLabel = snapshot?.carrierLabel || detected.label
    const trackingUrl = snapshot?.trackingUrl || detected.trackingUrl
    const statusMeta = snapshot ? STATUS_META[snapshot.status] : null

    return (
        <Card className="ops-card gap-0 overflow-hidden border-slate-200/90 py-0">
            <CardHeader className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5 sm:px-5 sm:py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Truck className="h-4 w-4 shrink-0 text-[#1d4ed8]" />
                        <CardTitle className="shrink-0 text-sm font-semibold text-slate-900 sm:text-[15px]">
                            Live Tracking
                        </CardTitle>
                        <Badge variant="outline" className="border-slate-200 bg-white text-[11px] font-medium text-slate-700">
                            {carrierLabel}
                        </Badge>
                        {statusMeta && (
                            <Badge variant="secondary" className={`${statusMeta.badgeClass} px-2 py-0.5 text-[11px]`}>
                                {statusMeta.label}
                            </Badge>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        {trackingUrl && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 rounded-lg border-slate-200 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-50 sm:h-8"
                                asChild
                            >
                                <a href={trackingUrl} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">เปิดเว็บ {carrierLabel}</span>
                                    <span className="sm:hidden">เว็บขนส่ง</span>
                                </a>
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => fetchTracking(true)}
                            disabled={loading}
                            className="h-7 gap-1.5 rounded-lg border-slate-200 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-50 sm:h-8"
                        >
                            {loading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            <span>เช็กสถานะล่าสุด</span>
                        </Button>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="space-y-3.5 px-4 py-4 sm:px-6 sm:py-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono text-slate-700">{detected.trackingNumber || trackingNumber}</span>
                    {snapshot && (snapshot.originCountry || snapshot.destinationCountry) && (
                        <span>
                            เส้นทาง: {snapshot.originCountry || '?'} → {snapshot.destinationCountry || '?'}
                        </span>
                    )}
                </div>

                {error && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        <span>{error}</span>
                    </div>
                )}

                {!snapshot && !loading && !error && (
                    <p className="text-xs text-slate-500">
                        ยังไม่มีข้อมูลสถานะล่าสุดในระบบ — กด <span className="font-medium text-slate-700">&ldquo;เช็กสถานะล่าสุด&rdquo;</span> หรือเปิดดูจากเว็บขนส่งได้ทันที
                    </p>
                )}

                {snapshot?.status === 'unconfigured' && (
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 text-xs leading-relaxed text-amber-900">
                        <p className="font-medium">ปุ่มเปิดเว็บ {carrierLabel} ใช้งานได้ทันที</p>
                        <p className="mt-1 text-amber-800/90">
                            หากต้องการให้ระบบดึงสถานะอัตโนมัติเข้าหน้าเคสและ AI Overview กรุณาเพิ่ม{' '}
                            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">TRACKINGMORE_API_KEY</code> หรือ{' '}
                            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">SHIP24_API_KEY</code> ใน Supabase Edge Function Secrets
                        </p>
                    </div>
                )}

                {snapshot?.status === 'error' && snapshot.errorMessage && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        <span>{snapshot.errorMessage}</span>
                    </div>
                )}

                {snapshot && snapshot.status !== 'unconfigured' && snapshot.status !== 'error' && (
                    <div className="space-y-3">
                        {snapshot.latestMessage && (
                            <div className="rounded-xl border border-blue-200/70 bg-blue-50/40 p-3">
                                <div className="flex items-start gap-2">
                                    {snapshot.status === 'delivered' ? (
                                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                    ) : (
                                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#1d4ed8]" />
                                    )}
                                    <div className="min-w-0 space-y-1">
                                        <p className="break-words text-sm font-medium text-slate-900">
                                            {snapshot.latestMessage}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                            {snapshot.latestLocation && (
                                                <span className="inline-flex items-center gap-1">
                                                    <MapPin className="h-3 w-3 shrink-0" />
                                                    {snapshot.latestLocation}
                                                </span>
                                            )}
                                            {snapshot.latestEventAt && (
                                                <span>{formatBangkokTimestamp(snapshot.latestEventAt)}</span>
                                            )}
                                            {snapshot.estimatedDelivery && (
                                                <span>ETA: {snapshot.estimatedDelivery.slice(0, 10)}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {snapshot.events.length > 0 && (
                            <ul className="space-y-2 border-l-2 border-slate-200 pl-3.5">
                                {snapshot.events.map((ev, idx) => (
                                    <li key={`${ev.timestamp || idx}-${ev.status}`} className="relative text-xs">
                                        <span
                                            className={`absolute -left-[19px] top-1.5 h-2 w-2 rounded-full ${
                                                idx === 0 ? 'bg-[#1d4ed8]' : 'bg-slate-300'
                                            }`}
                                        />
                                        <p className="font-medium text-slate-800">{ev.status}</p>
                                        <p className="text-[11px] text-slate-500">
                                            {[ev.location, ev.timestamp ? formatBangkokTimestamp(ev.timestamp) : null]
                                                .filter(Boolean)
                                                .join(' · ') || '-'}
                                        </p>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <p className="text-[11px] text-slate-400">
                            อัปเดตล่าสุด {formatBangkokTimestamp(snapshot.fetchedAt)} ({snapshot.provider})
                        </p>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
