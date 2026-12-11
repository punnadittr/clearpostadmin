import { NextResponse } from 'next/server'

export const privateDocumentHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' }
const viewTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','application/pdf'])

export async function normalizePdfBlobIfNeeded(file: Blob, originalName: string): Promise<Blob> {
    const mimeType = (file.type || '').split(';')[0].trim().toLowerCase()
    if (!/\.pdf$/i.test(originalName) || (mimeType && mimeType !== 'application/octet-stream')) {
        return file
    }
    const header = new Uint8Array(await file.slice(0, 1024).arrayBuffer())
    for (let i = 0; i <= header.length - 5; i++) {
        if (
            header[i] === 0x25 &&
            header[i + 1] === 0x50 &&
            header[i + 2] === 0x44 &&
            header[i + 3] === 0x46 &&
            header[i + 4] === 0x2d
        ) {
            return new Blob([file], { type: 'application/pdf' })
        }
    }
    return file
}

export function privateDocumentResponse(file: Blob, originalName: string, download: boolean, preview = false) {
    const name = originalName.replace(/[\r\n\0/\\]/g, '').slice(0, 200) || 'Attachment'
    const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, '_')
    const encoded = encodeURIComponent(name).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())
    const mimeType = (file.type || '').split(';')[0].trim().toLowerCase()
    const inline = !download && viewTypes.has(mimeType) && /\.(jpe?g|png|webp|gif|avif|pdf)$/i.test(name)
    // Stream under the admin session; never issue a bearer URL that can be shared.
    let offset = 0
    const body = new ReadableStream<Uint8Array>({
        async pull(controller) {
            if (offset >= file.size) { controller.close(); return }
            const end = Math.min(offset + 64 * 1024, file.size)
            const bytes = new Uint8Array(await file.slice(offset, end).arrayBuffer())
            offset = end
            controller.enqueue(bytes)
        },
    })
    const contentType = preview && inline ? 'application/octet-stream' : (inline ? mimeType : 'application/octet-stream')
    const contentDisposition = preview && inline
        ? 'inline'
        : (inline ? 'inline' : 'attachment') + '; filename="' + fallback + '"; filename*=UTF-8\'\'' + encoded
    return new NextResponse(body, { status: 200, headers: {
        ...privateDocumentHeaders, 'Content-Type': contentType,
        'Content-Disposition': contentDisposition,
        'Content-Security-Policy': "sandbox; default-src 'none'", 'Content-Length': String(file.size),
    } })
}
