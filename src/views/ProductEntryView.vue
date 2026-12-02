<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import BarcodeScanner from '@/components/BarcodeScanner.vue'
import { decodeBarcodeFromImage } from '@/services/barcode'
import { lookupProduct } from '@/services/products'

const router = useRouter()

const scannerOpen = ref(false)
const notice = ref('')
const decodingImage = ref(false)
const lastBarcode = ref('')

let lookupController: AbortController | null = null

function startScan() {
  cancelLookup()
  lastBarcode.value = ''
  notice.value = 'A iniciar a câmara...'
  scannerOpen.value = true
}

function closeScanner() {
  scannerOpen.value = false
  notice.value = ''
  cancelLookup()
}

function onCameraError(message: string) {
  scannerOpen.value = false
  notice.value = `${message} Carrega uma imagem do código de barras ou introduz os dados manualmente.`
}

async function onBarcodeDetected(rawCode: string) {
  scannerOpen.value = false

  const code = rawCode.replace(/\D/g, '')

  if (!code) {
    notice.value = 'Não foi possível ler o código de barras.'

    return
  }

  lastBarcode.value = code
  notice.value = `Código ${code} detetado. A procurar o produto...`

  cancelLookup()

  const controller = new AbortController()
  lookupController = controller
  const timeout = setTimeout(() => controller.abort(), 12_000)

  try {
    const product = await lookupProduct(code, controller.signal)

    // A newer lookup (or the user closing the screen) superseded this one.
    if (lookupController !== controller) return

    if (!product) {
      notice.value = 'Produto não encontrado no catálogo. Introduz os dados manualmente.'

      return
    }

    await router.push({
      name: 'manual-entry',
      query: {
        name: product.name,
        category: product.category,
        quantity: String(product.quantity),
        unit: product.unit,
        barcode: code,
        source: 'scan',
      },
    })
  } catch {
    if (lookupController !== controller) return

    notice.value = controller.signal.aborted
      ? 'A procura demorou demasiado tempo. Tenta novamente ou introduz os dados manualmente.'
      : 'Não foi possível consultar a base de dados de produtos. Carrega uma imagem ou introduz os dados manualmente.'
  } finally {
    clearTimeout(timeout)

    if (lookupController === controller) lookupController = null
  }
}

async function onImageSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  input.value = ''

  if (!file) return

  if (!file.type.startsWith('image/')) {
    notice.value = 'Seleciona um ficheiro de imagem.'

    return
  }

  cancelLookup()
  scannerOpen.value = false
  decodingImage.value = true
  notice.value = 'A analisar a imagem...'

  try {
    const code = await decodeBarcodeFromImage(file)

    if (!code) {
      notice.value =
        'Não foi possível ler um código de barras nesta imagem. Tenta outra fotografia ou introduz os dados manualmente.'

      return
    }

    await onBarcodeDetected(code)
  } catch {
    notice.value = 'Não foi possível analisar a imagem. Introduz os dados manualmente.'
  } finally {
    decodingImage.value = false
  }
}

function goToManualEntry() {
  cancelLookup()
  scannerOpen.value = false

  const query = lastBarcode.value ? { barcode: lastBarcode.value, source: 'scan' } : undefined

  router.push({ name: 'manual-entry', query })
}

function cancelLookup() {
  lookupController?.abort()
  lookupController = null
}

onBeforeUnmount(cancelLookup)
</script>

<template>
  <main class="entry">
    <header>
      <h1>Adicionar produto</h1>
      <RouterLink :to="{ name: 'dashboard' }" class="back">Voltar</RouterLink>
    </header>

    <p class="intro">Como queres adicionar o produto?</p>

    <div class="actions">
      <button type="button" :disabled="decodingImage" @click="startScan">
        Digitalizar código de barras
      </button>

      <label class="file-button" :class="{ disabled: decodingImage }">
        {{ decodingImage ? 'A analisar imagem...' : 'Carregar imagem do código de barras' }}
        <input type="file" accept="image/*" :disabled="decodingImage" @change="onImageSelected" />
      </label>

      <button type="button" class="secondary" @click="goToManualEntry">
        Introduzir manualmente
      </button>
    </div>

    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <BarcodeScanner
      v-if="scannerOpen"
      @detected="onBarcodeDetected"
      @camera-error="onCameraError"
      @cancel="closeScanner"
    />
  </main>
</template>

<style scoped>
.entry {
  min-height: 100dvh;
  padding: 1.5rem;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

h1 {
  font-size: 1.25rem;
}

.back {
  font-size: 0.875rem;
}

.intro {
  margin-bottom: 1rem;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.file-button {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  font-size: 1rem;
  cursor: pointer;
}

.file-button input {
  position: absolute;
  width: 1px;
  height: 1px;
  min-height: 0;
  padding: 0;
  border: 0;
  opacity: 0;
  pointer-events: none;
}

.file-button.disabled {
  opacity: 0.6;
  cursor: default;
}

.file-button:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.notice {
  margin-top: 1rem;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  font-size: 0.875rem;
}

@media (min-width: 768px) {
  .entry {
    max-width: 480px;
    margin: 0 auto;
  }
}
</style>
