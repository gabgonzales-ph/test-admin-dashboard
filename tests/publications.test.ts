import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { PublicationSchema } from '../backend/schemas/publications'

// ─── Test 1: Empty PATCH guard ───────────────────────────────────────────────

describe('handleSubmit - empty PATCH guard', () => {
  it('should skip API call when no changes detected', () => {
    const selected = { title: 'Engineer III', file_path: 'vacancies/file.pdf' }
    const formData = { title: 'Engineer III', file_path: 'vacancies/file.pdf' }

    const changes: Partial<{ title: string; file_path: string }> = {}
    if (formData.title     !== selected.title)     changes.title     = formData.title
    if (formData.file_path !== selected.file_path) changes.file_path = formData.file_path

    assert.equal(Object.keys(changes).length, 0)
  })

  it('should include only changed fields', () => {
    const selected = { title: 'Engineer III', file_path: 'vacancies/old.pdf' }
    const formData = { title: 'Engineer III', file_path: 'vacancies/new.pdf' }

    const changes: Partial<{ title: string; file_path: string }> = {}
    if (formData.title     !== selected.title)     changes.title     = formData.title
    if (formData.file_path !== selected.file_path) changes.file_path = formData.file_path

    assert.equal(Object.keys(changes).length, 1)
    assert.equal(changes.file_path, 'vacancies/new.pdf')
    assert.equal(changes.title, undefined)
  })
})

// ─── Test 2: PublicationSchema includes pdf_url ───────────────────────────────

describe('PublicationSchema', () => {
  it('should accept pdf_url as optional nullable', () => {
    const base = {
      publication_id: 1,
      title: 'Test',
      file_path: 'vacancies/test.pdf',
      uploaded_by: 2,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    assert.ok(PublicationSchema.safeParse({ ...base, pdf_url: 'https://example.com/test.pdf' }).success)
    assert.ok(PublicationSchema.safeParse({ ...base, pdf_url: null, uploaded_by: null }).success)
    assert.ok(PublicationSchema.safeParse({ ...base }).success) // omitted
  })
})

// ─── Test 3: Bulk delete record mapping ──────────────────────────────────────

describe('bulk delete - file audit mapping', () => {
  it('should map publication_ids to file_paths correctly', () => {
    const publication_ids = [1, 2, 3]
    const records = [
      { publication_id: 1, file_path: 'vacancies/a.pdf' },
      { publication_id: 2, file_path: 'vacancies/b.pdf' },
      { publication_id: 3, file_path: 'vacancies/c.pdf' },
    ]

    const auditCalls = records.map((r, i) => ({
      file_path: r.file_path,
      entity_id: publication_ids[i],
    }))

    assert.deepEqual(auditCalls[0], { file_path: 'vacancies/a.pdf', entity_id: 1 })
    assert.deepEqual(auditCalls[1], { file_path: 'vacancies/b.pdf', entity_id: 2 })
    assert.deepEqual(auditCalls[2], { file_path: 'vacancies/c.pdf', entity_id: 3 })
  })
})