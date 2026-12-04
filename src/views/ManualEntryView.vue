<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DateInput from '@/components/DateInput.vue'
import { normalizeBarcode } from '@/domain/barcode'
import { getExpirationDateRange, parseDateOnly } from '@/domain/expiration'
import { UNITS, type ItemCategory, type ItemUnit } from '@/domain/items'
import { getCategories } from '@/services/categories'
import { create } from '@/services/items'

interface ItemEntryForm {
  name: string
  category: ItemCategory
  quantity: number
  unit: ItemUnit
  expirationDate: string
}

const route = useRoute()
const router = useRouter()
const categoriesList = getCategories()

// A scan sends the product name, category and standard size as query
// parameters; the user can still adjust every field before saving.
const scanned = route.query.source === 'scan'
const unlisted = scanned && route.query.reason === 'unlisted'
const scannedName = (queryValue(route.query.name) ?? '').trim().slice(0, 80)
const barcode = readBarcode(queryValue(route.query.barcode))
const unlistedNotice = barcode
  ? `Barcode ${barcode} is not listed in the catalogue. Enter the product details to add it manually.`
  : 'The product is not listed in the catalogue. Enter the product details to add it manually.'

const form = reactive<ItemEntryForm>({
  name: scannedName,
  category: readCategory(queryValue(route.query.category)),
  quantity: readQuantity(queryValue(route.query.quantity)),
  unit: readUnit(queryValue(route.query.unit)),
  expirationDate: '',
})
const dateRange = getExpirationDateRange(new Date())
const error = ref('')
const loading = ref(false)
const notice = scanned
  ? scannedName
    ? 'Product found in the catalogue. Check the details before saving.'
    : unlisted
      ? unlistedNotice
      : 'Could not get the product details. Fill in the fields and keep the barcode.'
  : ''

function queryValue(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.find((entry): entry is string => typeof entry === 'string')

  return undefined
}

function readCategory(value: string | undefined): ItemCategory {
  return value && Object.prototype.hasOwnProperty.call(categoriesList, value) ? value : 'other'
}

function readUnit(value: string | undefined): ItemUnit {
  return value && Object.prototype.hasOwnProperty.call(UNITS, value) ? (value as ItemUnit) : 'unit'
}

function readQuantity(value: string | undefined): number {
  const quantity = Number(value)

  return Number.isFinite(quantity) && quantity > 0 ? quantity : 1
}

function readBarcode(value: string | undefined): string | undefined {
  return value ? (normalizeBarcode(value) ?? undefined) : undefined
}

function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB')
}

async function save() {
  error.value = ''

  if (!form.name.trim()) {
    error.value = 'Enter the product name.'

    return
  }

  if (!Number.isFinite(form.quantity) || form.quantity <= 0) {
    error.value = 'The quantity must be greater than zero.'

    return
  }

  if (!parseDateOnly(form.expirationDate)) {
    error.value = 'Enter a valid expiry date.'

    return
  }

  if (form.expirationDate < dateRange.min || form.expirationDate > dateRange.max) {
    error.value = `The expiry date must be between ${formatDate(dateRange.min)} and ${formatDate(dateRange.max)}.`

    return
  }

  loading.value = true

  try {
    create({
      name: form.name.trim(),
      category: form.category,
      quantity: form.quantity,
      unit: form.unit,
      expirationDate: form.expirationDate,
      ...(barcode ? { barcode } : {}),
    })
    await router.push({ name: 'dashboard' })
  } catch {
    error.value = 'Could not save the product.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="entry">
    <header>
      <h1>Enter product</h1>
      <RouterLink :to="{ name: 'product-entry' }" class="back">Back</RouterLink>
    </header>

    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <form @submit.prevent="save">
      <label>
        Product name
        <input v-model.trim="form.name" type="text" autocomplete="off" maxlength="80" required />
      </label>

      <p v-if="barcode" class="barcode">Barcode: {{ barcode }}</p>

      <label>
        Category
        <select v-model="form.category" required>
          <option v-for="(label, id) in categoriesList" :key="id" :value="id">{{ label }}</option>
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

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <button type="submit" :disabled="loading">
        {{ loading ? 'Saving...' : 'Save product' }}
      </button>
    </form>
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

.notice {
  margin-bottom: 1rem;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  font-size: 0.875rem;
}

.barcode {
  padding: 0.5rem 0.75rem;
  border: 1px dashed var(--color-border);
  border-radius: 8px;
  font-size: 0.875rem;
}

form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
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

@media (min-width: 768px) {
  .entry {
    max-width: 480px;
    margin: 0 auto;
  }
}
</style>
