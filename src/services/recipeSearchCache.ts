import type { RecipeSummary } from '@/services/recipes'

export const RECIPE_SEARCH_TTL_MS = 24 * 60 * 60 * 1000

/**
 Fica de fora de storagedata porque é uma cache descartável e não deve ir para as exportações.
 Se fosse obrigaria a mudar o formato de importação, e não é necessário.
 */
const STORAGE_KEY = 'smartpantry:recipeSearchCache'

type CachedSearch = {
  fetchedAt: string
  results: RecipeSummary[]
}

type SearchCache = Record<string, CachedSearch>

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function isCachedSearch(value: unknown): value is CachedSearch {
  if (typeof value !== 'object' || value === null) return false

  const entry = value as Record<string, unknown>

  // Uma lista vazia não serve de cache: mais vale voltar a pedir à API.
  return (
    typeof entry.fetchedAt === 'string' &&
    Array.isArray(entry.results) &&
    entry.results.length > 0
  )
}

function readCache(): SearchCache {
  const raw = storage()?.getItem(STORAGE_KEY)

  if (!raw) return {}

  try {
    const value: unknown = JSON.parse(raw)

    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}

    return Object.fromEntries(Object.entries(value).filter(([, entry]) => isCachedSearch(entry)))
  } catch {
    return {}
  }
}

function writeCache(cache: SearchCache): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch (error) {
    console.error('[recipes] não foi possível guardar a pesquisa em cache', error)
  }
}

function isFresh(entry: CachedSearch, now: Date): boolean {
  const fetchedAt = Date.parse(entry.fetchedAt)

  if (Number.isNaN(fetchedAt)) return false

  const age = now.getTime() - fetchedAt

  // Uma data no futuro (relógio alterado) conta como expirada, para não ficar presa.
  return age >= 0 && age < RECIPE_SEARCH_TTL_MS
}

export function buildRecipeSearchKey(params: URLSearchParams): string {
  const sorted = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))

  return new URLSearchParams(sorted).toString()
}

/** Devolve os resultados guardados se a pesquisa foi feita há menos de 24 horas. */
export function getFreshRecipeSearch(key: string, now: Date = new Date()): RecipeSummary[] | null {
  const entry = readCache()[key]

  return entry && isFresh(entry, now) ? entry.results : null
}

/** Guarda os resultados de uma pesquisa e descarta as pesquisas já expiradas. */
export function saveRecipeSearch(
  key: string,
  results: RecipeSummary[],
  now: Date = new Date(),
): void {
  const cache = Object.fromEntries(
    Object.entries(readCache()).filter(([, entry]) => isFresh(entry, now)),
  )

  cache[key] = { fetchedAt: now.toISOString(), results }

  writeCache(cache)
}
