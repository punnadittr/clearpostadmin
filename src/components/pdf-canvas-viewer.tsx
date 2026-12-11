'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'

type PdfCanvasViewerProps = {
    data: ArrayBuffer
    fileName: string
    mode?: 'inline' | 'fullscreen'
    onRenderError?: (detail: string) => void
}

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 2] as const
const INITIAL_PAGE_CAP = 8

export function PdfCanvasViewer({
    data,
    fileName,
    mode = 'inline',
    onRenderError,
}: PdfCanvasViewerProps) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map())
    const onRenderErrorRef = useRef(onRenderError)

    const [containerWidth, setContainerWidth] = useState<number>(0)
    const [numPages, setNumPages] = useState<number>(0)
    const [showAllPages, setShowAllPages] = useState<boolean>(false)
    const [zoomIndex, setZoomIndex] = useState<number>(1) // 1 => 100%
    const [rendering, setRendering] = useState<boolean>(true)

    useEffect(() => {
        onRenderErrorRef.current = onRenderError
    }, [onRenderError])

    useEffect(() => {
        const el = containerRef.current
        if (!el) return

        const updateWidth = () => {
            const rawWidth = el.clientWidth || (typeof window !== 'undefined' ? window.innerWidth - 48 : 360)
            const clamped = Math.min(1100, Math.max(260, rawWidth - 24))
            setContainerWidth(clamped)
        }

        updateWidth()

        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(() => {
            updateWidth()
        })
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    const zoom = ZOOM_STEPS[zoomIndex]
    const visiblePageCount = showAllPages ? numPages : Math.min(numPages, INITIAL_PAGE_CAP)

    useEffect(() => {
        if (!containerWidth) return

        let cancelled = false
        let loadingTask: { destroy: () => Promise<void> } | null = null
        let pdfDoc: { destroy: () => Promise<void> } | null = null
        let activeRenderTask: { cancel: () => void } | null = null

        setRendering(true)

        void (async () => {
            try {
                const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
                pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

                const clonedBytes = new Uint8Array(data.slice(0))
                const task = pdfjs.getDocument({
                    data: clonedBytes,
                    isEvalSupported: false,
                    useSystemFonts: true,
                })
                loadingTask = task

                const doc = await task.promise
                if (cancelled) {
                    await doc.destroy().catch(() => undefined)
                    return
                }
                pdfDoc = doc
                setNumPages(doc.numPages)

                const targetCount = showAllPages ? doc.numPages : Math.min(doc.numPages, INITIAL_PAGE_CAP)
                const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2)

                for (let pageNum = 1; pageNum <= targetCount; pageNum++) {
                    if (cancelled) break
                    const page = await doc.getPage(pageNum)
                    if (cancelled) break

                    const canvas = canvasRefs.current.get(pageNum)
                    if (!canvas) continue
                    const ctx = canvas.getContext('2d')
                    if (!ctx) continue

                    const baseViewport = page.getViewport({ scale: 1 })
                    const fitScale = containerWidth / Math.max(1, baseViewport.width)
                    const viewport = page.getViewport({ scale: fitScale * zoom })

                    canvas.width = Math.floor(viewport.width * dpr)
                    canvas.height = Math.floor(viewport.height * dpr)
                    canvas.style.width = `${Math.floor(viewport.width)}px`
                    canvas.style.height = `${Math.floor(viewport.height)}px`

                    const renderTask = page.render({
                        canvasContext: ctx,
                        viewport,
                        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
                    })
                    activeRenderTask = renderTask
                    await renderTask.promise
                    activeRenderTask = null
                }

                if (!cancelled) {
                    setRendering(false)
                }
            } catch (err: unknown) {
                if (cancelled) return
                const name = err instanceof Error ? err.name : ''
                if (name === 'RenderingCancelledException' || name === 'AbortException') return
                console.error('[PdfCanvasViewer] Render failed:', err)
                setRendering(false)
                onRenderErrorRef.current?.(
                    err instanceof Error ? err.message : 'ไม่สามารถเรนเดอร์ไฟล์ PDF ได้',
                )
            }
        })()

        return () => {
            cancelled = true
            try {
                activeRenderTask?.cancel()
            } catch {
                // ignore
            }
            void loadingTask?.destroy().catch(() => undefined)
            void pdfDoc?.destroy().catch(() => undefined)
        }
    }, [data, containerWidth, zoom, showAllPages])

    return (
        <div
            ref={containerRef}
            className={`flex flex-col ${mode === 'fullscreen' ? 'h-full bg-slate-900' : 'bg-slate-100/70'}`}
        >
            {/* Compact Toolbar */}
            <div
                className={`flex items-center justify-between gap-2 border-b px-3 py-2 text-xs ${
                    mode === 'fullscreen'
                        ? 'border-slate-800 bg-slate-900 text-slate-300'
                        : 'border-slate-200/80 bg-white/90 text-slate-600'
                }`}
            >
                <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span>
                        {numPages > 0 ? `${visiblePageCount} / ${numPages} หน้า` : 'กำลังอ่าน PDF...'}
                    </span>
                    {rendering && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1d4ed8]" />}
                </div>

                <div className="flex items-center gap-1">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-md"
                        disabled={zoomIndex === 0}
                        onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}
                        aria-label="Zoom out"
                    >
                        <ZoomOut className="h-3.5 w-3.5" />
                    </Button>
                    <span className="min-w-[44px] text-center font-mono text-[11px] tabular-nums">
                        {Math.round(zoom * 100)}%
                    </span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-md"
                        disabled={zoomIndex === ZOOM_STEPS.length - 1}
                        onClick={() => setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
                        aria-label="Zoom in"
                    >
                        <ZoomIn className="h-3.5 w-3.5" />
                    </Button>
                </div>
            </div>

            {/* Scrollable Pages */}
            <div
                className={`flex-1 overflow-auto p-3 sm:p-4 ${
                    mode === 'inline' ? 'max-h-[540px] sm:max-h-[620px]' : ''
                }`}
            >
                <div className="mx-auto flex w-fit flex-col items-center gap-4">
                    {Array.from({ length: visiblePageCount }, (_, idx) => idx + 1).map((pageNum) => (
                        <div key={`${fileName}-${pageNum}`} className="flex flex-col items-center gap-1.5">
                            <canvas
                                ref={(el) => {
                                    if (el) canvasRefs.current.set(pageNum, el)
                                    else canvasRefs.current.delete(pageNum)
                                }}
                                className="rounded-lg bg-white shadow-sm ring-1 ring-slate-900/[0.08]"
                            />
                            {numPages > 1 && (
                                <span
                                    className={`font-mono text-[10px] tabular-nums ${
                                        mode === 'fullscreen' ? 'text-slate-400' : 'text-slate-400'
                                    }`}
                                >
                                    หน้า {pageNum} / {numPages}
                                </span>
                            )}
                        </div>
                    ))}

                    {!showAllPages && numPages > INITIAL_PAGE_CAP && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowAllPages(true)}
                            className="rounded-xl bg-white text-xs text-slate-700"
                        >
                            แสดงหน้าทั้งหมด (ทั้งหมด {numPages} หน้า)
                        </Button>
                    )}
                </div>
            </div>
        </div>
    )
}
