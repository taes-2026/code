<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

defineProps<{ fileName: string }>()
const emit = defineEmits<{ cancel: []; select: [mode: 'merge' | 'overwrite'] }>()

let previousOverflow = ''

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('cancel')
}

onMounted(() => {
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.body.style.overflow = previousOverflow
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="overlay" @click.self="emit('cancel')">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="import-mode-title">
      <header class="header">
        <div>
          <h2 id="import-mode-title">Como queres importar?</h2>
          <p class="subtitle">{{ fileName }}</p>
        </div>
        <button class="close-btn" type="button" aria-label="Fechar" @click="emit('cancel')">
          ×
        </button>
      </header>

      <div class="body">
        <button type="button" class="option" @click="emit('select', 'merge')">
          <span class="option-title">Juntar aos dados atuais (merge)</span>
          <span class="option-description">
            Mantém os dados existentes e adiciona os do ficheiro. Itens repetidos são ignorados e,
            em caso de conflito, fica a versão mais recente.
          </span>
        </button>

        <button type="button" class="option option-danger" @click="emit('select', 'overwrite')">
          <span class="option-title">Substituir todos os dados (overwrite)</span>
          <span class="option-description">
            Apaga os dados atuais e usa apenas os do ficheiro. Esta ação não pode ser desfeita.
          </span>
        </button>
      </div>

      <footer class="footer">
        <button type="button" class="btn-secondary" @click="emit('cancel')">Cancelar</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 1100;
}

.modal {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 460px;
  max-height: 90vh;
  background: var(--color-background, #fff);
  color: var(--color-text, #222);
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
}

.header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border, #ddd);
}

.header h2 {
  margin: 0;
  font-size: 1.2rem;
}

.subtitle {
  margin: 2px 0 0;
  font-size: 0.85rem;
  color: #666;
  word-break: break-word;
}

.close-btn {
  width: 40px;
  height: 40px;
  min-height: 0;
  padding: 0;
  flex: none;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}

.close-btn:hover {
  background: rgba(0, 0, 0, 0.08);
}

.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
  overflow-y: auto;
}

.option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  width: 100%;
  min-height: 0;
  padding: 14px 16px;
  border: 1px solid #86efac;
  border-radius: 10px;
  background: #f0fdf4;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.option:hover {
  background: #dcfce7;
}

.option-danger {
  border-color: #fca5a5;
  background: #fef2f2;
}

.option-danger:hover {
  background: #fee2e2;
}

.option-title {
  font-size: 1rem;
  font-weight: 600;
}

.option-description {
  font-size: 0.85rem;
  color: #475569;
}

.footer {
  display: flex;
  justify-content: flex-end;
  padding: 12px 20px;
  border-top: 1px solid var(--color-border, #ddd);
}

.btn-secondary {
  width: auto;
  min-height: 0;
  padding: 8px 16px;
  border-radius: 8px;
  background: #e9ecef;
  color: #333;
}
</style>
