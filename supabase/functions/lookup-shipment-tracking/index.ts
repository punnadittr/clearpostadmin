import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { normalizeTrackingNumber, resolveCaseTrackingSnapshot } from './tracking.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BIGINT_ID_RE = /^[1-9]\d{0,18}$/

function jsonResponse(body: unknown, status: number) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed' }, 405)
    }

    let body: { case_type?: unknown; case_id?: unknown; force?: unknown }
    try {
        body = await req.json()
    } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400)
    }

    const caseType = body.case_type
    const caseId = typeof body.case_id === 'string' ? body.case_id.trim() : ''
    const validCaseId =
        (caseType === 'submission' && BIGINT_ID_RE.test(caseId)) ||
        (caseType === 'suvarnabhumi' && UUID_RE.test(caseId))

    if (!validCaseId) {
        return jsonResponse({ error: 'Invalid parameters' }, 400)
    }

    const authHeader = req.headers.get('Authorization') || ''
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!jwt) {
        return jsonResponse({ error: 'Unauthorized' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
        return jsonResponse({ error: 'Missing Supabase credentials' }, 500)
    }

    const supabaseUser = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${jwt}` } },
    })

    const {
        data: { user },
        error: userError,
    } = await supabaseUser.auth.getUser(jwt)
    if (userError || !user) {
        return jsonResponse({ error: 'Unauthorized' }, 401)
    }

    const { data: allowed, error: accessError } = await supabaseUser.rpc('can_read_suvarnabhumi_requests')
    if (accessError) {
        return jsonResponse({ error: 'Could not verify access' }, 503)
    }
    if (!allowed) {
        return jsonResponse({ error: 'Access denied' }, 403)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    })

    let trackingNumber: string | null = null
    let carrierHint: string | null = null

    if (caseType === 'submission') {
        const { data: submission, error } = await supabaseAdmin
            .from('form_submissions')
            .select('tracking_number, shipping_carrier')
            .eq('id', caseId)
            .maybeSingle()
        if (error || !submission) {
            return jsonResponse({ error: 'Case not found' }, 404)
        }
        trackingNumber = submission.tracking_number
        carrierHint = submission.shipping_carrier
    } else {
        const { data: reqRow, error } = await supabaseAdmin
            .from('suvarnabhumi_clearance_requests')
            .select('tracking_number, carrier')
            .eq('id', caseId)
            .maybeSingle()
        if (error || !reqRow) {
            return jsonResponse({ error: 'Case not found' }, 404)
        }
        trackingNumber = reqRow.tracking_number
        carrierHint = reqRow.carrier
    }

    if (!normalizeTrackingNumber(trackingNumber)) {
        return jsonResponse({ error: 'เคสนี้ยังไม่มีเลข Tracking ที่สามารถตรวจสอบได้' }, 400)
    }

    const result = await resolveCaseTrackingSnapshot(supabaseAdmin, {
        caseType: caseType as 'submission' | 'suvarnabhumi',
        caseId,
        trackingNumber,
        carrierHint,
        force: Boolean(body.force),
        maxCacheAgeMinutes: 60,
    })

    if (!result) {
        return jsonResponse({ error: 'ไม่สามารถตรวจสอบเลข Tracking นี้ได้' }, 400)
    }

    return jsonResponse(result, 200)
})
