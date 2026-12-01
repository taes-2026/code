export const CATEGORIES: Record<string, string> = {
  fruits: 'Frutas',
  vegetables: 'Legumes',
  meat: 'Carnes',
  fish: 'Peixe',
  dairy: 'Laticínios',
  pantry: 'Mercearia',
  drinks: 'Bebidas',
  frozen: 'Congelados',
  other: 'Outros',
}

export const UNITS = {
  unit: 'Unidade(s)',
  kg: 'kg',
  g: 'g',
  l: 'L',
  ml: 'ml',
  pack: 'Embalagem',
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
