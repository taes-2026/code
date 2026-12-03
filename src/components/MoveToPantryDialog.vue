<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import DateInput from '@/components/DateInput.vue'
import { getExpirationDateRange, parseDateOnly } from '@/domain/expiration'
import { UNITS } from '@/domain/items'
import { buildPantryFormFromShoppingItem } from '@/domain/shoppingList'
import { getCategories } from '@/services/categories'
import type { ItemForm } from '@/types/item'
import type { ShoppingListItem } from '@/types/shoppingList'

const props = withDefaults(defineProps<{ item: ShoppingListItem; error?: string }>(), {
  error: '',
})

const emit = defineEmits<{ confirm: [form: ItemForm]; cancel: [] }>()

const form = reactive<ItemForm>(buildPantryFormFromShoppingItem(props.item))
const categories = getCategories()
const dateRange = getExpirationDateRange(new Date())
const validationError = ref('')

let previousOverflow = ''

function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB')
}

function submit() {
  validationError.value = ''

  if (!form.name.trim()) {
    validationError.value = 'Enter the product name.'

    return
  }

  if (!Number.isFinite(form.quantity) || form.quantity <= 0) {
    validationError.value = 'The quantity must be greater than zero.'

    return
  }

  if (!parseDateOnly(form.expirationDate)) {
    validationError.value = 'Enter a valid expiry date.'

    return
  }

  if (form.expirationDate < dateRange.min || form.expirationDate > dateRange.max) {
    validationError.value = `The expiry date must be between ${formatDate(dateRange.min)} and ${formatDate(dateRange.max)}.`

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
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="move-to-pantry-title">
      <header class="header">
        <div>
          <h2 id="move-to-pantry-title">Move to pantry</h2>
          <p class="subtitle">{{ item.name }}</p>
        </div>
        <button type="button" class="close-btn" aria-label="Close" @click="emit('cancel')">
          ×
        </button>
      </header>

      <form @submit.prevent="submit">
        <div class="body">
          <p class="intro">Check the item details before adding it to the pantry.</p>

          <label>
            Product name
            <input v-model.trim="form.name" type="text" autocomplete="off" maxlength="80" required />
          </label>

          <label>
            Category
            <select v-model="form.category" required>
              <option v-for="(label, id) in categories" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>

          <label>
            Quantity
            <input v-model.number="form.quantity" type="number" min="0.01" step="0.01" required />
          </label>

          <label>
            Unit
            <select v-model="form.unit" required>
              <option v-for="(label, id) in UNITS" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>

          <label>
            Expiry date
            <DateInput
              v-model="form.expirationDate"
              :min="dateRange.min"
              :max="dateRange.max"
              required
            />
          </label>

          <p v-if="validationError || error" class="error" role="alert">
            {{ validationError || error }}
          </p>
        </div>

        <footer class="footer">
          <button type="button" class="btn-secondary" @click="emit('cancel')">Cancel</button>
          <button type="submit" class="btn-primary">Add to pantry</button>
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
