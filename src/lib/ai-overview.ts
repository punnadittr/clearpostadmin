import { z } from 'zod'

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen'
export const FALLBACK_GEMINI_MODELS = new Set(['gemini-3.8-flash', 'gemini-3.5-flash-lite'])

export function isFallbackGeminiModel(model?: string | null): boolean {
    return FALLBACK_GEMINI_MODELS.has((model ?? '').trim())
}
export const CASE_AI_OVERVIEWS_TABLE = 'case_ai_overviews'
export const CASE_AI_OVERVIEW_COLUMNS =
    'case_type,case_id,status,overview,meta,error_message,created_at,updated_at'
export const STALE_PROCESSING_MS = 4 * 60 * 1000
export const STALE_PENDING_MS = 10 * 60 * 1000

export type MissingInfoItem = {
    field: string
    reason: string
    priority: 'high' | 'medium'
}

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'critical'
export type ImportanceLevel = 'low' | 'medium' | 'high'
export type ClearanceDifficultyLevel = 'easy' | 'moderate' | 'hard' | 'very_hard'

export type RatedDimension<T extends string> = {
    level: T
    reason: string
}

export type CaseAiOverview = {
    readiness: 'ready' | 'needs_info' | 'urgent_review'
    headline: string
    urgency: RatedDimension<UrgencyLevel>
    importance: RatedDimension<ImportanceLevel>
    clearanceDifficulty: RatedDimension<ClearanceDifficultyLevel>
    customerIntent: string
    itemsSummary: string[]
    missingInfo: MissingInfoItem[]
    clearanceNotes: string[]
}

export type CaseAiOverviewMeta = {
    model: string
    thinkingLevel?: string
    generatedAt: string
    attachmentsAnalyzed: string[]
    attachmentsSkipped: Array<{ name: string; reason: string }>
    trackingChecked?: {
        provider: string
        status: string
        carrierLabel: string
        trackingNumber?: string
    }
}

export type CaseAiOverviewResponse = {
    overview: CaseAiOverview
    meta: CaseAiOverviewMeta
}

export type CaseAiOverviewStatus = 'pending' | 'processing' | 'ready' | 'failed'

export type CaseAiOverviewDbRow = {
    case_type: 'submission' | 'suvarnabhumi'
    case_id: string
    status: CaseAiOverviewStatus
    overview: unknown
    meta: unknown
    error_message: string | null
    created_at: string
    updated_at: string
}

export const caseAiOverviewSchema = z.object({
    readiness: z.enum(['ready', 'needs_info', 'urgent_review']),
    headline: z.string().trim().min(1),
    urgency: z.object({
        level: z.enum(['low', 'medium', 'high', 'critical']),
        reason: z.string().trim().min(1),
    }),
    importance: z.object({
        level: z.enum(['low', 'medium', 'high']),
        reason: z.string().trim().min(1),
    }),
    clearanceDifficulty: z.object({
        level: z.enum(['easy', 'moderate', 'hard', 'very_hard']),
        reason: z.string().trim().min(1),
    }),
    customerIntent: z.string().trim().min(1),
    itemsSummary: z.array(z.string().trim()).transform((arr) => arr.filter(Boolean)),
    missingInfo: z.array(
        z.object({
            field: z.string().trim().min(1),
            reason: z.string().trim().min(1),
            priority: z.enum(['high', 'medium']),
        }),
    ),
    clearanceNotes: z.array(z.string().trim()).transform((arr) => arr.filter(Boolean)),
})

export const caseAiOverviewMetaSchema = z.object({
    model: z.string().trim().min(1),
    thinkingLevel: z.string().trim().min(1).optional(),
    generatedAt: z.string().trim().min(1),
    attachmentsAnalyzed: z.array(z.string()),
    attachmentsSkipped: z.array(
        z.object({
            name: z.string(),
            reason: z.string(),
        }),
    ),
    trackingChecked: z
        .object({
            provider: z.string().trim().min(1),
            status: z.string().trim().min(1),
            carrierLabel: z.string().trim().min(1),
            trackingNumber: z.string().trim().min(1).optional(),
        })
        .optional(),
})

export function parseCaseAiOverview(rawText: string): CaseAiOverview {
    let parsedJson: unknown
    try {
        parsedJson = JSON.parse(rawText)
    } catch {
        throw new Error('รูปแบบข้อมูลจาก AI ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง')
    }

    const result = caseAiOverviewSchema.safeParse(parsedJson)
    if (!result.success) {
        throw new Error('ข้อมูลสรุปจาก AI ไม่ครบถ้วน กรุณาลองใหม่อีกครั้ง')
    }
    return result.data
}

export function isActiveBackgroundJob(
    row: Pick<CaseAiOverviewDbRow, 'status' | 'updated_at'> | null | undefined,
    nowMs = Date.now(),
): boolean {
    if (!row) return false
    if (row.status !== 'pending' && row.status !== 'processing') return false
    const updatedMs = Date.parse(row.updated_at)
    if (!Number.isFinite(updatedMs)) return false
    const staleLimitMs = row.status === 'pending' ? STALE_PENDING_MS : STALE_PROCESSING_MS
    return nowMs - updatedMs < staleLimitMs
}

export function parseStoredOverviewRow(
    row: CaseAiOverviewDbRow | null | undefined,
): CaseAiOverviewResponse | null {
    if (!row || row.status !== 'ready') return null
    const parsedOverview = caseAiOverviewSchema.safeParse(row.overview)
    if (!parsedOverview.success) return null
    const parsedMeta = caseAiOverviewMetaSchema.safeParse(row.meta)
    if (!parsedMeta.success) return null
    return {
        overview: parsedOverview.data,
        meta: parsedMeta.data,
    }
}

const KNOWN_GEMINI_MODEL_LABELS: Record<string, string> = {
    'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
    'gemini-4-neon': 'Gemini 4 Neon',
    'gemini-4-carbon': 'Gemini 4 Carbon',
    'gemini-3.8-flash': 'Gemini 3.8 Flash',
    'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
}

export function formatGeminiModelLabel(
    model?: string | null,
    thinkingLevel?: string | null,
): string {
    const trimmed = typeof model === 'string' ? model.trim() : ''
    const baseLabel = !trimmed
        ? KNOWN_GEMINI_MODEL_LABELS[DEFAULT_GEMINI_MODEL]
        : KNOWN_GEMINI_MODEL_LABELS[trimmed] ||
          trimmed
              .split('-')
              .filter(Boolean)
              .map((part) => (/^\d/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)))
              .join(' ')

    const level = typeof thinkingLevel === 'string' ? thinkingLevel.trim().toUpperCase() : ''
    if (!level) return baseLabel
    const levelLabel = level.charAt(0) + level.slice(1).toLowerCase()
    return `${baseLabel} (${levelLabel})`
}
