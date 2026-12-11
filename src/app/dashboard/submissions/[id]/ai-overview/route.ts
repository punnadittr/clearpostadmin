import { NextRequest, NextResponse } from 'next/server'
import {
    CASE_AI_OVERVIEW_COLUMNS,
    CASE_AI_OVERVIEWS_TABLE,
    isActiveBackgroundJob,
    parseStoredOverviewRow,
    type CaseAiOverviewDbRow,
} from '@/lib/ai-overview'
import { privateDocumentHeaders } from '@/lib/private-document'
import { submissionLookupColumn } from '@/lib/submission-attachments'
import { createClient } from '@/utils/supabase/server'

export const dynamic = 'force-dynamic'

function jsonResponse(body: unknown, status: number) {
    return NextResponse.json(body, { status, headers: privateDocumentHeaders })
}

function errorResponse(message: string, status: number) {
    return jsonResponse({ error: message }, status)
}

async function authorizeAndLoadSubmissionId(id: string) {
    const lookupColumn = submissionLookupColumn(id)
    if (!lookupColumn) {
        return { error: errorResponse('Case not found.', 404) }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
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
        .select('id')
        .eq(lookupColumn, id)
        .maybeSingle<{ id: number }>()

    if (readError) {
        return { error: errorResponse('Could not load this case. Please try again.', 503) }
    }
    if (!submission) {
        return { error: errorResponse('Case not found.', 404) }
    }

    return { supabase, caseId: String(submission.id) }
}

export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params
    const auth = await authorizeAndLoadSubmissionId(id)
    if ('error' in auth) return auth.error

    const { supabase, caseId } = auth
    const { data: row, error: dbError } = await supabase
        .from(CASE_AI_OVERVIEWS_TABLE)
        .select(CASE_AI_OVERVIEW_COLUMNS)
        .eq('case_type', 'submission')
        .eq('case_id', caseId)
        .maybeSingle<CaseAiOverviewDbRow>()

    if (dbError) {
        return errorResponse('Could not load AI overview status.', 503)
    }

    const stored = parseStoredOverviewRow(row)
    if (stored) {
        return jsonResponse({ status: 'ready', ...stored, source: 'database' }, 200)
    }

    if (isActiveBackgroundJob(row)) {
        return jsonResponse({ status: row!.status }, 202)
    }

    if (row && (row.status === 'pending' || row.status === 'processing')) {
        return jsonResponse(
            { status: 'failed', error: 'การวิเคราะห์ครั้งก่อนหมดเวลา กรุณากดลองใหม่' },
            200,
        )
    }

    return jsonResponse(
        { status: row?.status ?? 'missing', error: row?.error_message ?? null },
        200,
    )
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params
    const auth = await authorizeAndLoadSubmissionId(id)
    if ('error' in auth) return auth.error

    const { supabase, caseId } = auth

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
        const { data: row, error: dbError } = await supabase
            .from(CASE_AI_OVERVIEWS_TABLE)
            .select(CASE_AI_OVERVIEW_COLUMNS)
            .eq('case_type', 'submission')
            .eq('case_id', caseId)
            .maybeSingle<CaseAiOverviewDbRow>()

        if (dbError) {
            return errorResponse('Could not load AI overview.', 503)
        }

        const stored = parseStoredOverviewRow(row)
        if (stored) {
            return jsonResponse({ status: 'ready', ...stored, source: 'database' }, 200)
        }

        if (isActiveBackgroundJob(row)) {
            return jsonResponse({ status: row!.status }, 202)
        }
    }

    const { error: enqueueError } = await supabase
        .from(CASE_AI_OVERVIEWS_TABLE)
        .upsert(
            {
                case_type: 'submission',
                case_id: caseId,
                status: 'pending',
                error_message: null,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'case_type,case_id' },
        )

    if (enqueueError) {
        return errorResponse('ไม่สามารถเริ่มการวิเคราะห์ในเบื้องหลังได้ กรุณาลองใหม่อีกครั้ง', 503)
    }

    return jsonResponse({ status: 'pending' }, 202)
}
