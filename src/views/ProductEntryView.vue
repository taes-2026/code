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
  notice.value = 'Starting the camera...'
  scannerOpen.value = true
}

function closeScanner() {
  scannerOpen.value = false
  notice.value = ''
  cancelLookup()
}

function onCameraError(message: string) {
  scannerOpen.value = false
  notice.value = `${message} Upload a barcode image or enter the details manually.`
}

/**
 * Builds the manual-entry location for a scanned barcode. The barcode and the
 * scan source are always kept so the item is saved with its code, even when
 * the public catalogue does not know the product.
 */
function manualEntryRoute(code: string, query: Record<string, string> = {}) {
  return {
    name: 'manual-entry' as const,
    query: { barcode: code, source: 'scan', ...query },
  }
}

async function onBarcodeDetected(rawCode: string) {
  scannerOpen.value = false

  const code = rawCode.replace(/\D/g, '')

  if (!code) {
    notice.value = 'Could not read the barcode.'

    return
  }

  lastBarcode.value = code
  notice.value = `Barcode ${code} detected. Looking up the product...`

  cancelLookup()

  const controller = new AbortController()
  lookupController = controller
  const timeout = setTimeout(() => controller.abort(), 12_000)

  try {
    const product = await lookupProduct(code, controller.signal)

    // A newer lookup (or the user closing the screen) superseded this one.
    if (lookupController !== controller) return

    if (!product) {
      notice.value = 'Product not found in the catalogue. Enter the details manually.'

      // The barcode is valid but the public catalogue has no product for it.
      // Opening the manual form right away keeps the code on the item and
      // saves the user from repeating the previous steps.
      await router.push(manualEntryRoute(code, { reason: 'unlisted' }))

      return
    }

    await router.push(
      manualEntryRoute(code, {
        name: product.name,
        category: product.category,
        quantity: String(product.quantity),
        unit: product.unit,
      }),
    )
  } catch {
    if (lookupController !== controller) return

    notice.value = controller.signal.aborted
      ? 'The search took too long. Try again or enter the details manually.'
      : 'Could not query the product database. Upload an image or enter the details manually.'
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
    notice.value = 'Select an image file.'

    return
  }

  cancelLookup()
  scannerOpen.value = false
  decodingImage.value = true
  notice.value = 'Analysing image...'

  try {
    const code = await decodeBarcodeFromImage(file)

    if (!code) {
      notice.value =
        'Could not read a barcode in this image. Try another photo or enter the details manually.'

      return
    }

    await onBarcodeDetected(code)
  } catch {
    notice.value = 'Could not analyse the image. Enter the details manually.'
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
      <h1>Add product</h1>
      <RouterLink :to="{ name: 'dashboard' }" class="back">Back</RouterLink>
    </header>

    <p class="intro">How do you want to add the product?</p>

    <div class="actions">
      <button type="button" :disabled="decodingImage" @click="startScan">
        Scan barcode
      </button>

      <label class="file-button" :class="{ disabled: decodingImage }">
        {{ decodingImage ? 'Analysing image...' : 'Upload barcode image' }}
        <input type="file" accept="image/*" :disabled="decodingImage" @change="onImageSelected" />
      </label>

      <button type="button" class="secondary" @click="goToManualEntry">
        Enter manually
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
