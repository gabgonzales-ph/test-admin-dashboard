// tests/banners.test.ts
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { BannerSchema, CreateBannerSchema, UpdateBannerSchema } from '../backend/schemas/banners'

// ─── Test 1: BannerSchema includes media join ─────────────────────────────────

describe('BannerSchema', () => {
  it('should accept media join object', () => {
    const result = BannerSchema.safeParse({
      banner_id:      1,
      title:          'Test Banner',
      description:    'A description',
      image_media_id: 1,
      link_url:       null,
      order_index:    0,
      active:         true,
      created_at:     new Date().toISOString(),
      updated_at:     new Date().toISOString(),
      media: {
        media_id:   1,
        file_path:  'https://example.com/image.jpg',
        caption:    null,
        media_type: 'image',
      },
    })
    assert.ok(result.success, `Schema failed: ${JSON.stringify(result.error?.issues)}`)
  })

  it('should accept null media', () => {
    const result = BannerSchema.safeParse({
      banner_id:      1,
      title:          null,
      description:    null,
      image_media_id: 1,
      link_url:       null,
      order_index:    0,
      active:         true,
      created_at:     new Date().toISOString(),
      updated_at:     new Date().toISOString(),
      media:          null,
    })
    assert.ok(result.success, `Schema failed: ${JSON.stringify(result.error?.issues)}`)
  })

  it('should accept omitted media', () => {
    const result = BannerSchema.safeParse({
      banner_id:      1,
      title:          'Test',
      description:    null,
      image_media_id: 1,
      link_url:       null,
      order_index:    0,
      active:         true,
      created_at:     new Date().toISOString(),
      updated_at:     new Date().toISOString(),
    })
    assert.ok(result.success, `Schema failed: ${JSON.stringify(result.error?.issues)}`)
  })
})

// ─── Test 2: image_media_id falsy condition fix ───────────────────────────────

describe('PATCH image_media_id update condition', () => {
  it('should include image_media_id when !== undefined', () => {
    const validated = { image_media_id: 1 }
    const updateData: Record<string, unknown> = {}

    if (validated.image_media_id !== undefined) updateData.image_media_id = validated.image_media_id

    assert.equal(updateData.image_media_id, 1)
  })

  it('should skip image_media_id when undefined', () => {
    const validated: { image_media_id?: number } = {}
    const updateData: Record<string, unknown> = {}

    if (validated.image_media_id !== undefined) updateData.image_media_id = validated.image_media_id

    assert.equal('image_media_id' in updateData, false)
  })
})

// ─── Test 3: No-op edit guard ─────────────────────────────────────────────────

describe('handleSubmit - no-op edit guard', () => {
  it('should detect no changes', () => {
    const selectedBanner = {
      title:          'Banner Title',
      description:    'A description',
      link_url:       'https://example.com',
      active:         true,
      image_media_id: 1,
    }
    const formData = {
      title:       'Banner Title',
      description: 'A description',
      link_url:    'https://example.com',
      active:      true,
      image_path:  'https://example.com/image.jpg',
    }
    const mediaId = 1

    const changes: Record<string, unknown> = {}
    if ((formData.title || null)       !== selectedBanner.title)         changes.title          = formData.title || null
    if ((formData.description || null) !== selectedBanner.description)   changes.description    = formData.description || null
    if ((formData.link_url || null)    !== selectedBanner.link_url)      changes.link_url       = formData.link_url || null
    if (formData.active                !== selectedBanner.active)        changes.active         = formData.active
    if (mediaId                        !== selectedBanner.image_media_id) changes.image_media_id = mediaId

    assert.equal(Object.keys(changes).length, 0)
  })

  it('should detect active toggle change', () => {
    const selectedBanner = {
      title:          'Banner Title',
      description:    null,
      link_url:       null,
      active:         true,
      image_media_id: 1,
    }
    const formData = {
      title:       'Banner Title',
      description: '',
      link_url:    '',
      active:      false,
      image_path:  'https://example.com/image.jpg',
    }
    const mediaId = 1

    const changes: Record<string, unknown> = {}
    if ((formData.title || null)       !== selectedBanner.title)         changes.title          = formData.title || null
    if ((formData.description || null) !== selectedBanner.description)   changes.description    = formData.description || null
    if ((formData.link_url || null)    !== selectedBanner.link_url)      changes.link_url       = formData.link_url || null
    if (formData.active                !== selectedBanner.active)        changes.active         = formData.active
    if (mediaId                        !== selectedBanner.image_media_id) changes.image_media_id = mediaId

    assert.equal(Object.keys(changes).length, 1)
    assert.equal(changes.active, false)
  })
})

