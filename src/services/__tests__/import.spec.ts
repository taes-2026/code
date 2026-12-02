import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS, clear, readAll, save, type StorageData } from '@/lib/storage'
import { EXPORT_VERSION, serializeAppDataExport } from '@/services/export'
import { ImportError, importAppData, mergeAppData, parseAppDataExport } from '@/services/import'
import type { RecipeBookmark, RecipeCollection } from '@/types/bookmark'
import type { InventoryItem } from '@/types/item'
import type { Profile } from '@/types/profile'
import type { RecipePreparation } from '@/types/preparation'
import type { ShoppingListItem } from '@/types/shoppingList'
import type { RecipeDetails } from '@/services/recipes'

vi.mock('@/lib/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/storage')>()

  return {
    ...actual,
    clear: vi.fn(),
    readAll: vi.fn(),
    save: vi.fn(),
  }
})

const NOW = new Date('2026-11-26T10:15:00.000Z')

function makeData(overrides: Partial<StorageData> = {}): StorageData {
  return {
    profile: null,
    profiles: [],
    activeProfileId: null,
    items: [],
    categories: {},
    bookmarks: [],
    collections: [],
    cachedRecipes: {},
    shoppingList: [],
    preparations: [],
    ...overrides,
  }
}

function validJson(data: StorageData = makeData()): string {
  return serializeAppDataExport({
    app: 'smartpantry',
    version: EXPORT_VERSION,
    exportedAt: NOW.toISOString(),
    data,
  })
}

function makeProfile(id: string, name: string, updatedAt: string): Profile {
  return {
    id,
    name,
    diet: 'omnivore',
    intolerances: [],
    restrictions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt,
  }
}

function makeItem(id: string, quantity: number, updatedAt: string): InventoryItem {
  return {
    id,
    name: 'Leite',
    category: 'dairy',
    quantity,
    unit: 'unit',
    expirationDate: '2026-12-31',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt,
  }
}

function makeCollection(id: string, name: string): RecipeCollection {
  return { id, name, createdAt: '2026-01-01T00:00:00.000Z' }
}

function makeBookmark(id: number, title: string, collectionIds: string[] = []): RecipeBookmark {
  return { id, title, image: '', collectionIds, createdAt: '2026-01-01T00:00:00.000Z' }
}

function makeShoppingItem(id: string, name: string, checked = false): ShoppingListItem {
  return { id, name, checked, createdAt: '2026-01-01T00:00:00.000Z' }
}

function makePreparation(id: string, recipeId: number, preparedAt: string): RecipePreparation {
  return { id, recipeId, title: 'Sopa', image: '', preparedAt }
}

function makeRecipe(id: number, title: string): RecipeDetails {
  return {
    id,
    title,
    image: '',
    servings: 2,
    readyInMinutes: 10,
    preparationMinutes: null,
    cookingMinutes: null,
    healthScore: 0,
    pricePerServing: 0,
    sourceName: null,
    sourceUrl: null,
    creditsText: null,
    summary: '',
    instructions: null,
    cuisines: [],
    dishTypes: [],
    diets: [],
    vegetarian: false,
    vegan: false,
    glutenFree: false,
    dairyFree: false,
    veryHealthy: false,
    cheap: false,
    veryPopular: false,
    extendedIngredients: [],
    analyzedInstructions: [],
  }
}

function savedData(): StorageData {
  const data: Record<string, unknown> = {}

  for (const [key, value] of vi.mocked(save).mock.calls) {
    data[key] = value
  }

  return data as StorageData
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(readAll).mockReturnValue(makeData())
  vi.mocked(save).mockReset()
})

