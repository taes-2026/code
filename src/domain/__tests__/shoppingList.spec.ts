import { describe, expect, it } from 'vitest'
import { buildPantryFormFromShoppingItem } from '@/domain/shoppingList'
import type { ShoppingListItem } from '@/types/shoppingList'

function makeItem(overrides: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return {
    id: 'shopping-1',
    name: 'Leite',
    amount: 2,
    unit: 'g',
    checked: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('buildPantryFormFromShoppingItem', () => {
  const TODAY = new Date(2026, 0, 15, 10, 30)

  it('usa a quantidade, a unidade e uma validade de sete dias por defeito', () => {
    expect(buildPantryFormFromShoppingItem(makeItem(), TODAY)).toEqual({
      name: 'Leite',
      category: 'other',
      quantity: 2,
      unit: 'g',
      expirationDate: '2026-01-22',
    })
  })

  it('usa quantidade 1 quando o item não tem uma quantidade válida', () => {
    expect(buildPantryFormFromShoppingItem(makeItem({ amount: undefined }), TODAY).quantity).toBe(1)
    expect(buildPantryFormFromShoppingItem(makeItem({ amount: 0 }), TODAY).quantity).toBe(1)
    expect(buildPantryFormFromShoppingItem(makeItem({ amount: -2 }), TODAY).quantity).toBe(1)
  })

  it('normaliza unidades conhecidas e faz fallback para unit', () => {
    expect(buildPantryFormFromShoppingItem(makeItem({ unit: 'L' }), TODAY).unit).toBe('l')
    expect(buildPantryFormFromShoppingItem(makeItem({ unit: 'unidades' }), TODAY).unit).toBe('unit')
    expect(buildPantryFormFromShoppingItem(makeItem({ unit: 'tbsp' }), TODAY).unit).toBe('unit')
    expect(buildPantryFormFromShoppingItem(makeItem({ unit: undefined }), TODAY).unit).toBe('unit')
  })

  it('remove espaços à volta do nome', () => {
    expect(buildPantryFormFromShoppingItem(makeItem({ name: '  Leite  ' }), TODAY).name).toBe(
      'Leite',
    )
  })
})
