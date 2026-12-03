import { beforeEach, describe, expect, it, vi } from 'vitest'
import { find, save } from '@/lib/storage'
import { create as createPantryItem } from '@/services/items'
import { moveShoppingItemToPantry } from '@/services/shoppingList'
import type { InventoryItem, ItemForm } from '@/types/item'
import type { ShoppingListItem } from '@/types/shoppingList'

vi.mock('@/lib/storage', () => ({
  find: vi.fn(),
  save: vi.fn(),
  subscribe: vi.fn(),
}))

vi.mock('@/services/items', () => ({
  create: vi.fn(),
}))

const SHOPPING_ITEM: ShoppingListItem = {
  id: 'shopping-1',
  name: 'Leite',
  amount: 2,
  unit: 'l',
  checked: true,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const FORM: ItemForm = {
  name: 'Leite',
  category: 'dairy',
  quantity: 2,
  unit: 'l',
  expirationDate: '2026-01-22',
}

const PANTRY_ITEM: InventoryItem = {
  id: 'pantry-1',
  ...FORM,
  createdAt: '2026-01-15T10:00:00.000Z',
  updatedAt: '2026-01-15T10:00:00.000Z',
}

describe('moveShoppingItemToPantry', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('cria o item na despensa e só depois o remove da lista de compras', () => {
    vi.mocked(find).mockReturnValue([SHOPPING_ITEM])
    vi.mocked(createPantryItem).mockReturnValue(PANTRY_ITEM)

    const result = moveShoppingItemToPantry(SHOPPING_ITEM.id, FORM)

    expect(createPantryItem).toHaveBeenCalledWith(FORM)
    expect(save).toHaveBeenCalledWith('shoppingList', [])
    expect(result).toBe(PANTRY_ITEM)
  })

  it('mantém o item na lista de compras quando a criação na despensa falha', () => {
    vi.mocked(find).mockReturnValue([SHOPPING_ITEM])
    vi.mocked(createPantryItem).mockImplementation(() => {
      throw new Error('Falha ao guardar.')
    })

    expect(() => moveShoppingItemToPantry(SHOPPING_ITEM.id, FORM)).toThrow('Falha ao guardar.')
    expect(save).not.toHaveBeenCalled()
  })

  it('falha quando o item já não existe na lista de compras', () => {
    vi.mocked(find).mockReturnValue([])

    expect(() => moveShoppingItemToPantry('missing', FORM)).toThrow(
      'The item no longer exists in the shopping list.',
    )
    expect(createPantryItem).not.toHaveBeenCalled()
  })
})
