import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  RECIPE_SEARCH_TTL_MS,
  buildRecipeSearchKey,
  getFreshRecipeSearch,
  saveRecipeSearch,
} from '@/services/recipeSearchCache'
import { searchRecipes, type RecipeSummary } from '@/services/recipes'

vi.mock('@/services/profiles', () => ({ getActiveProfile: vi.fn(() => null) }))
vi.mock('@/services/items', () => ({ findAll: vi.fn(() => []) }))

class MemoryStorage implements Storage {
  private data = new Map<string, string>()

  get length() {
    return this.data.size
  }

  clear() {
    this.data.clear()
  }

  getItem(key: string) {
    return this.data.get(key) ?? null
  }

  key(index: number) {
    return [...this.data.keys()][index] ?? null
  }

  removeItem(key: string) {
    this.data.delete(key)
  }

  setItem(key: string, value: string) {
    this.data.set(key, value)
  }
}

const NOW = new Date('2026-12-03T10:00:00.000Z')

function recipe(id: number, title: string): RecipeSummary {
  return { id, title, image: `${id}.jpg`, imageType: 'jpg' }
}

function okResponse(results: RecipeSummary[]) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ results, offset: 0, number: results.length, totalResults: results.length }),
  }
}

let storage: MemoryStorage
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  storage = new MemoryStorage()
  fetchMock = vi.fn(async () => okResponse([recipe(1, 'Pasta')]))

  vi.stubGlobal('window', { localStorage: storage })
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_SPOONACULAR_API_KEY', 'test-key')
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('recipeSearchCache', () => {
  it('gera a mesma chave independentemente da ordem dos parâmetros', () => {
    const a = new URLSearchParams({ number: '20', query: 'pasta' })
    const b = new URLSearchParams({ query: 'pasta', number: '20' })

    expect(buildRecipeSearchKey(a)).toBe(buildRecipeSearchKey(b))
  })

  it('devolve a pesquisa guardada durante as primeiras 24 horas', () => {
    saveRecipeSearch('key', [recipe(1, 'Pasta')], NOW)

    const almostExpired = new Date(NOW.getTime() + RECIPE_SEARCH_TTL_MS - 1)

    expect(getFreshRecipeSearch('key', almostExpired)).toEqual([recipe(1, 'Pasta')])
  })

  it('ignora a pesquisa guardada a partir das 24 horas', () => {
    saveRecipeSearch('key', [recipe(1, 'Pasta')], NOW)

    const expired = new Date(NOW.getTime() + RECIPE_SEARCH_TTL_MS)

    expect(getFreshRecipeSearch('key', expired)).toBeNull()
  })

  it('trata uma data de pesquisa no futuro como expirada', () => {
    saveRecipeSearch('key', [recipe(1, 'Pasta')], NOW)

    expect(getFreshRecipeSearch('key', new Date(NOW.getTime() - 1000))).toBeNull()
  })

  it('remove as pesquisas expiradas ao guardar uma nova', () => {
    saveRecipeSearch('old', [recipe(1, 'Pasta')], NOW)

    const later = new Date(NOW.getTime() + RECIPE_SEARCH_TTL_MS + 1)
    saveRecipeSearch('new', [recipe(2, 'Soup')], later)

    const stored = JSON.parse(storage.getItem('smartpantry:recipeSearchCache')!)

    expect(Object.keys(stored)).toEqual(['new'])
  })

  it('ignora conteúdo inválido no armazenamento', () => {
    storage.setItem('smartpantry:recipeSearchCache', '{not json')

    expect(getFreshRecipeSearch('key', NOW)).toBeNull()
  })
})

describe('searchRecipes com cache de 24 horas', () => {
  it('faz o pedido à API na primeira pesquisa', async () => {
    const results = await searchRecipes('pasta')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results.map((r) => r.title)).toEqual(['Pasta'])
  })

  it('não volta a pedir a mesma pesquisa antes de passarem 24 horas', async () => {
    await searchRecipes('pasta')

    vi.setSystemTime(new Date(NOW.getTime() + RECIPE_SEARCH_TTL_MS - 1))
    const results = await searchRecipes('pasta')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results.map((r) => r.title)).toEqual(['Pasta'])
  })

  it('volta a pedir a mesma pesquisa depois de passarem 24 horas', async () => {
    await searchRecipes('pasta')

    vi.setSystemTime(new Date(NOW.getTime() + RECIPE_SEARCH_TTL_MS))
    await searchRecipes('pasta')

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('faz um novo pedido para uma pesquisa diferente', async () => {
    await searchRecipes('pasta')
    await searchRecipes('soup')

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('não guarda em cache uma pesquisa sem resultados', async () => {
    fetchMock.mockResolvedValueOnce(okResponse([]))

    expect(await searchRecipes('pasta')).toEqual([])

    const results = await searchRecipes('pasta')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(results.map((r) => r.title)).toEqual(['Pasta'])
  })

  it('ignora uma pesquisa vazia que já estava guardada', async () => {
    const key = buildRecipeSearchKey(
      new URLSearchParams({
        number: '20',
        query: 'pasta',
        addRecipeInformation: 'true',
        fillIngredients: 'true',
      }),
    )
    storage.setItem(
      'smartpantry:recipeSearchCache',
      JSON.stringify({ [key]: { fetchedAt: NOW.toISOString(), results: [] } }),
    )

    const results = await searchRecipes('pasta')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results.map((r) => r.title)).toEqual(['Pasta'])
  })

  it('não guarda em cache um pedido que falhou', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })

    await expect(searchRecipes('pasta')).rejects.toThrow('Could not fetch recipes (500)')

    await searchRecipes('pasta')

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
