import { toDateOnly } from '@/domain/expiration'
import { resolveItemUnit } from '@/domain/items'
import type { ItemForm } from '@/types/item'
import type { ShoppingListItem } from '@/types/shoppingList'

export const DEFAULT_PANTRY_EXPIRATION_DAYS = 7

/**
 * Builds the initial pantry form from a shopping list item. The user still
 * reviews and changes these values before the item is created.
 */
export function buildPantryFormFromShoppingItem(
  item: ShoppingListItem,
  today: Date = new Date(),
): ItemForm {
  const expiration = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + DEFAULT_PANTRY_EXPIRATION_DAYS,
  )

  return {
    name: item.name.trim(),
    category: 'other',
    quantity:
      typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount > 0
        ? item.amount
        : 1,
    unit: resolveItemUnit(item.unit),
    expirationDate: toDateOnly(expiration),
  }
}
