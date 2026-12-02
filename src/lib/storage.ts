import type { RecipeBookmark, RecipeCollection } from '@/types/bookmark'
import type { InventoryItem } from '@/types/item'
import type { Profile } from '@/types/profile'
import type { RecipePreparation } from '@/types/preparation'
import type { RecipeDetails } from '@/services/recipes'
import type { ShoppingListItem } from '@/types/shoppingList'
import { DIETS } from '@/domain/diet'

const PREFIX = 'smartpantry'

export type StorageData = {
  profile: Profile | null
  profiles: Profile[]
  activeProfileId: string | null
  items: InventoryItem[]
  categories: Record<string, string>
  bookmarks: RecipeBookmark[]
  collections: RecipeCollection[]
  cachedRecipes: Record<string, RecipeDetails>
  shoppingList: ShoppingListItem[]
  preparations: RecipePreparation[]
}

export type StorageKey = keyof StorageData

export type StorageDataValidationError = {
  path: string
  message: string
}

type Validator<T> = (value: unknown, path: string) => StorageDataValidationError | null

type Entry<T> = {
  default: () => T
  validate: Validator<T>
  check: (value: unknown) => value is T
}

function entry<T>(
  defaultValue: () => T,
  validate: Validator<T>,
  check?: (value: unknown) => value is T,
): Entry<T> {
  return {
    default: defaultValue,
    validate,
    check: check ?? ((value): value is T => validate(value, 'data') === null),
  }
}

