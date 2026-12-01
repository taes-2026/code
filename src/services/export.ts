import { readAll, type StorageData } from '@/lib/storage'

/**
 * Versão do formato exportado.
 *
 * Sobe sempre que mudares a estrutura de `StorageData`, os campos obrigatórios
 * ou os valores aceites (por exemplo, as dietas em `DIETS`). Importações de
 * versões diferentes são rejeitadas para nunca corromper os dados atuais.
 */
export const EXPORT_VERSION = 1
export const APP_IDENTIFIER = 'smartpantry'

export type AppDataExport = {
  app: typeof APP_IDENTIFIER
  version: number
  exportedAt: string
  data: StorageData
}

export function buildAppDataExport(now: Date = new Date()): AppDataExport {
  return {
    app: APP_IDENTIFIER,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    data: readAll(),
  }
}

export function serializeAppDataExport(exportData: AppDataExport): string {
  return JSON.stringify(exportData, null, 2)
}

export function buildFileName(now: Date = new Date()): string {
  return `smartpantry-${now.toISOString().slice(0, 10)}.json`
}

export function exportAppData(now: Date = new Date()): string {
  const contents = serializeAppDataExport(buildAppDataExport(now))
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
  const filename = buildFileName(now)
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)

  return filename
}
