import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookupProduct, ProductLookupError } from '@/services/products'

function jsonResponse(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as Response
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('lookupProduct', () => {
  it('returns null when the public catalogue does not list the barcode', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(404, {}))
    vi.stubGlobal('fetch', fetchMock)

    await expect(lookupProduct('2000000012346')).resolves.toBeNull()
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('maps a listed product so the manual form can be prefilled', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          status: 1,
          product: {
            code: '5604055111008',
            product_name: 'Fastio água mineral natural',
            brands: 'Fastio',
            categories_tags: ['en:beverages', 'en:waters'],
            quantity: '1,5 L',
          },
        }),
      ),
    )

    await expect(lookupProduct('5604055111008')).resolves.toEqual({
      barcode: '5604055111008',
      name: 'Fastio água mineral natural',
      brand: 'Fastio',
      category: 'drinks',
      quantity: 1.5,
      unit: 'l',
      imageUrl: null,
    })
  })

  it('rejects barcodes that cannot be a GTIN without calling the catalogue', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(lookupProduct('123')).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws when the catalogue itself cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(503, {})))

    await expect(lookupProduct('5604055111008')).rejects.toBeInstanceOf(ProductLookupError)
  })
})