function invalid(path: string, message: string): StorageDataValidationError {
  return { path, message }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function expectString(value: unknown, path: string): StorageDataValidationError | null {
  return typeof value === 'string' ? null : invalid(path, 'deve ser uma string')
}

function expectNumber(value: unknown, path: string): StorageDataValidationError | null {
  return typeof value === 'number' ? null : invalid(path, 'deve ser um número')
}

function expectBoolean(value: unknown, path: string): StorageDataValidationError | null {
  return typeof value === 'boolean' ? null : invalid(path, 'deve ser um booleano')
}

function expectDate(value: unknown, path: string): StorageDataValidationError | null {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
    ? null
    : invalid(path, 'deve ser uma data válida')
}

function expectOptionalString(value: unknown, path: string): StorageDataValidationError | null {
  return value === undefined ? null : expectString(value, path)
}

function expectOptionalNumber(value: unknown, path: string): StorageDataValidationError | null {
  return value === undefined ? null : expectNumber(value, path)
}

function expectStringArray(value: unknown, path: string): StorageDataValidationError | null {
  if (!Array.isArray(value)) return invalid(path, 'deve ser uma lista')

  for (let index = 0; index < value.length; index++) {
    const error = expectString(value[index], `${path}[${index}]`)
    if (error) return error
  }

  return null
}

function expectArray(
  value: unknown,
  path: string,
  validateItem: (item: unknown, path: string) => StorageDataValidationError | null,
): StorageDataValidationError | null {
  if (!Array.isArray(value)) return invalid(path, 'deve ser uma lista')

  for (let index = 0; index < value.length; index++) {
    const error = validateItem(value[index], `${path}[${index}]`)
    if (error) return error
  }

  return null
}

const DIET_NAMES = Object.keys(DIETS).join(', ')

function expectDiet(value: unknown, path: string): StorageDataValidationError | null {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(DIETS, value)
    ? null
    : invalid(path, `deve ser uma das dietas: ${DIET_NAMES}`)
}

function validateInventoryItem(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  return (
    expectString(value.id, `${path}.id`) ??
    expectString(value.name, `${path}.name`) ??
    expectString(value.category, `${path}.category`) ??
    expectNumber(value.quantity, `${path}.quantity`) ??
    expectString(value.unit, `${path}.unit`) ??
    expectDate(value.expirationDate, `${path}.expirationDate`) ??
    expectOptionalString(value.barcode, `${path}.barcode`) ??
    expectDate(value.createdAt, `${path}.createdAt`) ??
    expectDate(value.updatedAt, `${path}.updatedAt`)
  )
}

function validateProfile(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  return (
    expectString(value.id, `${path}.id`) ??
    expectString(value.name, `${path}.name`) ??
    expectDiet(value.diet, `${path}.diet`) ??
    expectStringArray(value.intolerances, `${path}.intolerances`) ??
    expectStringArray(value.restrictions, `${path}.restrictions`) ??
    expectDate(value.createdAt, `${path}.createdAt`) ??
    expectDate(value.updatedAt, `${path}.updatedAt`)
  )
}

/**
 * Formato aceito ao ler o localStorage. É mais permissivo do que a validação
 * de importação para permitir a migração de perfis antigos sem `id`/datas.
 */
function isStoredProfile(value: unknown): value is Profile {
  if (!isRecord(value)) return false

  return (
    typeof value.name === 'string' &&
    typeof value.diet === 'string' &&
    Array.isArray(value.intolerances) &&
    Array.isArray(value.restrictions)
  )
}

function validateRecipeBookmark(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  return (
    expectNumber(value.id, `${path}.id`) ??
    expectString(value.title, `${path}.title`) ??
    expectString(value.image, `${path}.image`) ??
    expectStringArray(value.collectionIds, `${path}.collectionIds`) ??
    expectDate(value.createdAt, `${path}.createdAt`)
  )
}

function validateRecipeCollection(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  return (
    expectString(value.id, `${path}.id`) ??
    expectString(value.name, `${path}.name`) ??
    expectDate(value.createdAt, `${path}.createdAt`)
  )
}

function validateCachedRecipe(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  return expectNumber(value.id, `${path}.id`) ?? expectString(value.title, `${path}.title`)
}

function validateShoppingListItem(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  return (
    expectString(value.id, `${path}.id`) ??
    expectString(value.name, `${path}.name`) ??
    expectOptionalNumber(value.amount, `${path}.amount`) ??
    expectOptionalString(value.unit, `${path}.unit`) ??
    expectOptionalString(value.original, `${path}.original`) ??
    expectBoolean(value.checked, `${path}.checked`) ??
    expectOptionalNumber(value.recipeId, `${path}.recipeId`) ??
    expectOptionalString(value.recipeTitle, `${path}.recipeTitle`) ??
    expectDate(value.createdAt, `${path}.createdAt`)
  )
}

function validateRecipePreparation(
  value: unknown,
  path: string,
): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  return (
    expectString(value.id, `${path}.id`) ??
    expectNumber(value.recipeId, `${path}.recipeId`) ??
    expectString(value.title, `${path}.title`) ??
    expectString(value.image, `${path}.image`) ??
    expectDate(value.preparedAt, `${path}.preparedAt`)
  )
}

function validateCategories(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  for (const [key, label] of Object.entries(value)) {
    const error = expectString(label, `${path}.${key}`)
    if (error) return error
  }

  return null
}

function validateCachedRecipes(value: unknown, path: string): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid(path, 'deve ser um objeto')

  for (const [key, recipe] of Object.entries(value)) {
    const error = validateCachedRecipe(recipe, `${path}.${key}`)
    if (error) return error
  }

  return null
}

const entries: { [K in StorageKey]: Entry<StorageData[K]> } = {
  profile: entry<Profile | null>(
    () => null,
    (value, path) => (value === null ? null : validateProfile(value, path)),
    (value): value is Profile | null => value === null || isStoredProfile(value),
  ),
  profiles: entry<Profile[]>(
    () => [],
    (value, path) => expectArray(value, path, validateProfile),
    (value): value is Profile[] => Array.isArray(value) && value.every(isStoredProfile),
  ),
  activeProfileId: entry<string | null>(
    () => null,
    (value, path) =>
      value === null || typeof value === 'string'
        ? null
        : invalid(path, 'deve ser uma string ou null'),
  ),
  items: entry<InventoryItem[]>(
    () => [],
    (value, path) => expectArray(value, path, validateInventoryItem),
  ),
  categories: entry<Record<string, string>>(() => ({}), validateCategories),
  bookmarks: entry<RecipeBookmark[]>(
    () => [],
    (value, path) => expectArray(value, path, validateRecipeBookmark),
  ),
  collections: entry<RecipeCollection[]>(
    () => [],
    (value, path) => expectArray(value, path, validateRecipeCollection),
  ),
  cachedRecipes: entry<Record<string, RecipeDetails>>(() => ({}), validateCachedRecipes),
  shoppingList: entry<ShoppingListItem[]>(
    () => [],
    (value, path) => expectArray(value, path, validateShoppingListItem),
  ),
  preparations: entry<RecipePreparation[]>(
    () => [],
    (value, path) => expectArray(value, path, validateRecipePreparation),
  ),
}

