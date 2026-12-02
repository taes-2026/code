import Quagga from '@ericblade/quagga2'
import { isValidGtin } from '@/domain/barcode'

export const BARCODE_READERS = ['ean_reader', 'ean_8_reader', 'upc_reader', 'upc_e_reader']

const DECODE_TIMEOUT_MS = 15_000

/**
 * Extracts a barcode from a still image uploaded by the user. This is the
 * fallback when the camera is blocked, unsupported or cannot focus.
 */
export async function decodeBarcodeFromImage(file: Blob): Promise<string | null> {
  const src = await readAsDataUrl(file)

  const result = await withTimeout(
    Quagga.decodeSingle({
      src,
      numOfWorkers: 0,
      locate: true,
      inputStream: { size: 1280 },
      // Quagga's runtime accepts reader names, but its bundled typings only
      // list reader classes.
      decoder: { readers: BARCODE_READERS as never },
    }),
    DECODE_TIMEOUT_MS,
    'Não foi possível analisar a imagem a tempo.',
  )

  const code = result?.codeResult?.code

  return code && isValidGtin(code) ? code : null
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Não foi possível ler o ficheiro de imagem.'))
    }
    reader.onerror = () =>
      reject(reader.error ?? new Error('Não foi possível ler o ficheiro de imagem.'))
    reader.readAsDataURL(file)
  })
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), milliseconds)

    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}
