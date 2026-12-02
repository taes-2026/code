import { normalizeBarcode } from '@/domain/barcode'
import type { ItemCategory, ItemUnit } from '@/domain/items'

export interface ProductLookupResult {
  barcode: string
  name: string
  brand: string | null
  category: ItemCategory
  quantity: number
  unit: ItemUnit
  imageUrl: string | null
}

interface OpenFoodFactsProduct {
  code?: string
  product_name?: string
  product_name_pt?: string
  generic_name?: string
  brands?: string
  categories?: string
  categories_tags?: string[]
  quantity?: string
  product_quantity?: number | string
  product_quantity_unit?: string
  image_front_small_url?: string
  image_url?: string
}

interface OpenFoodFactsResponse {
  status?: number
  product?: OpenFoodFactsProduct
}

interface PackSize {
  quantity: number
  unit: ItemUnit
}

const API_BASE = 'https://world.openfoodfacts.org/api/v2/product'

const PRODUCT_FIELDS = [
  'code',
  'product_name',
  'product_name_pt',
  'generic_name',
  'brands',
  'categories',
  'categories_tags',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'image_front_small_url',
  'image_url',
].join(',')

interface CategoryRule {
  category: ItemCategory
  patterns: RegExp[]
}

// Rules are evaluated in order: a product tagged as both "vegetable oil" and
// "vegetables" should land in the pantry, not the vegetable drawer.
const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'frozen',
    patterns: [/frozen/, /ice[- ]?cream/, /congelado/, /gelado/],
  },
  {
    category: 'drinks',
    patterns: [
      /beverage/,
      /\bdrinks?\b/,
      /water/,
      /juice/,
      /soda/,
      /soft[- ]?drink/,
      /beer/,
      /wine/,
      /coffee/,
      /\btea\b/,
      /agua/,
      /sumo/,
      /refrigerante/,
      /cerveja/,
      /vinho/,
      /cafe/,
    ],
  },
  {
    category: 'dairy',
    patterns: [
      /dairy/,
      /dairies/,
      /\bmilk/,
      /cheese/,
      /yogurt/,
      /yoghurt/,
      /butter/,
      /\bcream\b/,
      /leite/,
      /queijo/,
      /iogurte/,
      /manteiga/,
      /natas/,
    ],
  },
  {
    category: 'meat',
    patterns: [
      /\bmeat/,
      /poultry/,
      /chicken/,
      /\bbeef\b/,
      /pork/,
      /sausage/,
      /\bham\b/,
      /bacon/,
      /turkey/,
      /carne/,
      /frango/,
      /porco/,
      /vaca/,
      /salsicha/,
    ],
  },
  {
    category: 'fish',
    patterns: [
      /fish/,
      /seafood/,
      /shellfish/,
      /salmon/,
      /tuna/,
      /sardine/,
      /peixe/,
      /atum/,
      /sardinha/,
    ],
  },
  {
    category: 'pantry',
    patterns: [
      /grocer/,
      /pasta/,
      /rice/,
      /cereal/,
      /bread/,
      /flour/,
      /sugar/,
      /\boils?\b/,
      /sauce/,
      /condiment/,
      /spice/,
      /snack/,
      /chocolate/,
      /spread/,
      /canned/,
      /preserve/,
      /honey/,
      /jam/,
      /massa/,
      /arroz/,
      /cereais/,
      /pao/,
      /farinha/,
      /acucar/,
      /oleo/,
      /azeite/,
      /molho/,
      /especiaria/,
      /doce/,
      /\bmel\b/,
      /compota/,
      /conserva/,
    ],
  },
  {
    category: 'fruits',
    patterns: [
      /fruit/,
      /apple/,
      /banana/,
      /orange/,
      /berr(y|ies)/,
      /grape/,
      /melon/,
      /fruta/,
      /\bmaca\b/,
      /laranja/,
      /\buva\b/,
      /melao/,
    ],
  },
  {
    category: 'vegetables',
    patterns: [
      /vegetable/,
      /legume/,
      /salad/,
      /tomato/,
      /potato/,
      /onion/,
      /carrot/,
      /tomate/,
      /batata/,
      /cebola/,
      /cenoura/,
      /salada/,
    ],
  },
]

const SIZE_UNITS: Record<string, { unit: ItemUnit; factor: number }> = {
  g: { unit: 'g', factor: 1 },
  gr: { unit: 'g', factor: 1 },
  grs: { unit: 'g', factor: 1 },
  grama: { unit: 'g', factor: 1 },
  gramas: { unit: 'g', factor: 1 },
  kg: { unit: 'kg', factor: 1 },
  kgs: { unit: 'kg', factor: 1 },
  quilo: { unit: 'kg', factor: 1 },
  quilos: { unit: 'kg', factor: 1 },
  l: { unit: 'l', factor: 1 },
  lt: { unit: 'l', factor: 1 },
  lts: { unit: 'l', factor: 1 },
  litro: { unit: 'l', factor: 1 },
  litros: { unit: 'l', factor: 1 },
  ml: { unit: 'ml', factor: 1 },
  mls: { unit: 'ml', factor: 1 },
  cl: { unit: 'ml', factor: 10 },
  dl: { unit: 'ml', factor: 100 },
  oz: { unit: 'g', factor: 28.3495 },
  lb: { unit: 'g', factor: 453.592 },
  lbs: { unit: 'g', factor: 453.592 },
  un: { unit: 'unit', factor: 1 },
  und: { unit: 'unit', factor: 1 },
  unid: { unit: 'unit', factor: 1 },
  unidade: { unit: 'unit', factor: 1 },
  unidades: { unit: 'unit', factor: 1 },
  unit: { unit: 'unit', factor: 1 },
  units: { unit: 'unit', factor: 1 },
  pack: { unit: 'pack', factor: 1 },
  packet: { unit: 'pack', factor: 1 },
  embalagem: { unit: 'pack', factor: 1 },
  embalagens: { unit: 'pack', factor: 1 },
}

