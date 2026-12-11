import { NextRequest, NextResponse } from 'next/server'
import { privateDocumentHeaders } from '@/lib/private-document'
import {
    CASE_TRACKING_SNAPSHOT_COLUMNS,
    CASE_TRACKING_SNAPSHOTS_TABLE,
    detectCarrierFromTracking,
    normalizeTrackingNumber,
    parseStoredTrackingRow,
    type CaseTrackingSnapshotDbRow,
} from '@/lib/shipment-tracking'
import { submissionLookupColumn } from '@/lib/submission-attachments'
import { createClient } from '@/utils/supabase/server'

export const dynamic = 'force-dynamic'

const CACHE_TTL_MS = 60 * 60 * 1000

function jsonResponse(body: unknown, status: number) {
    return NextResponse.json(body, { status, headers: privateDocumentHeaders })
}

function errorResponse(message: string, status: number) {
    return jsonResponse({ error: message }, status)
}

async function authorizeAndLoadSubmission(id: string) {
    const lookupColumn = submissionLookupColumn(id)
    if (!lookupColumn) {
        return { error: errorResponse('Case not found.', 404) }
    }

    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
        return { error: errorResponse('Please sign in.', 401) }
    }

    const { data: allowed, error: accessError } = await supabase.rpc('can_read_suvarnabhumi_requests')
    if (accessError) {
        return { error: errorResponse('Could not verify access. Please try again.', 503) }
    }
    if (!allowed) {
        return { error: errorResponse('Access denied.', 403) }
    }

    const { data: submission, error: readError } = await supabase
        .from('form_submissions')
        .select('id, tracking_number, shipping_carrier')
        .eq(lookupColumn, id)
        .maybeSingle<{ id: number; tracking_number: string | null; shipping_carrier: string | null }>()

    if (readError) {
        return { error: errorResponse('Could not load this case. Please try again.', 503) }
    }
    if (!submission) {
        return { error: errorResponse('Case not found.', 404) }
    }

    return {
        supabase,
        caseId: String(submission.id),
        trackingNumber: submission.tracking_number,
        carrier: submission.shipping_carrier,
    }
}

export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params
    const auth = await authorizeAndLoadSubmission(id)
    if ('error' in auth) return auth.error

    const { supabase, caseId, trackingNumber, carrier } = auth
    const normalized = normalizeTrackingNumber(trackingNumber)
    if (!normalized) {
        return jsonResponse({ snapshot: null, detected: null, source: 'none' }, 200)
    }

    const { data: row, error: dbError } = await supabase
        .from(CASE_TRACKING_SNAPSHOTS_TABLE)
        .select(CASE_TRACKING_SNAPSHOT_COLUMNS)
        .eq('case_type', 'submission')
        .eq('case_id', caseId)
        .maybeSingle<CaseTrackingSnapshotDbRow>()

    if (dbError) {
        return errorResponse('Could not load tracking status.', 503)
    }

    const stored = parseStoredTrackingRow(row)
    if (stored && row?.tracking_number === normalized) {
        return jsonResponse({ snapshot: stored, source: 'cache' }, 200)
    }

    return jsonResponse(
        {
            snapshot: null,
            detected: detectCarrierFromTracking(normalized, carrier),
            source: 'none',
        },
        200,
    )
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params
    const auth = await authorizeAndLoadSubmission(id)
    if ('error' in auth) return auth.error

    const { supabase, caseId, trackingNumber } = auth
    const normalized = normalizeTrackingNumber(trackingNumber)
    if (!normalized) {
        return errorResponse('เคสนี้ยังไม่มีเลข Tracking ที่สามารถตรวจสอบได้', 400)
    }

    let force = false
    try {
        const body = await request.json()
        if (body && typeof body === 'object' && body.force === true) {
            force = true
        }
    } catch {
        // Empty or non-JSON body defaults to force = false.
    }

    if (!force) {
        const { data: row } = await supabase
            .from(CASE_TRACKING_SNAPSHOTS_TABLE)
            .select(CASE_TRACKING_SNAPSHOT_COLUMNS)
            .eq('case_type', 'submission')
            .eq('case_id', caseId)
            .maybeSingle<CaseTrackingSnapshotDbRow>()

        const stored = parseStoredTrackingRow(row)
        if (
            stored &&
            row?.tracking_number === normalized &&
            row.provider !== 'none' &&
            row.status !== 'error' &&
            row.status !== 'unconfigured' &&
            Date.now() - Date.parse(row.fetched_at) < CACHE_TTL_MS
        ) {
            return jsonResponse({ snapshot: stored, source: 'cache' }, 200)
        }
    }

    const { data: fnData, error: fnError } = await supabase.functions.invoke('lookup-shipment-tracking', {
        body: { case_type: 'submission', case_id: caseId, force },
    })

    if (fnError || !fnData || typeof fnData !== 'object' || !('snapshot' in fnData)) {
        return errorResponse('ไม่สามารถตรวจสอบสถานะพัสดุได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง', 502)
    }

    return jsonResponse(fnData, 200)
}
