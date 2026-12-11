import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
    Activity,
    ArrowLeft,
    ExternalLink,
    FileText,
    Mail,
    MessageCircle,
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
import { submissionAttachments, submissionLookupColumn } from '@/lib/submission-attachments'
import {
    formatBangkokDate,
    getSubmissionCarrierLabel,
    getSubmissionLicenseLabel,
    getSubmissionStatusMeta,
    safeExternalHttpUrl,
} from '@/lib/submissions'
import type { FormSubmission } from '@/types'
import { createClient } from '@/utils/supabase/server'

export const dynamic = 'force-dynamic'
export const metadata = {
    title: 'Submission Case | Clearpost Ops',
    robots: { index: false, follow: false },
}

export default async function SubmissionDetailPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const lookupColumn = submissionLookupColumn(id)
    if (!lookupColumn) notFound()
    const supabase = await createClient()

    const { data: submission, error } = await supabase
        .from('form_submissions')
        .select('*')
        .eq(lookupColumn, id)
        .single<FormSubmission>()

    if (error || !submission) {
        notFound()
    }

    const [{ data: aiRow }, { data: trackingRow }] = await Promise.all([
        supabase
            .from(CASE_AI_OVERVIEWS_TABLE)
            .select(CASE_AI_OVERVIEW_COLUMNS)
            .eq('case_type', 'submission')
            .eq('case_id', String(submission.id))
            .maybeSingle<CaseAiOverviewDbRow>(),
        supabase
            .from(CASE_TRACKING_SNAPSHOTS_TABLE)
            .select(CASE_TRACKING_SNAPSHOT_COLUMNS)
            .eq('case_type', 'submission')
            .eq('case_id', String(submission.id))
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

    const attachments = submissionAttachments(submission)
    const detectedCarrier = detectCarrierFromTracking(submission.tracking_number, submission.shipping_carrier)
    const parsedTracking = parseStoredTrackingRow(trackingRow)
    const initialTracking =
        parsedTracking && trackingRow?.tracking_number === detectedCarrier.trackingNumber
            ? parsedTracking
            : null
    const statusMeta = getSubmissionStatusMeta(submission.current_status)
    const whatsappDigits = submission.whatsapp_number?.replace(/\D/g, '')
    const whatsappUrl =
        submission.whatsapp_number?.startsWith('+') && whatsappDigits
            ? `https://wa.me/${whatsappDigits}`
            : null
    const productUrl = safeExternalHttpUrl(submission.product_url)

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
                                className="border-blue-200/90 bg-blue-50 text-[11px] font-semibold text-[#1d4ed8]"
                            >
                                Import Form
                            </Badge>
                            <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                                #{submission.id}
                            </span>
                            <Badge variant="outline" className={statusMeta.badgeClass}>
                                {statusMeta.label}
                            </Badge>
                            <Badge variant="secondary" className="bg-slate-100 text-slate-700">
                                {getSubmissionCarrierLabel(submission.shipping_carrier)}
                            </Badge>
                        </div>
                        <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                            {submission.full_name || `Submission #${submission.id}`}
                        </h1>
                        <p className="text-xs text-slate-500 tabular-nums">
                            Received {formatBangkokDate(submission.created_at)} · Bangkok time
                        </p>
                    </div>

                    {/* Quick Action Strip */}
                    <div className="flex flex-wrap items-center gap-2">
                        {submission.tracking_number && (
                            <CopyButton value={submission.tracking_number} label="Copy Tracking" />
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
                        {submission.email && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-lg border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                                asChild
                            >
                                <a href={`mailto:${submission.email}`}>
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
                        endpoint={`/dashboard/submissions/${submission.id}/ai-overview`}
                        initialData={initialData}
                        initialStatus={initialStatus}
                        initialError={initialError}
                    />

                    {detectedCarrier.trackingNumber && submission.tracking_number && (
                        <CaseTrackingCard
                            endpoint={`/dashboard/submissions/${submission.id}/tracking`}
                            trackingNumber={submission.tracking_number}
                            carrierHint={submission.shipping_carrier}
                            initialSnapshot={initialTracking}
                            autoCheckOnMount={attachments.length === 0 && !initialTracking}
                        />
                    )}

                    {/* Item Description */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-6">
                            <FileText className="h-4 w-4 text-slate-500" />
                            <h2 className="text-sm font-semibold text-slate-900">Item Description</h2>
                        </div>
                        <div className="px-4 py-4 sm:px-6">
                            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">
                                {submission.item_description || 'No description provided.'}
                            </p>
                        </div>
                    </section>

                    {/* Attached Documents */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-6">
                            <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-slate-500" />
                                <h2 className="text-sm font-semibold text-slate-900">
                                    Private Documents
                                </h2>
                            </div>
                            <span className="font-mono text-xs text-slate-500">
                                {attachments.length} {attachments.length === 1 ? 'file' : 'files'}
                            </span>
                        </div>
                        <div className="p-4 sm:p-6">
                            <AttachmentPreviewGallery
                                attachments={attachments.map((file, index) => ({
                                    name: file.name,
                                    url: `/dashboard/submissions/${submission.id}/attachments/${index}`,
                                    downloadUrl: `/dashboard/submissions/${submission.id}/attachments/${index}?download=1`,
                                }))}
                                emptyMessage="No documents uploaded."
                            />
                        </div>
                    </section>
                </div>

                {/* Context Sidebar */}
                <aside className="space-y-5 lg:sticky lg:top-6 lg:col-span-4 lg:self-start">
                    {/* Customer Contact */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
                            <User className="h-4 w-4 text-slate-500" />
                            <h2 className="text-sm font-semibold text-slate-900">Customer</h2>
                        </div>
                        <div className="space-y-4 p-4 sm:p-5">
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Full Name
                                </p>
                                <p className="mt-1 break-words text-sm font-semibold text-slate-900">
                                    {submission.full_name || 'N/A'}
                                </p>
                            </div>
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Email
                                </p>
                                {submission.email ? (
                                    <a
                                        href={`mailto:${submission.email}`}
                                        className="mt-1 inline-flex max-w-full items-start gap-1.5 break-all text-sm text-[#1d4ed8] hover:underline"
                                    >
                                        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        {submission.email}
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
                                        {submission.whatsapp_number}
                                    </a>
                                ) : (
                                    <p className="mt-1 text-sm text-slate-600">
                                        {submission.whatsapp_number || 'Not provided'}
                                    </p>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* Shipment & Clearance Details */}
                    <section className="ops-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
                            <Package className="h-4 w-4 text-slate-500" />
                            <h2 className="text-sm font-semibold text-slate-900">
                                Shipment &amp; Service
                            </h2>
                        </div>
                        <div className="space-y-4 p-4 sm:p-5">
                            {submission.requested_service && (
                                <div className="ops-inset space-y-1 p-3">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                                        Selected Service
                                    </p>
                                    <p className="text-sm font-semibold text-slate-900">
                                        {submission.requested_service.title}
                                    </p>
                                    <p className="font-mono text-xs font-semibold text-[#1d4ed8] tabular-nums">
                                        {submission.requested_service.isStartingPrice ? 'From ' : ''}
                                        THB{' '}
                                        {Number(submission.requested_service.feeTHB).toLocaleString(
                                            'en-US',
                                        )}
                                    </p>
                                </div>
                            )}

                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                    Tracking Number
                                </p>
                                <div className="mt-1.5 flex items-center gap-2">
                                    <code className="min-w-0 flex-1 break-all rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800">
                                        {submission.tracking_number || 'N/A'}
                                    </code>
                                    {submission.tracking_number && (
                                        <CopyButton
                                            value={submission.tracking_number}
                                            compact
                                            label="Copy tracking"
                                        />
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                        Carrier
                                    </p>
                                    <p className="mt-1 text-sm font-medium text-slate-800">
                                        {getSubmissionCarrierLabel(submission.shipping_carrier)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                        License
                                    </p>
                                    <p className="mt-1 text-sm font-medium text-slate-800">
                                        {getSubmissionLicenseLabel(submission.license_status)}
                                    </p>
                                </div>
                            </div>

                            {submission.item_value && (
                                <div>
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                        Declared Value
                                    </p>
                                    <p className="mt-1 font-mono text-sm font-medium text-slate-800">
                                        {submission.item_value}
                                    </p>
                                </div>
                            )}

                            {productUrl && (
                                <div>
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                        Product Link
                                    </p>
                                    <a
                                        href={productUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 inline-flex max-w-full items-center gap-1 break-all text-xs text-[#1d4ed8] hover:underline"
                                    >
                                        <ExternalLink className="h-3 w-3 shrink-0" />
                                        {productUrl}
                                    </a>
                                </div>
                            )}

                            {submission.request_reference && (
                                <div className="border-t border-slate-100 pt-3">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                        Customer Reference
                                    </p>
                                    <p className="mt-1 break-all font-mono text-[11px] text-slate-600">
                                        {submission.request_reference}
                                    </p>
                                </div>
                            )}

                            <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                                <Activity className="h-3.5 w-3.5 shrink-0" />
                                <span className="tabular-nums">
                                    Submitted {formatBangkokDate(submission.created_at)}
                                </span>
                            </div>
                        </div>
                    </section>
                </aside>
            </div>
        </div>
    )
}