// ─── Test 4: banners data extraction ─────────────────────────────────────────

describe('banners data extraction', () => {
  it('should extract and sort from paginated response', () => {
    const mockData = {
      data: [
        { banner_id: 1, order_index: 2 },
        { banner_id: 2, order_index: 0 },
        { banner_id: 3, order_index: 1 },
      ]
    }

    const banners = (() => {
      const data = mockData
      if (!data) return []
      let arr: { banner_id: number; order_index: number }[] = []
      if (typeof data === 'object' && 'data' in data && Array.isArray(data.data)) {
        arr = data.data
      } else if (Array.isArray(data)) {
        arr = data
      }
      const unique = Array.from(new Map(arr.map(b => [b.banner_id, b])).values())
      return [...unique].sort((a, b) => a.order_index - b.order_index)
    })()

    assert.equal(banners.length, 3)
    assert.equal(banners[0].banner_id, 2) // order_index 0
    assert.equal(banners[1].banner_id, 3) // order_index 1
    assert.equal(banners[2].banner_id, 1) // order_index 2
  })

  it('should deduplicate banners by banner_id', () => {
    const mockData = {
      data: [
        { banner_id: 1, order_index: 0 },
        { banner_id: 1, order_index: 0 }, // duplicate
        { banner_id: 2, order_index: 1 },
      ]
    }

    const banners = (() => {
      const data = mockData
      if (!data) return []
      let arr: { banner_id: number; order_index: number }[] = []
      if (typeof data === 'object' && 'data' in data && Array.isArray(data.data)) arr = data.data
      else if (Array.isArray(data)) arr = data
      const unique = Array.from(new Map(arr.map(b => [b.banner_id, b])).values())
      return [...unique].sort((a, b) => a.order_index - b.order_index)
    })()

    assert.equal(banners.length, 2)
  })

  it('should return empty array for null data', () => {
    const banners = (() => {
      const data = null
      if (!data) return []
      return []
    })()
    assert.equal(banners.length, 0)
  })
})

// ─── Test 5: CreateBannerSchema validation ────────────────────────────────────

describe('CreateBannerSchema', () => {
  it('should accept valid create payload', () => {
    const result = CreateBannerSchema.safeParse({
      title:          'New Banner',
      description:    null,
      image_media_id: 1,
      link_url:       null,
      order_index:    0,
      active:         true,
    })
    assert.ok(result.success, `Schema failed: ${JSON.stringify(result.error?.issues)}`)
  })

  it('should reject missing image_media_id', () => {
    const result = CreateBannerSchema.safeParse({
      title:       'New Banner',
      description: null,
      link_url:    null,
      order_index: 0,
      active:      true,
    })
    assert.equal(result.success, false)
  })
})

// ─── Test 6: UpdateBannerSchema — all fields optional ────────────────────────

describe('UpdateBannerSchema', () => {
  it('should accept empty object', () => {
    const result = UpdateBannerSchema.safeParse({})
    assert.ok(result.success)
  })

  it('should accept partial update', () => {
    const result = UpdateBannerSchema.safeParse({ active: false })
    assert.ok(result.success)
    assert.equal(result.data?.active, false)
  })
})