export const STORAGE_KEYS = Object.keys(entries) as StorageKey[]

export function validateStorageData(value: unknown): StorageDataValidationError | null {
  if (!isRecord(value)) return invalid('data', 'deve ser um objeto')

  for (const key of STORAGE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      return invalid(key, 'está em falta')
    }

    const error = entries[key].validate(value[key], key)
    if (error) return error
  }

  return null
}

export function isStorageData(value: unknown): value is StorageData {
  return validateStorageData(value) === null
}

export class StorageError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'StorageError'
  }
}

let backend: Storage | null | undefined

function store(): Storage | null {
  if (backend !== undefined) return backend

  try {
    if (typeof window === 'undefined') throw new Error('no window')

    const test = `${PREFIX}:test`

    window.localStorage.setItem(test, '1')
    window.localStorage.removeItem(test)

    backend = window.localStorage
  } catch {
    backend = null
  }

  return backend
}

function requireStore(): Storage {
  const storage = store()

  if (!storage) throw new StorageError('O armazenamento local não está disponível.')

  return storage
}

const fullKey = (key: StorageKey) => `${PREFIX}:${key}`

export function find<K extends StorageKey>(key: K): StorageData[K] {
  const storage = store()

  if (!storage) return entries[key].default()

  const raw = storage.getItem(fullKey(key))

  if (raw === null) return entries[key].default()

  try {
    const value: unknown = JSON.parse(raw)

    if (!entries[key].check(value)) {
      console.error(`[storage] formato inesperado em "${fullKey(key)}"`)

      return entries[key].default()
    }

    return value
  } catch (error) {
    console.error(`[storage] JSON inválido em "${fullKey(key)}"`, error)

    return entries[key].default()
  }
}

export function readAll(): StorageData {
  return {
    profile: find('profile'),
    profiles: find('profiles'),
    activeProfileId: find('activeProfileId'),
    items: find('items'),
    categories: find('categories'),
    bookmarks: find('bookmarks'),
    collections: find('collections'),
    cachedRecipes: find('cachedRecipes'),
    shoppingList: find('shoppingList'),
    preparations: find('preparations'),
  }
}

export function save<K extends StorageKey>(key: K, value: StorageData[K]): void {
  const storage = requireStore()

  try {
    storage.setItem(fullKey(key), JSON.stringify(value))
  } catch (error) {
    throw new StorageError(`Não foi possível guardar "${key}".`, { cause: error })
  }
}

export function remove(key: StorageKey): void {
  store()?.removeItem(fullKey(key))
}

export function clear(): void {
  const storage = store()

  if (!storage) return

  const keys: string[] = []

  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)

    if (key?.startsWith(`${PREFIX}:`)) keys.push(key)
  }

  keys.forEach((key) => storage.removeItem(key))
}

export function subscribe<K extends StorageKey>(
  key: K,
  listener: (value: StorageData[K]) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}

  const handler = (event: StorageEvent) => {
    if (event.key !== fullKey(key)) return

    if (event.newValue === null) {
      listener(entries[key].default())

      return
    }

    try {
      const value: unknown = JSON.parse(event.newValue)

      listener(entries[key].check(value) ? value : entries[key].default())
    } catch {
      listener(entries[key].default())
    }
  }

  window.addEventListener('storage', handler)

  return () => window.removeEventListener('storage', handler)
}
