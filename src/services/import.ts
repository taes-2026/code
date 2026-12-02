import {
  STORAGE_KEYS,
  clear,
  readAll,
  save,
  validateStorageData,
  type StorageData,
} from '@/lib/storage'
import { isIngredientMatch, normalizeName } from '@/domain/overlap'
import { APP_IDENTIFIER, EXPORT_VERSION, type AppDataExport } from '@/services/export'
import type { RecipeBookmark, RecipeCollection } from '@/types/bookmark'
import type { InventoryItem } from '@/types/item'
import type { Profile } from '@/types/profile'
import type { RecipePreparation } from '@/types/preparation'
import type { ShoppingListItem } from '@/types/shoppingList'

export class ImportError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ImportError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseAppDataExport(contents: string): AppDataExport {
  let value: unknown

  try {
    value = JSON.parse(contents)
  } catch (error) {
    throw new ImportError('O ficheiro não contém JSON válido.', { cause: error })
  }

  if (!isRecord(value) || value.app !== APP_IDENTIFIER) {
    throw new ImportError('O ficheiro não é uma exportação do SmartPantry.')
  }

  if (value.version !== EXPORT_VERSION) {
    throw new ImportError(`Versão de exportação não suportada: ${String(value.version)}.`)
  }

  if (typeof value.exportedAt !== 'string' || Number.isNaN(Date.parse(value.exportedAt))) {
    throw new ImportError('O ficheiro não contém uma data de exportação válida.')
  }

  const validationError = validateStorageData(value.data)

  if (validationError) {
    const path = validationError.path === 'data' ? 'data' : `data.${validationError.path}`

    throw new ImportError(
      `Os dados do ficheiro são inválidos: "${path}" ${validationError.message}.`,
    )
  }

  const data = value.data as StorageData

  return {
    app: APP_IDENTIFIER,
    version: EXPORT_VERSION,
    exportedAt: value.exportedAt,
    data,
  }
}

/**
 * Substitui todos os dados da aplicação pelos dados de um ficheiro exportado.
 * Em caso de falha ao guardar, tenta repor o estado anterior.
 */
export function importAppData(contents: string): AppDataExport {
  const exportData = parseAppDataExport(contents)
  const previous = readAll()

  try {
    clear()

    for (const key of STORAGE_KEYS) {
      save(key, exportData.data[key])
    }
  } catch (error) {
    try {
      clear()

      for (const key of STORAGE_KEYS) {
        save(key, previous[key])
      }
    } catch {
      // Não é possível recuperar o estado anterior; mantém-se o erro original.
    }

    throw new ImportError('Não foi possível guardar os dados importados.', { cause: error })
  }

  return exportData
}

function isNewer(candidate: string, current: string): boolean {
  const candidateTime = Date.parse(candidate)
  const currentTime = Date.parse(current)

  if (Number.isNaN(candidateTime)) return false
  if (Number.isNaN(currentTime)) return true

  return candidateTime > currentTime
}

function mergeByUpdatedAt<T extends { id: string; updatedAt: string }>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  const merged = [...current]
  const indexById = new Map(merged.map((item, index) => [item.id, index]))

  for (const item of incoming) {
    const index = indexById.get(item.id)

    if (index === undefined) {
      indexById.set(item.id, merged.length)
      merged.push(item)
      continue
    }

    if (isNewer(item.updatedAt, merged[index]!.updatedAt)) {
      merged[index] = item
    }
  }

  return merged
}

function collectProfiles(data: StorageData): Profile[] {
  const profiles = [...data.profiles]

  if (data.profile && !profiles.some((profile) => profile.id === data.profile?.id)) {
    profiles.push(data.profile)
  }

  return profiles
}

function mergeCollections(
  current: readonly RecipeCollection[],
  incoming: readonly RecipeCollection[],
): { collections: RecipeCollection[]; idMap: Map<string, string> } {
  const collections = [...current]
  const byId = new Map(collections.map((collection) => [collection.id, collection]))
  const byName = new Map(
    collections.map((collection) => [normalizeName(collection.name), collection]),
  )
  const idMap = new Map<string, string>()

  for (const collection of incoming) {
    const sameId = byId.get(collection.id)

    if (sameId) {
      idMap.set(collection.id, sameId.id)
      continue
    }

    const sameName = byName.get(normalizeName(collection.name))

    if (sameName) {
      idMap.set(collection.id, sameName.id)
      continue
    }

    collections.push(collection)
    byId.set(collection.id, collection)
    byName.set(normalizeName(collection.name), collection)
    idMap.set(collection.id, collection.id)
  }

  return { collections, idMap }
}

