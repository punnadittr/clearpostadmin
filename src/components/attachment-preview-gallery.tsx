'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    Download,
    ExternalLink,
    File,
    FileText,
    ImageIcon,
    Loader2,
    Maximize2,
    RefreshCw,
    X,
    ZoomIn,
    ZoomOut,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

export type PreviewAttachment = {
    name: string
    url: string
    downloadUrl: string
}

type PreviewKind = 'image' | 'pdf' | 'other'

function detectPreviewKind(fileName: string): PreviewKind {
    const lower = fileName.trim().toLowerCase()
    if (/\.(jpe?g|png|webp|gif|avif)$/.test(lower)) return 'image'
    if (/\.pdf$/.test(lower)) return 'pdf'
    return 'other'
}

function hasPdfSignature(buffer: ArrayBuffer): boolean {
    const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 1024))
    for (let i = 0; i <= bytes.length - 5; i++) {
        if (
            bytes[i] === 0x25 &&
            bytes[i + 1] === 0x50 &&
            bytes[i + 2] === 0x44 &&
            bytes[i + 3] === 0x46 &&
            bytes[i + 4] === 0x2d
        ) {
            return true
        }
    }
    return false
}

export function AttachmentPreviewGallery({
    attachments,
    emptyMessage = 'No documents uploaded.',
}: {
    attachments: PreviewAttachment[]
    emptyMessage?: string
}) {
    const defaultIndex = useMemo(() => {
        const idx = attachments.findIndex((a) => detectPreviewKind(a.name) !== 'other')
        return idx >= 0 ? idx : 0
    }, [attachments])

    const [selectedIndex, setSelectedIndex] = useState<number>(defaultIndex)
    const [lightboxOpen, setLightboxOpen] = useState<boolean>(false)
    const [zoomed, setZoomed] = useState<boolean>(false)
    const [imageLoadedMap, setImageLoadedMap] = useState<Record<string, boolean>>({})
    const [imageErrorMap, setImageErrorMap] = useState<Record<string, boolean>>({})
    const [pdfBlobMap, setPdfBlobMap] = useState<Record<string, string>>({})
    const [pdfErrorMap, setPdfErrorMap] = useState<Record<string, { message: string; detail?: string }>>({})
    const [retryNonce, setRetryNonce] = useState<number>(0)

    const blobCacheRef = useRef<Map<string, string>>(new Map())

    useEffect(() => {
        const cache = blobCacheRef.current
        return () => {
            for (const blobUrl of cache.values()) {
                URL.revokeObjectURL(blobUrl)
            }
            cache.clear()
        }
    }, [])

    const safeIndex =
        attachments.length === 0
            ? 0
            : Math.min(Math.max(0, selectedIndex), attachments.length - 1)
    const active = attachments[safeIndex]
    const activeUrl = active?.url ?? null
    const activeKind = active ? detectPreviewKind(active.name) : 'other'

    useEffect(() => {
        if (!activeUrl || activeKind !== 'pdf') return
        if (blobCacheRef.current.has(activeUrl)) return

        const controller = new AbortController()
        let cancelled = false

        void (async () => {
            try {
                const previewUrl = activeUrl.includes('?') ? `${activeUrl}&preview=1` : `${activeUrl}?preview=1`
                const res = await fetch(previewUrl, {
                    credentials: 'same-origin',
                    cache: 'no-store',
                    signal: controller.signal,
                })
                if (res.status === 204) {
                    throw new Error('เบราว์เซอร์หรือส่วนเสริมดาวน์โหลดขัดขวางการโหลดไฟล์ (HTTP 204)')
                }
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`)
                }
                const contentType = (res.headers.get('content-type') || '').toLowerCase()
                const buffer = await res.arrayBuffer()
                if (cancelled) return
                if (buffer.byteLength === 0 || (!contentType.includes('application/pdf') && !hasPdfSignature(buffer))) {
                    throw new Error('ไฟล์ที่ได้รับไม่ใช่รูปแบบ PDF ที่ถูกต้อง')
                }
                const pdfBlob = new Blob([buffer], { type: 'application/pdf' })
                const blobUrl = URL.createObjectURL(pdfBlob)
                blobCacheRef.current.set(activeUrl, blobUrl)
                setPdfBlobMap((prev) => ({ ...prev, [activeUrl]: blobUrl }))
                setPdfErrorMap((prev) => {
                    if (!(activeUrl in prev)) return prev
                    const next = { ...prev }
                    delete next[activeUrl]
                    return next
                })
            } catch (err: unknown) {
                if (cancelled) return
                if (err instanceof Error && err.name === 'AbortError') return
                console.error('[AttachmentPreviewGallery] PDF preview failed:', err)
                setPdfErrorMap((prev) => ({
                    ...prev,
                    [activeUrl]: {
                        message: 'ไม่สามารถแสดงตัวอย่าง PDF ได้ กรุณาดาวน์โหลดหรือเปิดในแท็บใหม่',
                        detail: err instanceof Error ? err.message : undefined,
                    },
                }))
            }
        })()

        return () => {
            cancelled = true
            controller.abort()
        }
    }, [activeUrl, activeKind, retryNonce])

    if (attachments.length === 0) {
        return <p className="text-sm text-slate-500">{emptyMessage}</p>
    }

    const pdfBlobUrl = active ? pdfBlobMap[active.url] : undefined
    const pdfError = active ? pdfErrorMap[active.url] : undefined
    const pdfLoading = activeKind === 'pdf' && !pdfBlobUrl && !pdfError

    const imageLoaded = active ? Boolean(imageLoadedMap[active.url]) : false
    const imageError = active ? Boolean(imageErrorMap[active.url]) : false

    const handleSelect = (idx: number) => {
        setSelectedIndex(idx)
        setZoomed(false)
    }

    return (
        <div className="space-y-3">
            {/* Attachment Selector Strip */}
            {attachments.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
                        {attachments.map((file, idx) => {
                            const kind = detectPreviewKind(file.name)
                            const isSelected = idx === safeIndex
                            return (
                                <button
                                    key={`${file.url}-${idx}`}
                                    type="button"
                                    onClick={() => handleSelect(idx)}
                                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-all ${
                                        isSelected
                                            ? 'border-[#0f172a] bg-[#0f172a] text-white shadow-sm'
                                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                    {kind === 'image' ? (
                                        <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                                    ) : kind === 'pdf' ? (
                                        <FileText className="h-3.5 w-3.5 shrink-0" />
                                    ) : (
                                        <File className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                    <span className="max-w-[160px] truncate sm:max-w-[200px]">
                                        {file.name}
                                    </span>
                                </button>
                            )
                        })}
                    </div>

                    <div className="hidden shrink-0 items-center gap-1 sm:flex">
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 rounded-lg"
                            disabled={safeIndex === 0}
                            onClick={() => handleSelect(safeIndex - 1)}
                            aria-label="Previous file"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="px-1.5 font-mono text-xs text-slate-500 tabular-nums">
                            {safeIndex + 1}/{attachments.length}
                        </span>
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 rounded-lg"
                            disabled={safeIndex === attachments.length - 1}
                            onClick={() => handleSelect(safeIndex + 1)}
                            aria-label="Next file"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            )}

            {/* Inline Preview Frame */}
            <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/70">
                {/* Preview Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                        <Badge
                            variant="outline"
                            className="shrink-0 border-slate-200 bg-slate-50 font-mono text-[10px] uppercase text-slate-600"
                        >
                            {activeKind === 'image' ? 'IMG' : activeKind === 'pdf' ? 'PDF' : 'FILE'}
                        </Badge>
                        <span className="truncate text-xs font-semibold text-slate-800 sm:text-sm">
                            {active.name}
                        </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                        {activeKind !== 'other' && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setLightboxOpen(true)}
                                className="h-8 gap-1.5 rounded-lg border-slate-200 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-50"
                            >
                                <Maximize2 className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">ขยายเต็มจอ</span>
                            </Button>
                        )}
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 rounded-lg border-slate-200 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-50"
                            asChild
                        >
                            <a href={active.downloadUrl}>
                                <Download className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">ดาวน์โหลด</span>
                            </a>
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900"
                            asChild
                        >
                            <a
                                href={active.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${active.name} in new tab`}
                                title="เปิดในแท็บใหม่"
                            >
                                <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                        </Button>
                    </div>
                </div>

                {/* Preview Body */}
                <div className="relative bg-slate-100/70">
                    {activeKind === 'image' && (
                        <div className="relative flex min-h-[240px] items-center justify-center p-3 sm:min-h-[340px] sm:p-4">
                            {!imageLoaded && !imageError && (
                                <Skeleton className="h-[260px] w-full rounded-lg sm:h-[340px]" />
                            )}
                            {imageError ? (
                                <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-slate-600">
                                    <AlertCircle className="h-6 w-6 text-rose-500" />
                                    <p>ไม่สามารถโหลดรูปภาพได้</p>
                                    <Button variant="outline" size="sm" asChild>
                                        <a href={active.downloadUrl}>ดาวน์โหลดไฟล์</a>
                                    </Button>
                                </div>
                            ) : (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                    src={active.url}
                                    alt={active.name}
                                    onClick={() => setLightboxOpen(true)}
                                    onLoad={() =>
                                        setImageLoadedMap((prev) => ({
                                            ...prev,
                                            [active.url]: true,
                                        }))
                                    }
                                    onError={() =>
                                        setImageErrorMap((prev) => ({
                                            ...prev,
                                            [active.url]: true,
                                        }))
                                    }
                                    className={`max-h-[460px] w-auto max-w-full cursor-zoom-in rounded-lg object-contain shadow-sm transition-opacity ${
                                        imageLoaded ? 'opacity-100' : 'absolute opacity-0'
                                    }`}
                                />
                            )}
                        </div>
                    )}

                    {activeKind === 'pdf' && (
                        <div>
                            {pdfLoading && (
                                <div className="flex h-[380px] flex-col items-center justify-center gap-2.5 text-xs text-slate-500 sm:h-[480px]">
                                    <Loader2 className="h-5 w-5 animate-spin text-[#1d4ed8]" />
                                    <span>กำลังโหลดตัวอย่าง PDF...</span>
                                </div>
                            )}
                            {pdfError && (
                                <div className="flex flex-col items-center gap-2.5 px-4 py-12 text-center text-sm text-slate-600">
                                    <AlertCircle className="h-6 w-6 text-amber-500" />
                                    <p>{pdfError.message}</p>
                                    {pdfError.detail && (
                                        <p className="font-mono text-xs text-slate-400">{pdfError.detail}</p>
                                    )}
                                    <div className="flex flex-wrap justify-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setPdfErrorMap((prev) => {
                                                    const next = { ...prev }
                                                    delete next[active.url]
                                                    return next
                                                })
                                                setRetryNonce((n) => n + 1)
                                            }}
                                            className="gap-1.5"
                                        >
                                            <RefreshCw className="h-3.5 w-3.5" />
                                            ลองโหลดใหม่
                                        </Button>
                                        <Button variant="outline" size="sm" asChild>
                                            <a
                                                href={active.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                เปิดในแท็บใหม่
                                            </a>
                                        </Button>
                                        <Button size="sm" asChild>
                                            <a href={active.downloadUrl}>ดาวน์โหลด</a>
                                        </Button>
                                    </div>
                                </div>
                            )}
                            {pdfBlobUrl && (
                                <>
                                    <iframe
                                        src={`${pdfBlobUrl}#view=FitH`}
                                        title={active.name}
                                        className="h-[420px] w-full bg-white sm:h-[560px]"
                                    />
                                    <p className="border-t border-slate-200/70 bg-white px-3.5 py-2 text-[11px] text-slate-500 sm:hidden">
                                        หากดูบนมือถือไม่เต็มหน้า สามารถกดปุ่มขยายเต็มจอหรือดาวน์โหลดด้านบนได้
                                    </p>
                                </>
                            )}
                        </div>
                    )}

                    {activeKind === 'other' && (
                        <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
                            <File className="h-8 w-8 text-slate-400" />
                            <div className="space-y-1">
                                <p className="text-sm font-medium text-slate-800">{active.name}</p>
                                <p className="text-xs text-slate-500">
                                    ไฟล์ชนิดนี้ไม่รองรับการแสดงตัวอย่างบนหน้าเว็บ
                                </p>
                            </div>
                            <Button size="sm" className="rounded-xl bg-[#0f172a] text-white" asChild>
                                <a href={active.downloadUrl}>
                                    <Download className="h-3.5 w-3.5" />
                                    ดาวน์โหลดไฟล์
                                </a>
                            </Button>
                        </div>
                    )}
                </div>
            </div>

            {/* Full-Screen Lightbox Dialog */}
            <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
                <DialogContent
                    showCloseButton={false}
                    className="flex h-[90vh] w-[95vw] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-5xl"
                >
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
                        <DialogTitle className="min-w-0 truncate text-sm font-semibold text-slate-900">
                            {active.name}
                        </DialogTitle>
                        <div className="flex shrink-0 items-center gap-1.5">
                            {activeKind === 'image' && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setZoomed((z) => !z)}
                                    className="h-8 gap-1.5 rounded-lg text-xs"
                                >
                                    {zoomed ? (
                                        <>
                                            <ZoomOut className="h-3.5 w-3.5" />
                                            <span className="hidden sm:inline">พอดีจอ</span>
                                        </>
                                    ) : (
                                        <>
                                            <ZoomIn className="h-3.5 w-3.5" />
                                            <span className="hidden sm:inline">ซูม</span>
                                        </>
                                    )}
                                </Button>
                            )}
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5 rounded-lg text-xs"
                                asChild
                            >
                                <a href={active.downloadUrl}>
                                    <Download className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">ดาวน์โหลด</span>
                                </a>
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setLightboxOpen(false)}
                                className="h-8 w-8 rounded-lg"
                                aria-label="Close preview"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto bg-slate-950/95">
                        {activeKind === 'image' && (
                            <div className="flex min-h-full items-center justify-center p-4">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={active.url}
                                    alt={active.name}
                                    className={
                                        zoomed
                                            ? 'max-w-none cursor-zoom-out'
                                            : 'max-h-[78vh] w-auto max-w-full cursor-zoom-in object-contain'
                                    }
                                    onClick={() => setZoomed((z) => !z)}
                                />
                            </div>
                        )}
                        {activeKind === 'pdf' && pdfBlobUrl && (
                            <iframe
                                src={`${pdfBlobUrl}#view=FitH`}
                                title={active.name}
                                className="h-full w-full bg-white"
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