describe('parseAppDataExport', () => {
  it('aceita um ficheiro gerado pela exportação', () => {
    const data = makeData({ items: [] })

    expect(parseAppDataExport(validJson(data))).toEqual({
      app: 'smartpantry',
      version: EXPORT_VERSION,
      exportedAt: NOW.toISOString(),
      data,
    })
  })

  it('rejeita JSON inválido', () => {
    expect(() => parseAppDataExport('{ nope')).toThrow(ImportError)
    expect(() => parseAppDataExport('{ nope')).toThrow('O ficheiro não contém JSON válido.')
  })

  it('rejeita ficheiros de outras aplicações', () => {
    const contents = JSON.stringify({ ...JSON.parse(validJson()), app: 'outra-app' })

    expect(() => parseAppDataExport(contents)).toThrow(
      'O ficheiro não é uma exportação do SmartPantry.',
    )
  })

  it('rejeita versões não suportadas', () => {
    const contents = JSON.stringify({ ...JSON.parse(validJson()), version: 99 })

    expect(() => parseAppDataExport(contents)).toThrow('Versão de exportação não suportada: 99.')
  })

  it('rejeita dados incompletos ou inválidos', () => {
    const incomplete = JSON.parse(validJson()) as Record<string, unknown>
    delete (incomplete.data as Record<string, unknown>).items

    const invalid = JSON.parse(validJson()) as Record<string, unknown>
    const invalidData = invalid.data as Record<string, unknown>
    invalidData.items = [{}]

    const notAnObject = JSON.parse(validJson()) as Record<string, unknown>
    notAnObject.data = []

    expect(() => parseAppDataExport(JSON.stringify(incomplete))).toThrow(
      'Os dados do ficheiro são inválidos: "data.items" está em falta.',
    )
    expect(() => parseAppDataExport(JSON.stringify(invalid))).toThrow(
      'Os dados do ficheiro são inválidos: "data.items[0].id" deve ser uma string.',
    )
    expect(() => parseAppDataExport(JSON.stringify(notAnObject))).toThrow(
      'Os dados do ficheiro são inválidos: "data" deve ser um objeto.',
    )
  })

  it('rejeita JSON válido cujo conteúdo não corresponde ao formato da aplicação', () => {
    const invalidCategories = JSON.parse(validJson()) as Record<string, unknown>
    ;(invalidCategories.data as Record<string, unknown>).categories = { fruits: 123 }

    const invalidProfile = JSON.parse(validJson()) as Record<string, unknown>
    ;(invalidProfile.data as Record<string, unknown>).profiles = [
      {
        name: 'Ana',
        diet: 'omnivore',
        intolerances: [],
        restrictions: [],
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
    ]

    const invalidDiet = JSON.parse(validJson()) as Record<string, unknown>
    ;(invalidDiet.data as Record<string, unknown>).profiles = [
      makeProfile('p1', 'Ana', NOW.toISOString()),
    ]
    ;(
      (invalidDiet.data as Record<string, unknown>).profiles as Record<string, unknown>[]
    )[0]!.diet = 'carnivore'

    expect(() => parseAppDataExport(JSON.stringify(invalidCategories))).toThrow(
      'Os dados do ficheiro são inválidos: "data.categories.fruits" deve ser uma string.',
    )
    expect(() => parseAppDataExport(JSON.stringify(invalidProfile))).toThrow(
      'Os dados do ficheiro são inválidos: "data.profiles[0].id" deve ser uma string.',
    )
    expect(() => parseAppDataExport(JSON.stringify(invalidDiet))).toThrow(
      'Os dados do ficheiro são inválidos: "data.profiles[0].diet" deve ser uma das dietas: omnivore, vegetarian, vegan, pescetarian.',
    )
  })

  it('rejeita datas inválidas', () => {
    const invalidItemDate = JSON.parse(
      validJson(makeData({ items: [makeItem('i1', 1, NOW.toISOString())] })),
    ) as Record<string, unknown>
    const items = (invalidItemDate.data as Record<string, unknown>).items as Record<
      string,
      unknown
    >[]
    items[0]!.expirationDate = 'não é uma data'

    const invalidExportDate = { ...JSON.parse(validJson()), exportedAt: 'não é uma data' }

    expect(() => parseAppDataExport(JSON.stringify(invalidItemDate))).toThrow(
      'Os dados do ficheiro são inválidos: "data.items[0].expirationDate" deve ser uma data válida.',
    )
    expect(() => parseAppDataExport(JSON.stringify(invalidExportDate))).toThrow(
      'O ficheiro não contém uma data de exportação válida.',
    )
  })
})

describe('importAppData', () => {
  it('substitui todas as chaves pelos dados importados', () => {
    const imported = makeData({ activeProfileId: 'perfil-importado', items: [] })
    const previous = makeData({ activeProfileId: 'perfil-antigo' })
    vi.mocked(readAll).mockReturnValue(previous)

    const result = importAppData(validJson(imported))

    expect(result.data).toEqual(imported)
    expect(clear).toHaveBeenCalledOnce()
    expect(vi.mocked(save).mock.calls).toEqual(STORAGE_KEYS.map((key) => [key, imported[key]]))
  })

  it('repõe os dados anteriores se falhar ao guardar', () => {
    const previous = makeData({ activeProfileId: 'perfil-antigo' })
    vi.mocked(readAll).mockReturnValue(previous)

    let attempts = 0
    vi.mocked(save).mockImplementation(() => {
      attempts += 1
      if (attempts === 3) throw new Error('sem espaço')
    })

    expect(() => importAppData(validJson(makeData()))).toThrow(ImportError)
    expect(clear).toHaveBeenCalledTimes(2)
    expect(vi.mocked(save).mock.calls.slice(-STORAGE_KEYS.length)).toEqual(
      STORAGE_KEYS.map((key) => [key, previous[key]]),
    )
  })

  it('não altera o armazenamento quando o ficheiro é inválido', () => {
    expect(() => importAppData('{ nope')).toThrow(ImportError)
    expect(clear).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })
})

describe('mergeAppData', () => {
  it('junta os dados importados aos existentes e mantém a versão mais recente', () => {
    const current = makeData({
      profiles: [makeProfile('p1', 'Ana', '2026-01-01T00:00:00.000Z')],
      activeProfileId: 'p1',
      profile: makeProfile('p1', 'Ana', '2026-01-01T00:00:00.000Z'),
      items: [makeItem('i1', 1, '2026-01-01T00:00:00.000Z')],
      categories: { fruits: 'Fruta', custom: 'Personalizada' },
      cachedRecipes: { '1': makeRecipe(1, 'Receita atual') },
    })
    const incoming = makeData({
      profiles: [
        makeProfile('p1', 'Ana Nova', '2026-02-01T00:00:00.000Z'),
        makeProfile('p2', 'Rui', '2026-02-01T00:00:00.000Z'),
      ],
      activeProfileId: 'p2',
      profile: makeProfile('p2', 'Rui', '2026-02-01T00:00:00.000Z'),
      items: [
        makeItem('i1', 5, '2026-02-01T00:00:00.000Z'),
        makeItem('i2', 2, '2026-02-01T00:00:00.000Z'),
      ],
      categories: { fruits: 'Frutas', other: 'Outros' },
      cachedRecipes: {
        '1': makeRecipe(1, 'Receita importada'),
        '2': makeRecipe(2, 'Receita nova'),
      },
    })
    vi.mocked(readAll).mockReturnValue(current)

    const result = mergeAppData(validJson(incoming))
    const saved = savedData()

    expect(saved.profiles).toHaveLength(2)
    expect(saved.profiles.find((profile) => profile.id === 'p1')?.name).toBe('Ana Nova')
    expect(saved.activeProfileId).toBe('p1')
    expect(saved.profile?.name).toBe('Ana Nova')
    expect(saved.items.find((item) => item.id === 'i1')?.quantity).toBe(5)
    expect(saved.items.find((item) => item.id === 'i2')?.quantity).toBe(2)
    expect(saved.categories).toEqual({
      fruits: 'Fruta',
      custom: 'Personalizada',
      other: 'Outros',
    })
    expect(saved.cachedRecipes['1']?.title).toBe('Receita atual')
    expect(saved.cachedRecipes['2']?.title).toBe('Receita nova')
    expect(result.data).toEqual(saved)
    expect(clear).not.toHaveBeenCalled()
  })

  it('usa o perfil ativo importado quando ainda não existe um perfil ativo válido', () => {
    vi.mocked(readAll).mockReturnValue(makeData())
    const incoming = makeData({
      profiles: [makeProfile('p1', 'Ana', '2026-02-01T00:00:00.000Z')],
      activeProfileId: 'p1',
      profile: makeProfile('p1', 'Ana', '2026-02-01T00:00:00.000Z'),
    })

    mergeAppData(validJson(incoming))

    expect(savedData().activeProfileId).toBe('p1')
    expect(savedData().profile?.name).toBe('Ana')
  })

  it('combina coleções, guardados, lista de compras e preparações sem duplicar', () => {
    const current = makeData({
      collections: [makeCollection('c1', 'Favoritos')],
      bookmarks: [makeBookmark(1, 'Sopa', ['c1'])],
      shoppingList: [makeShoppingItem('s1', 'Leite')],
      preparations: [makePreparation('prep1', 42, '2026-01-01T10:00:00.000Z')],
    })
    const incoming = makeData({
      collections: [makeCollection('c2', 'favoritos'), makeCollection('c3', 'Semana')],
      bookmarks: [makeBookmark(1, 'Sopa', ['c2']), makeBookmark(2, 'Bolo', ['c3'])],
      shoppingList: [makeShoppingItem('s2', 'leite'), makeShoppingItem('s3', 'Pão')],
      preparations: [
        makePreparation('prep2', 42, '2026-01-01T10:00:00.000Z'),
        makePreparation('prep3', 7, '2026-02-01T10:00:00.000Z'),
      ],
    })
    vi.mocked(readAll).mockReturnValue(current)

    mergeAppData(validJson(incoming))
    const saved = savedData()

    expect(saved.collections.map((collection) => collection.id)).toEqual(['c1', 'c3'])
    expect(saved.bookmarks.find((bookmark) => bookmark.id === 1)?.collectionIds).toEqual(['c1'])
    expect(saved.bookmarks.find((bookmark) => bookmark.id === 2)?.collectionIds).toEqual(['c3'])
    expect(saved.shoppingList.map((item) => item.name)).toEqual(['Leite', 'Pão'])
    expect(saved.preparations.map((preparation) => preparation.id)).toEqual(['prep1', 'prep3'])
  })

  it('repõe os dados anteriores se falhar ao guardar', () => {
    const previous = makeData({ activeProfileId: 'perfil-antigo' })
    vi.mocked(readAll).mockReturnValue(previous)

    let attempts = 0
    vi.mocked(save).mockImplementation(() => {
      attempts += 1
      if (attempts === 3) throw new Error('sem espaço')
    })

    expect(() => mergeAppData(validJson(makeData()))).toThrow(ImportError)
    expect(vi.mocked(save).mock.calls.slice(-STORAGE_KEYS.length)).toEqual(
      STORAGE_KEYS.map((key) => [key, previous[key]]),
    )
    expect(clear).not.toHaveBeenCalled()
  })

  it('não altera o armazenamento quando o ficheiro é inválido', () => {
    expect(() => mergeAppData('{ nope')).toThrow(ImportError)
    expect(clear).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })
})
