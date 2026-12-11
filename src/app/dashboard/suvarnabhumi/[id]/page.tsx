import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import {
    ArrowLeft,
    ExternalLink,
    FileText,
    Mail,
    MessageCircle,
    MessageSquareQuote,
    Package,
    User,
} from 'lucide-react'
import { AttachmentPreviewGallery } from '@/components/attachment-preview-gallery'
import { CaseAiOverview } from '@/components/case-ai-overview'
import { CaseTrackingCard } from '@/components/case-tracking-card'
import { CopyButton } from '@/components/copy-button'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    CASE_AI_OVERVIEW_COLUMNS,
    CASE_AI_OVERVIEWS_TABLE,
    isActiveBackgroundJob,
    parseStoredOverviewRow,
    type CaseAiOverviewDbRow,
} from '@/lib/ai-overview'
import {
    CASE_TRACKING_SNAPSHOT_COLUMNS,
    CASE_TRACKING_SNAPSHOTS_TABLE,
    detectCarrierFromTracking,
    parseStoredTrackingRow,
    type CaseTrackingSnapshotDbRow,
} from '@/lib/shipment-tracking'
import {
    carriers,
    formatRequestDate,
    SUVARNABHUMI_COLUMNS,
    SUVARNABHUMI_TABLE,
    validRequestId,
    type SuvarnabhumiRequest,
} from '@/lib/suvarnabhumi'
import { createClient } from '@/utils/supabase/server'

export const dynamic = 'force-dynamic'
export const metadata = {
    title: 'Shipment request | Clearpost Ops',
    robots: { index: false, follow: false },
}

export default async function SuvarnabhumiDetailPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    if (!validRequestId(id)) notFound()
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    if (!user) redirect('/login')
    const { data: request, error } = await supabase
        .from(SUVARNABHUMI_TABLE)
        .select(SUVARNABHUMI_COLUMNS)
        .eq('id', id)
        .maybeSingle<SuvarnabhumiRequest>()
    if (error) {
        console.error('Suvarnabhumi detail unavailable:', error.code)
        return (
            <div className="space-y-4">
                <Button variant="outline" size="sm" asChild>
                    <Link href="/dashboard/submissions">
                        <ArrowLeft />
                        All Cases
                    </Link>
                </Button>
                <p role="alert" className="text-sm text-rose-700">
                    Could not load this request. Please refresh or sign in again.
                </p>
            </div>
        )
    }
    if (!request) notFound()

    const [{ data: aiRow }, { data: trackingRow }] = await Promise.all([
        supabase
            .from(CASE_AI_OVERVIEWS_TABLE)
            .select(CASE_AI_OVERVIEW_COLUMNS)
            .eq('case_type', 'suvarnabhumi')
            .eq('case_id', request.id)
            .maybeSingle<CaseAiOverviewDbRow>(),
        supabase
            .from(CASE_TRACKING_SNAPSHOTS_TABLE)
            .select(CASE_TRACKING_SNAPSHOT_COLUMNS)
            .eq('case_type', 'suvarnabhumi')
            .eq('case_id', request.id)
            .maybeSingle<CaseTrackingSnapshotDbRow>(),
    ])

    const initialData = parseStoredOverviewRow(aiRow)
    const initialStatus = initialData
        ? 'ready'
        : isActiveBackgroundJob(aiRow)
          ? aiRow!.status
          : aiRow?.status === 'failed'
            ? 'failed'
            : null
    const initialError = aiRow?.status === 'failed' ? aiRow.error_message : null

    const detectedCarrier = detectCarrierFromTracking(request.tracking_number, request.carrier)
    const parsedTracking = parseStoredTrackingRow(trackingRow)
    const initialTracking =
        parsedTracking && trackingRow?.tracking_number === detectedCarrier.trackingNumber
            ? parsedTracking
            : null

    const whatsappDigits = request.whatsapp_number?.replace(/\D/g, '')
    // wa.me requires a country code; never guess it for a locally entered number.
    const whatsappUrl =
        request.whatsapp_number?.startsWith('+') && whatsappDigits
            ? `https://wa.me/${whatsappDigits}`
            : null

    return (
        <div className="space-y-5">
            {/* Back + Header */}
            <div className="space-y-3">
                <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-2.5 h-8 rounded-lg text-slate-600 hover:text-slate-900"
                    asChild
                >
                    <Link href="/dashboard/submissions">
                        <ArrowLeft className="h-4 w-4" />
                        All Cases
                    </Link>
                </Button>

                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge
                                variant="outline"
                                className="border-teal-200/90 bg-teal-50 text-[11px] font-semibold text-teal-700"
                            >
                                Suvarnabhumi
                            </Badge>
                            <Badge variant="secondary" className="bg-slate-900 text-white hover:bg-slate-900">
                                {carriers[request.carrier] || request.carrier}
                            </Badge>
                            <Badge variant="outline" className="border-slate-200 bg-white font-mono text-[11px] text-slate-600">
                                SUV-{request.id.slice(0, 8)}
                            </Badge>
                        </div>
                        <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                            {request.full_name}
                        </h1>
                        <p className="text-xs text-slate-500 tabular-nums">
                            Received {formatRequestDate(request.created_at)} · Bangkok time
                        </p>
                    </div>

                    {/* Quick Action Strip */}
                    <div className="flex flex-wrap items-center gap-2">
                        {request.tracking_number && (
                            <CopyButton value={request.tracking_number} label="Copy AWB" />
                        )}
                        {detectedCarrier.trackingUrl && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-lg border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                                asChild
                            >
                                <a href={detectedCarrier.trackingUrl} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    Track ({detectedCarrier.label})
                                </a>
                            </Button>
                        )}
                        {whatsappUrl && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-lg border-emerald-200 bg-emerald-50/70 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                                asChild
                            >
                                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    WhatsApp
                                </a>
                            </Button>
                        )}
                        {request.email && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-lg border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                                asChild
                            >
                                <a href={`mailto:${request.email}`}>
                                    <Mail className="h-3.5 w-3.5" />
                                    Email
                                </a>
                            </Button>
                        )}
                    </div>
                </div>
            </div>

            {/* Asymmetric Desktop Cockpit */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
                {/* Main Column */}
                <div className="space-y-5 lg:col-span-8">
                    <CaseAiOverview
                        endpoint={`/dashboard/suvarnabhumi/${request.id}/ai-overview`}
                        initialData={initialData}
                        initialStatus={initialStatus}
                        initialError={initialError}
                    />

                    {detectedCarrier.trackingNumber && request.tracking_number && (
                        <CaseTrackingCard
                            endpoint={`/dashboard/suvarnabhumi/${request.id}/tracking`}
                            trackingNumber={request.tracking_number}
                            carrierHint={request.carrier}
                            initialSnapshot={initialTracking}
                            autoCheckOnMount={request.attachment_paths.length === 0 && !initialTracking}
                        />
                    )}

                    {/* What's in the shipment */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-6">
                            <Package className="h-4 w-4 text-slate-500" />
                            <h2 className="text-sm font-semibold text-slate-900">
                                What’s in the shipment
                            </h2>
                        </div>
                        <div className="px-4 py-4 sm:px-6">
                            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">
                                {request.item_description}
                            </p>
                        </div>
                    </section>

                    {/* Courier's message */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-6">
                            <MessageSquareQuote className="h-4 w-4 text-slate-500" />
                            <h2 className="text-sm font-semibold text-slate-900">
                                Courier’s message
                            </h2>
                        </div>
                        <div className="px-4 py-4 sm:px-6">
                            {request.courier_message ? (
                                <blockquote className="whitespace-pre-wrap break-words border-l-2 border-[#1d4ed8]/40 pl-3.5 text-sm leading-7 text-slate-600">
                                    {request.courier_message}
                                </blockquote>
                            ) : (
                                <p className="text-sm text-slate-500">No courier message provided.</p>
                            )}
                        </div>
                    </section>

                    {/* Attached documents */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-6">
                            <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-slate-500" />
                                <h2 className="text-sm font-semibold text-slate-900">
                                    Attached documents
                                </h2>
                            </div>
                            <span className="font-mono text-xs text-slate-500">
                                {request.attachment_paths.length}{' '}
                                {request.attachment_paths.length === 1 ? 'file' : 'files'}
                            </span>
                        </div>
                        <div className="p-4 sm:p-6">
                            <AttachmentPreviewGallery
                                attachments={request.attachment_paths.map((_, index) => {
                                    const name =
                                        request.attachment_names[index] ||
                                        `Attachment ${index + 1}`
                                    const url = `/dashboard/suvarnabhumi/${request.id}/attachments/${index}`
                                    return {
                                        name,
                                        url,
                                        downloadUrl: `${url}?download=1`,
                                    }
                                })}
                                emptyMessage="No files attached."
                            />
                        </div>
                    </section>
                </div>

                {/* Context Sidebar */}
                <aside className="space-y-5 lg:sticky lg:top-6 lg:col-span-4 lg:self-start">
                    {/* Customer */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
                            <User className="h-4 w-4 text-slate-500" />
                            <h2 className="text-sm font-semibold text-slate-900">Customer</h2>
                        </div>
                        <div className="space-y-4 p-4 sm:p-5">
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Full name
                                </p>
                                <p className="mt-1 break-words text-sm font-semibold text-slate-900">
                                    {request.full_name}
                                </p>
                            </div>
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Preferred contact
                                </p>
                                <Badge variant="outline" className="mt-1 border-slate-200 text-xs text-slate-700">
                                    {request.contact_method === 'email' ? 'Email' : 'WhatsApp'}
                                </Badge>
                            </div>
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Email
                                </p>
                                {request.email ? (
                                    <a
                                        href={`mailto:${request.email}`}
                                        className="mt-1 inline-flex max-w-full items-start gap-1.5 break-all text-sm text-[#1d4ed8] hover:underline"
                                    >
                                        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        {request.email}
                                    </a>
                                ) : (
                                    <p className="mt-1 text-sm text-slate-500">Not provided</p>
                                )}
                            </div>
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    WhatsApp
                                </p>
                                {whatsappUrl ? (
                                    <a
                                        href={whatsappUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 inline-flex items-center gap-1.5 break-all text-sm text-emerald-700 hover:underline"
                                    >
                                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                                        {request.whatsapp_number}
                                    </a>
                                ) : (
                                    <p className="mt-1 text-sm text-slate-600">
                                        {request.whatsapp_number || 'Not provided'}
                                    </p>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* Shipment */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
                            <Package className="h-4 w-4 text-slate-500" />
                            <h2 className="text-sm font-semibold text-slate-900">Shipment</h2>
                        </div>
                        <div className="space-y-4 p-4 sm:p-5">
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Carrier
                                </p>
                                <p className="mt-1 text-sm font-medium text-slate-800">
                                    {carriers[request.carrier] || request.carrier}
                                </p>
                            </div>
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Tracking / AWB
                                </p>
                                <div className="mt-1.5 flex items-center gap-2">
                                    <code className="min-w-0 flex-1 break-all rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800">
                                        {request.tracking_number || 'Not provided'}
                                    </code>
                                    {request.tracking_number && (
                                        <CopyButton
                                            value={request.tracking_number}
                                            compact
                                            label="Copy AWB"
                                        />
                                    )}
                                </div>
                            </div>
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Source
                                </p>
                                <p className="mt-1 text-xs text-slate-600">
                                    Suvarnabhumi customs clearance form
                                </p>
                            </div>
                            <div className="border-t border-slate-100 pt-3">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Reference ID
                                </p>
                                <p className="mt-1 break-all font-mono text-[11px] text-slate-600">
                                    {request.id}
                                </p>
                            </div>
                        </div>
                    </section>
                </aside>
            </div>
        </div>
    )
}