export class ProductLookupError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ProductLookupError'
  }
}

/**
 * Looks a GTIN up in Open Food Facts, a free public product database.
 * Returns `null` when the barcode is unknown, so callers can offer the manual
 * entry fallback, and throws when the database itself cannot be reached.
 */
export async function lookupProduct(
  barcode: string,
  signal?: AbortSignal,
): Promise<ProductLookupResult | null> {
  const code = normalizeBarcode(barcode)

  if (!code) return null

  const response = await fetch(
    `${API_BASE}/${encodeURIComponent(code)}.json?fields=${encodeURIComponent(PRODUCT_FIELDS)}`,
    {
      signal,
      headers: { Accept: 'application/json' },
    },
  )

  if (response.status === 404) return null

  if (!response.ok) {
    throw new ProductLookupError(
      `Não foi possível consultar a base de dados de produtos (${response.status}).`,
    )
  }

  const data = (await response.json()) as OpenFoodFactsResponse

  if (data.status !== 1 || !data.product) return null

  return mapProduct(code, data.product)
}

export function mapProduct(
  barcode: string,
  product: OpenFoodFactsProduct,
): ProductLookupResult | null {
  const name = firstNonEmpty(
    product.product_name_pt,
    product.product_name,
    product.generic_name,
    product.brands,
  )

  if (!name) return null

  const packSize = parsePackSize(
    product.quantity,
    product.product_quantity,
    product.product_quantity_unit,
  )

  return {
    barcode,
    name: name.slice(0, 80),
    brand: firstNonEmpty(product.brands)?.slice(0, 80) ?? null,
    category: classifyCategory(product.categories_tags ?? [], product.categories ?? '', name),
    quantity: packSize?.quantity ?? 1,
    unit: packSize?.unit ?? 'unit',
    imageUrl: firstNonEmpty(product.image_front_small_url, product.image_url) ?? null,
  }
}

export function classifyCategory(tags: string[], categories: string, name = ''): ItemCategory {
  const haystack = normalizeText([...tags, categories, name].join(' '))

  for (const rule of CATEGORY_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(haystack))) return rule.category
  }

  return 'other'
}

/**
 * Turns Open Food Facts' size fields ("6 x 125 g", "1,5 L", product_quantity
 * 400 g) into a quantity and one of the units supported by the pantry form.
 */
export function parsePackSize(
  quantityText?: string | null,
  productQuantity?: number | string | null,
  productQuantityUnit?: string | null,
): PackSize | null {
  if (productQuantity !== null && productQuantity !== undefined && productQuantity !== '') {
    const amount = parseAmount(productQuantity)

    if (amount !== null && amount > 0 && productQuantityUnit) {
      const scaled = scaleAmount(amount, productQuantityUnit)

      if (scaled) return scaled
    }
  }

  const text = quantityText?.trim()

  if (!text) return null

  const multiple = text.match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*([a-zçãé]+)/i)

  if (multiple) {
    const first = parseAmount(multiple[1] ?? '')
    const second = parseAmount(multiple[2] ?? '')
    const scaled =
      first !== null && second !== null ? scaleAmount(first * second, multiple[3] ?? '') : null

    if (scaled) return scaled
  }

  const single = text.match(/(\d+(?:[.,]\d+)?)\s*([a-zçãé]+)/i)

  if (single) {
    const amount = parseAmount(single[1] ?? '')
    const scaled = amount !== null ? scaleAmount(amount, single[2] ?? '') : null

    if (scaled) return scaled
  }

  const bare = text.match(/(\d+(?:[.,]\d+)?)/)

  if (bare) {
    const amount = parseAmount(bare[1] ?? '')

    if (amount !== null && amount > 0) return { quantity: amount, unit: 'unit' }
  }

  return null
}

function scaleAmount(amount: number, unit: string): PackSize | null {
  const entry = SIZE_UNITS[unit.toLowerCase().replace(/[.\s]/g, '')]

  if (!entry) return null

  return { quantity: roundAmount(amount * entry.factor), unit: entry.unit }
}

function parseAmount(value: string | number): number | null {
  const amount = typeof value === 'number' ? value : Number(value.replace(',', '.'))

  return Number.isFinite(amount) ? amount : null
}

function roundAmount(value: number): number {
  return Math.round(value * 100) / 100
}

function firstNonEmpty(...values: (string | null | undefined)[]): string | undefined {
  return values.map((value) => value?.trim()).find((value): value is string => Boolean(value))
}

function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}
