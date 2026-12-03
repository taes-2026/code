export const CATEGORIES: Record<string, string> = {
  fruits: 'Fruits',
  vegetables: 'Vegetables',
  meat: 'Meat',
  fish: 'Fish',
  dairy: 'Dairy',
  pantry: 'Pantry',
  drinks: 'Drinks',
  frozen: 'Frozen',
  other: 'Other',
}

export const UNITS = {
  unit: 'Unit(s)',
  kg: 'kg',
  g: 'g',
  l: 'L',
  ml: 'ml',
  pack: 'Pack',
} as const

export type ItemCategory = keyof typeof CATEGORIES | (string & {})
export type ItemUnit = keyof typeof UNITS

const UNIT_ALIASES: Record<string, ItemUnit> = {
  un: 'unit',
  unidade: 'unit',
  unidades: 'unit',
  units: 'unit',
  embalagem: 'pack',
  embalagens: 'pack',
  pacote: 'pack',
  pacotes: 'pack',
}

/**
 * Converts a free-form unit (for example, one coming from a recipe ingredient)
 * into a unit supported by the pantry. Unknown values fall back to "unit".
 */
export function resolveItemUnit(value?: string | null): ItemUnit {
  const normalized = (value ?? '').trim().toLowerCase()

  if (Object.prototype.hasOwnProperty.call(UNITS, normalized)) {
    return normalized as ItemUnit
  }

  return UNIT_ALIASES[normalized] ?? 'unit'
}
