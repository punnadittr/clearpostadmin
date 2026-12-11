const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

function load(relative, imports = {}) {
    const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8')
    const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    const module = { exports: {} }
    vm.runInNewContext(compiled, {
        module,
        exports: module.exports,
        console,
        URL,
        URLSearchParams,
        process,
        require: (name) => imports[name] || require(name),
    })
    return module.exports
}

const submissionAttachmentsLib = load('src/lib/submission-attachments.ts')
const submissionsLib = load('src/lib/submissions.ts')
const suvarnabhumiLib = load('src/lib/suvarnabhumi.ts')
const unifiedLib = load('src/lib/unified-cases.ts', {
    '@/lib/submission-attachments': submissionAttachmentsLib,
    '@/lib/submissions': submissionsLib,
    '@/lib/suvarnabhumi': suvarnabhumiLib,
})

test('parseUnifiedCaseFilters validates form filter, sanitizes search, and clamps page', () => {
    assert.equal(
        JSON.stringify(unifiedLib.parseUnifiedCaseFilters({})),
        JSON.stringify({ form: 'all', search: '', page: 1 }),
    )
    assert.equal(
        JSON.stringify(
            unifiedLib.parseUnifiedCaseFilters({
                form: 'suvarnabhumi',
                q: 'DHL,id.eq.1("drop") ปุณณดิศ',
                page: '3',
            }),
        ),
        JSON.stringify({
            form: 'suvarnabhumi',
            search: 'DHLid.eq.1drop ปุณณดิศ',
            page: 3,
        }),
    )
    assert.equal(
        JSON.stringify(unifiedLib.parseUnifiedCaseFilters({ form: 'unknown', page: '-5' })),
        JSON.stringify({ form: 'all', search: '', page: 1 }),
    )
})

test('unifiedCasesUrl builds clean URLs omitting defaults', () => {
    assert.equal(unifiedLib.unifiedCasesUrl({}), '/dashboard/submissions')
    assert.equal(
        unifiedLib.unifiedCasesUrl({ form: 'assessment', search: '123', page: 2 }),
        '/dashboard/submissions?form=assessment&q=123&page=2',
    )
    assert.equal(
        unifiedLib.unifiedCasesUrl({ form: 'suvarnabhumi', page: 1 }),
        '/dashboard/submissions?form=suvarnabhumi',
    )
})

test('normalizeSubmissionCase, normalizeSuvarnabhumiCase, and mergeUnifiedCases sort newest first', () => {
    const subItem = unifiedLib.normalizeSubmissionCase({
        id: 132,
        created_at: '2026-12-11T06:00:00Z',
        full_name: 'Alice',
        email: 'alice@example.com',
        whatsapp_number: null,
        shipping_carrier: 'express',
        tracking_number: '123456',
        item_description: 'Audio mixer',
        current_status: 'held',
        attachment_paths: ['a/1.pdf'],
        attachment_names: ['inv.pdf'],
        evidence_url: null,
    })
    const suvItem = unifiedLib.normalizeSuvarnabhumiCase({
        id: '403a7e29-4182-484f-959f-0361bcc3468c',
        created_at: '2026-12-11T07:00:00Z',
        full_name: 'Bob',
        carrier: 'dhl',
        contact_method: 'whatsapp',
        whatsapp_number: '+66812345678',
        email: null,
        tracking_number: 'AWB999',
        item_description: 'Laptop parts',
        courier_message: null,
        attachment_paths: ['x/1.png', 'x/2.png'],
        attachment_names: ['1.png', '2.png'],
    })

    assert.equal(subItem.displayId, '#132')
    assert.equal(subItem.href, '/dashboard/submissions/132')
    assert.equal(subItem.attachmentCount, 1)
    assert.equal(subItem.statusLabel, 'Held at Customs')

    assert.equal(suvItem.displayId, 'SUV-403A7E')
    assert.equal(suvItem.href, '/dashboard/suvarnabhumi/403a7e29-4182-484f-959f-0361bcc3468c')
    assert.equal(suvItem.carrierLabel, 'DHL')
    assert.equal(suvItem.attachmentCount, 2)
    assert.equal(suvItem.statusLabel, null)

    const merged = unifiedLib.mergeUnifiedCases([subItem, suvItem])
    assert.equal(
        JSON.stringify(merged.map((m) => m.key)),
        JSON.stringify(['suvarnabhumi:403a7e29-4182-484f-959f-0361bcc3468c', 'submission:132']),
    )
})