function mergeBookmarks(
  current: readonly RecipeBookmark[],
  incoming: readonly RecipeBookmark[],
  collectionIdMap: Map<string, string>,
  validCollectionIds: Set<string>,
): RecipeBookmark[] {
  const merged = current.map((bookmark) => ({
    ...bookmark,
    collectionIds: [...bookmark.collectionIds],
  }))
  const indexById = new Map(merged.map((bookmark, index) => [bookmark.id, index]))

  for (const bookmark of incoming) {
    const collectionIds = [
      ...new Set(
        bookmark.collectionIds
          .map((id) => collectionIdMap.get(id) ?? id)
          .filter((id) => validCollectionIds.has(id)),
      ),
    ]
    const index = indexById.get(bookmark.id)

    if (index === undefined) {
      indexById.set(bookmark.id, merged.length)
      merged.push({ ...bookmark, collectionIds })
      continue
    }

    merged[index] = {
      ...merged[index]!,
      collectionIds: [...new Set([...merged[index]!.collectionIds, ...collectionIds])],
    }
  }

  return merged
}

function mergeCachedRecipes(
  current: StorageData['cachedRecipes'],
  incoming: StorageData['cachedRecipes'],
): StorageData['cachedRecipes'] {
  return { ...incoming, ...current }
}

function isSameShoppingItem(a: ShoppingListItem, b: ShoppingListItem): boolean {
  return normalizeName(a.name) === normalizeName(b.name) || isIngredientMatch(a.name, b.name)
}

function mergeShoppingList(
  current: readonly ShoppingListItem[],
  incoming: readonly ShoppingListItem[],
): ShoppingListItem[] {
  const merged = [...current]
  const ids = new Set(merged.map((item) => item.id))

  for (const item of incoming) {
    if (ids.has(item.id)) continue

    const alreadyListed = merged.some(
      (existing) => existing.checked === item.checked && isSameShoppingItem(existing, item),
    )

    if (alreadyListed) continue

    ids.add(item.id)
    merged.push(item)
  }

  return merged
}

function mergePreparations(
  current: readonly RecipePreparation[],
  incoming: readonly RecipePreparation[],
): RecipePreparation[] {
  const merged = [...current]
  const ids = new Set(merged.map((preparation) => preparation.id))
  const preparedKeys = new Set(
    merged.map((preparation) => `${preparation.recipeId}:${preparation.preparedAt}`),
  )

  for (const preparation of incoming) {
    const preparedKey = `${preparation.recipeId}:${preparation.preparedAt}`

    if (ids.has(preparation.id) || preparedKeys.has(preparedKey)) continue

    ids.add(preparation.id)
    preparedKeys.add(preparedKey)
    merged.push(preparation)
  }

  return merged
}

function mergeStorageData(current: StorageData, incoming: StorageData): StorageData {
  const profiles = mergeByUpdatedAt(collectProfiles(current), collectProfiles(incoming))
  const profileIds = new Set(profiles.map((profile) => profile.id))
  const activeProfileId =
    (current.activeProfileId && profileIds.has(current.activeProfileId)
      ? current.activeProfileId
      : null) ??
    (incoming.activeProfileId && profileIds.has(incoming.activeProfileId)
      ? incoming.activeProfileId
      : null) ??
    profiles[0]?.id ??
    null

  const { collections, idMap } = mergeCollections(current.collections, incoming.collections)
  const validCollectionIds = new Set(collections.map((collection) => collection.id))

  return {
    profile: profiles.find((profile) => profile.id === activeProfileId) ?? null,
    profiles,
    activeProfileId,
    items: mergeByUpdatedAt<InventoryItem>(current.items, incoming.items),
    categories: { ...incoming.categories, ...current.categories },
    bookmarks: mergeBookmarks(current.bookmarks, incoming.bookmarks, idMap, validCollectionIds),
    collections,
    cachedRecipes: mergeCachedRecipes(current.cachedRecipes, incoming.cachedRecipes),
    shoppingList: mergeShoppingList(current.shoppingList, incoming.shoppingList),
    preparations: mergePreparations(current.preparations, incoming.preparations),
  }
}

/**
 * Junta os dados de um ficheiro exportado aos dados atuais, sem eliminar nada.
 * Os itens repetidos são ignorados e, em caso de conflito, mantém-se a versão
 * mais recente sempre que existir data de atualização.
 */
export function mergeAppData(contents: string): AppDataExport {
  const exportData = parseAppDataExport(contents)
  const previous = readAll()
  const mergedData = mergeStorageData(previous, exportData.data)

  try {
    for (const key of STORAGE_KEYS) {
      save(key, mergedData[key])
    }
  } catch (error) {
    try {
      for (const key of STORAGE_KEYS) {
        save(key, previous[key])
      }
    } catch {
      // Não é possível recuperar o estado anterior; mantém-se o erro original.
    }

    throw new ImportError('Não foi possível guardar os dados importados.', { cause: error })
  }

  return { ...exportData, data: mergedData }
}
