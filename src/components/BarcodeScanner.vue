<script setup lang="ts">
import Quagga, { type QuaggaJSConfigObject, type QuaggaJSResultObject } from '@ericblade/quagga2'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { isValidGtin } from '@/domain/barcode'
import { BARCODE_READERS } from '@/services/barcode'

const emit = defineEmits<{
  detected: [code: string]
  'camera-error': [message: string]
  cancel: []
}>()

const viewport = ref<HTMLElement | null>(null)
const status = ref('A iniciar a câmara...')

let disposed = false
let locked = false
let pendingCode: string | null = null
let pendingCount = 0

function onProcessed(result: QuaggaJSResultObject) {
  if (locked) return

  const code = result.codeResult?.code?.trim()

  if (!code || !isValidGtin(code)) {
    pendingCode = null
    pendingCount = 0

    return
  }

  if (code === pendingCode) pendingCount += 1
  else {
    pendingCode = code
    pendingCount = 1
  }

  // Requiring the same valid GTIN in consecutive frames prevents a single
  // blurry misread from opening the wrong product.
  if (pendingCount < 2) return

  locked = true
  status.value = 'Código detetado.'
  void stopCamera()
  emit('detected', code)
}

async function startCamera() {
  if (!viewport.value) return

  if (!navigator.mediaDevices?.getUserMedia) {
    failCamera('Este dispositivo ou navegador não suporta acesso à câmara.')

    return
  }

  try {
    await Quagga.init(cameraConfig(viewport.value))

    if (disposed) {
      await stopCamera()

      return
    }

    Quagga.onProcessed(onProcessed)
    Quagga.start()
    status.value = 'Aponta a câmara para o código de barras.'
  } catch (error) {
    void stopCamera()
    failCamera(describeCameraError(error))
  }
}

async function stopCamera() {
  try {
    Quagga.offProcessed(onProcessed)
  } catch {
    // Quagga may not be initialised when the view is closed early.
  }

  try {
    await Quagga.stop()
  } catch {
    // Nothing to release if the camera never started.
  }
}

function failCamera(message: string) {
  if (disposed) return

  status.value = message
  emit('camera-error', message)
}

function describeCameraError(error: unknown): string {
  switch ((error as { name?: string } | null)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'A permissão para usar a câmara foi negada.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Não foi encontrada nenhuma câmara neste dispositivo.'
    case 'NotReadableError':
      return 'A câmara está a ser usada por outra aplicação.'
    default:
      return 'Não foi possível iniciar a câmara.'
  }
}

function cameraConfig(target: HTMLElement): QuaggaJSConfigObject {
  return {
    inputStream: {
      type: 'LiveStream',
      target,
      constraints: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        aspectRatio: { ideal: 16 / 9 },
      },
    },
    locator: { patchSize: 'medium', halfSample: true },
    // Quagga's runtime accepts reader names, but its bundled typings only list
    // reader classes.
    decoder: { readers: BARCODE_READERS as never },
    locate: true,
    numOfWorkers: Math.min(navigator.hardwareConcurrency ?? 2, 4),
  }
}

onMounted(() => {
  void startCamera()
})

onBeforeUnmount(() => {
  disposed = true
  void stopCamera()
})
</script>

<template>
  <section class="scanner" aria-label="Leitor de códigos de barras">
    <div ref="viewport" class="viewport"></div>

    <p class="status" role="status">{{ status }}</p>

    <button type="button" class="secondary cancel" @click="emit('cancel')">Cancelar leitura</button>
  </section>
</template>

<style scoped>
.scanner {
  margin-top: 1rem;
}

.viewport {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: 12px;
  background: #000;
}

.viewport :deep(video),
.viewport :deep(canvas) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.viewport::after {
  position: absolute;
  inset: 22% 10%;
  border: 2px solid rgb(255 255 255 / 80%);
  border-radius: 8px;
  content: '';
  pointer-events: none;
}

.status {
  margin-top: 0.75rem;
  font-size: 0.875rem;
}

.cancel {
  margin-top: 0.75rem;
}
</style>
