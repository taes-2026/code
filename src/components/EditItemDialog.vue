<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { UNITS } from '@/domain/items'
import { getCategories } from '@/services/categories'
import type { InventoryItem, ItemForm } from '@/types/item'

const props = withDefaults(defineProps<{ item: InventoryItem; error?: string }>(), {
  error: '',
})

const emit = defineEmits<{ confirm: [form: ItemForm]; cancel: [] }>()

const categories = getCategories()
const form = reactive<ItemForm>({
  name: props.item.name,
  category: props.item.category,
  quantity: props.item.quantity,
  unit: props.item.unit,
  expirationDate: props.item.expirationDate,
  ...(props.item.barcode ? { barcode: props.item.barcode } : {}),
})
const validationError = ref('')

let previousOverflow = ''

function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('pt-PT')
}

function submit() {
  validationError.value = ''

  if (!form.name.trim()) {
    validationError.value = 'Indica o nome do produto.'

    return
  }

  if (!Number.isFinite(form.quantity) || form.quantity <= 0) {
    validationError.value = 'A quantidade deve ser maior do que zero.'

    return
  }

  emit('confirm', { ...form, name: form.name.trim() })
}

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
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="edit-item-title">
      <header class="header">
        <div>
          <h2 id="edit-item-title">Editar item</h2>
          <p class="subtitle">{{ item.name }}</p>
        </div>
        <button type="button" class="close-btn" aria-label="Fechar" @click="emit('cancel')">
          ×
        </button>
      </header>

      <form @submit.prevent="submit">
        <div class="body">
          <p class="intro">
            Corrige o nome, a categoria ou o tamanho do produto. A validade não é alterada.
          </p>

          <label>
            Nome do produto
            <input
              v-model.trim="form.name"
              type="text"
              autocomplete="off"
              maxlength="80"
              required
            />
          </label>

          <label>
            Categoria
            <select v-model="form.category" required>
              <option v-for="(label, id) in categories" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>

          <label>
            Quantidade
            <input v-model.number="form.quantity" type="number" min="0.01" step="0.01" required />
          </label>

          <label>
            Unidade
            <select v-model="form.unit" required>
              <option v-for="(label, id) in UNITS" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>

          <p v-if="item.barcode" class="meta">Código de barras: {{ item.barcode }}</p>
          <p class="meta">Validade: {{ formatDate(item.expirationDate) }}</p>

          <p v-if="validationError || error" class="error" role="alert">
            {{ validationError || error }}
          </p>
        </div>

        <footer class="footer">
          <button type="button" class="btn-secondary" @click="emit('cancel')">Cancelar</button>
          <button type="submit" class="btn-primary">Guardar alterações</button>
        </footer>
      </form>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.55);
}

.dialog {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 480px;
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
  color: #6b7280;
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

form {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
  overflow-y: auto;
}

.intro {
  color: #4b5563;
  font-size: 0.9rem;
  line-height: 1.5;
}

label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.875rem;
}

.meta {
  color: #6b7280;
  font-size: 0.85rem;
}

.error {
  color: var(--color-error);
  font-size: 0.875rem;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--color-border, #ddd);
}

.footer button {
  width: auto;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 8px;
}

.btn-secondary {
  background: #e9ecef;
  color: #333;
}

.btn-primary {
  background: #198754;
  color: #fff;
}
</style>
