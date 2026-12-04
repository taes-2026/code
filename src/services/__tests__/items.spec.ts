import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { find, save } from '@/lib/storage'
import { remove, update } from '@/services/items'
import type { InventoryItem, ItemForm } from '@/types/item'

vi.mock('@/lib/storage', () => ({
  find: vi.fn(),
  save: vi.fn(),
  subscribe: vi.fn(),
}))

const NOW = '2026-03-01T10:00:00.000Z'

function makeItem(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 'item-1',
    name: 'Leite',
    category: 'dairy',
    quantity: 2,
    unit: 'l',
    expirationDate: '2026-12-31',
    barcode: '5601234567890',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

const FORM: ItemForm = {
  name: 'Leite meio gordo',
  category: 'dairy',
  quantity: 1.5,
  unit: 'l',
  expirationDate: '2026-12-31',
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(NOW))
  vi.clearAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('remove', () => {
  it('remove apenas o item indicado e mantém os restantes', () => {
    const item = makeItem()
    const other = makeItem({
      id: 'item-2',
      name: 'Farinha',
      category: 'pantry',
      quantity: 1,
      unit: 'kg',
    })
    vi.mocked(find).mockReturnValue([item, other])

    const result = remove(item.id)

    expect(result).toBe(true)
    expect(save).toHaveBeenCalledWith('items', [other])
  })

  it('remove o último item da despensa', () => {
    vi.mocked(find).mockReturnValue([makeItem()])

    const result = remove('item-1')

    expect(result).toBe(true)
    expect(save).toHaveBeenCalledWith('items', [])
  })

  it('devolve false e não grava quando o item já não existe', () => {
    vi.mocked(find).mockReturnValue([makeItem()])

    const result = remove('missing')

    expect(result).toBe(false)
    expect(save).not.toHaveBeenCalled()
  })
})

describe('update', () => {
  it('altera nome, categoria, quantidade e unidade do item indicado', () => {
    const item = makeItem()
    const other = makeItem({
      id: 'item-2',
      name: 'Farinha',
      category: 'pantry',
      quantity: 1,
      unit: 'kg',
    })
    vi.mocked(find).mockReturnValue([item, other])

    const result = update(item.id, FORM)

    expect(result).toEqual({ ...item, ...FORM, updatedAt: NOW })
    expect(save).toHaveBeenCalledWith('items', [result, other])
  })

  it('preserva o id, o código de barras e a data de criação', () => {
    const item = makeItem()
    vi.mocked(find).mockReturnValue([item])

    const result = update(item.id, FORM)

    expect(result).toMatchObject({
      id: item.id,
      barcode: item.barcode,
      createdAt: item.createdAt,
      updatedAt: NOW,
    })
  })

  it('não apaga o código de barras quando o formulário não o indica', () => {
    const item = makeItem()
    vi.mocked(find).mockReturnValue([item])

    const result = update(item.id, FORM)

    expect(result?.barcode).toBe(item.barcode)
  })

  it('substitui o código de barras quando o formulário o indica', () => {
    const item = makeItem()
    vi.mocked(find).mockReturnValue([item])

    const result = update(item.id, { ...FORM, barcode: ' 999888777 ' })

    expect(result?.barcode).toBe('999888777')
  })

  it('remove espaços à volta do nome', () => {
    const item = makeItem()
    vi.mocked(find).mockReturnValue([item])

    const result = update(item.id, { ...FORM, name: '  Leite  ' })

    expect(result?.name).toBe('Leite')
  })

  it('devolve null e não grava quando o item já não existe', () => {
    vi.mocked(find).mockReturnValue([makeItem()])

    const result = update('missing', FORM)

    expect(result).toBeNull()
    expect(save).not.toHaveBeenCalled()
  })
})
