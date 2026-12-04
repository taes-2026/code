import { find, save, subscribe as subscribeStored } from '@/lib/storage'
import { mergePantryItems } from '@/domain/pantry'
import type { InventoryItem, ItemForm } from '@/types/item'

function buildItem(form: ItemForm): InventoryItem {
  const now = new Date().toISOString()
  const barcode = form.barcode?.trim()

  return {
    id: crypto.randomUUID(),
    name: form.name.trim(),
    category: form.category,
    quantity: form.quantity,
    unit: form.unit,
    expirationDate: form.expirationDate,
    ...(barcode ? { barcode } : {}),
    createdAt: now,
    updatedAt: now,
  }
}

export function findAll(): InventoryItem[] {
  const items = find('items')
  const merged = mergePantryItems(items)

  if (merged.length !== items.length) {
    try {
      save('items', merged)
    } catch (error) {
      console.error('[items] não foi possível consolidar itens duplicados', error)
    }
  }

  return merged
}

export function create(form: ItemForm): InventoryItem {
  const item = buildItem(form)

  save('items', [...findAll(), item])

  return item
}

/**
 * Changes the details of an item that is already in the pantry. The id,
 * barcode and creation date are preserved so the item keeps its identity.
 * Returns null when the item no longer exists.
 */
export function update(id: string, form: ItemForm): InventoryItem | null {
  const items = findAll()
  const index = items.findIndex((item) => item.id === id)
  const current = items[index]

  if (!current) return null

  const barcode = form.barcode?.trim()

  const updated: InventoryItem = {
    ...current,
    name: form.name.trim(),
    category: form.category,
    quantity: form.quantity,
    unit: form.unit,
    expirationDate: form.expirationDate,
    ...(barcode ? { barcode } : {}),
    updatedAt: new Date().toISOString(),
  }

  items[index] = updated
  save('items', items)

  return updated
}

/**
 * Removes an item from the pantry. Returns false when the item is no longer
 * stored, so the caller can show a message instead of assuming success.
 */
export function remove(id: string): boolean {
  const items = findAll()
  const next = items.filter((item) => item.id !== id)

  if (next.length === items.length) return false

  save('items', next)

  return true
}

export function subscribe(listener: (items: InventoryItem[]) => void): () => void {
  return subscribeStored('items', listener)
}
