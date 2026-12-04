<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import EditItemDialog from '@/components/EditItemDialog.vue'
import ExpirationAlert from '@/components/ExpirationAlert.vue'
import ImportModeDialog from '@/components/ImportModeDialog.vue'
import { CATEGORIES, UNITS } from '@/domain/items'
import { DIETS } from '@/domain/diet'
import { findAll as findAllProfiles, getActiveProfile, switchProfile } from '@/services/profiles'
import { findAll, remove as removeItem, subscribe, update as updateItem } from '@/services/items'
import { exportAppData } from '@/services/export'
import { importAppData, mergeAppData, parseAppDataExport } from '@/services/import'
import { useBookmarks } from '@/stores/bookmarks'
import { useShoppingList } from '@/stores/shoppingList'
import type { InventoryItem, ItemForm } from '@/types/item'
import type { Profile } from '@/types/profile'

const router = useRouter()
const { refresh: refreshBookmarks } = useBookmarks()
const { refresh: refreshShoppingList } = useShoppingList()
const profiles = ref<Profile[]>(findAllProfiles())
const profile = ref<Profile | null>(getActiveProfile())
const items = ref<InventoryItem[]>(findAll())
const now = ref(new Date())
const exportMessage = ref('')
const exportError = ref('')
const importInput = ref<HTMLInputElement | null>(null)
const importMessage = ref('')
const importError = ref('')
const pendingImport = ref<{ fileName: string; contents: string } | null>(null)
const editingItem = ref<InventoryItem | null>(null)
const editError = ref('')
const editMessage = ref('')
const removeError = ref('')
const removeMessage = ref('')

let unsubscribe: (() => void) | undefined
let clock: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  unsubscribe = subscribe((value) => {
    items.value = value
  })
  clock = setInterval(() => {
    now.value = new Date()
  }, 60_000)
})

onUnmounted(() => {
  unsubscribe?.()
  clearInterval(clock)
})

function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB')
}

function onSwitchProfile(event: Event) {
  const target = event.target as HTMLSelectElement
  if (!target.value) return
  const switched = switchProfile(target.value)
  profile.value = switched
}

function settings() {
  router.push({ name: 'settings' })
}

function addProduct() {
  router.push({ name: 'product-entry' })
}

function editItem(item: InventoryItem) {
  editError.value = ''
  editMessage.value = ''
  removeError.value = ''
  removeMessage.value = ''
  editingItem.value = item
}

function cancelEdit() {
  editingItem.value = null
  editError.value = ''
}

function saveItem(form: ItemForm) {
  const item = editingItem.value

  if (!item) return

  editError.value = ''

  try {
    const updated = updateItem(item.id, form)

    if (!updated) {
      editError.value = 'This item is no longer in the pantry.'

      return
    }

    items.value = findAll()
    editingItem.value = null
    editMessage.value = `Item "${updated.name}" updated successfully.`
  } catch {
    editError.value = 'Could not save the changes.'
  }
}

function removeFromPantry(item: InventoryItem) {
  removeError.value = ''
  removeMessage.value = ''
  editError.value = ''
  editMessage.value = ''

  if (!window.confirm(`Remove "${item.name}" from the pantry?`)) return

  try {
    const removed = removeItem(item.id)

    items.value = findAll()

    if (!removed) {
      removeError.value = 'This item is no longer in the pantry.'

      return
    }

    removeMessage.value = `Item "${item.name}" removed from the pantry.`
  } catch {
    removeError.value = 'Could not remove the item.'
  }
}

function addCategory() {
  router.push({ name: 'category-entry' })
}

function recipies() {
  router.push({ name: 'recipes' })
}

function bookmarks() {
  router.push({ name: 'bookmarks' })
}

function shoppingList() {
  router.push({ name: 'shopping-list' })
}

function onExport() {
  try {
    const filename = exportAppData()
    exportMessage.value = `Data exported to ${filename}.`
    exportError.value = ''
  } catch (error) {
    exportMessage.value = ''
    exportError.value = error instanceof Error ? error.message : 'Could not export the data.'
  }
}

function chooseImportFile() {
  importInput.value?.click()
}

function isJsonFile(file: File): boolean {
  return file.name.toLowerCase().endsWith('.json') || file.type === 'application/json'
}

async function onImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''

  if (!file) return

  importMessage.value = ''
  importError.value = ''

  if (!isJsonFile(file)) {
    importError.value = 'Select a JSON file (.json).'
    return
  }

  try {
    const contents = await file.text()

    parseAppDataExport(contents)
    pendingImport.value = { fileName: file.name, contents }
  } catch (error) {
    importError.value = error instanceof Error ? error.message : 'Could not read the import file.'
  }
}

function cancelImport() {
  pendingImport.value = null
}

function applyImport(mode: 'merge' | 'overwrite') {
  const pending = pendingImport.value
  pendingImport.value = null

  if (!pending) return

  importMessage.value = ''
  importError.value = ''

  try {
    if (mode === 'merge') {
      mergeAppData(pending.contents)
      importMessage.value = `Data from ${pending.fileName} added to the current data successfully.`
    } else {
      importAppData(pending.contents)
      importMessage.value = `Data replaced with the data from ${pending.fileName} successfully.`
    }

    profiles.value = findAllProfiles()
    profile.value = getActiveProfile()
    items.value = findAll()
    refreshBookmarks()
    refreshShoppingList()

    exportMessage.value = ''
    exportError.value = ''
  } catch (error) {
    importError.value = error instanceof Error ? error.message : 'Could not import the data.'
  }
}
</script>

<template>
  <div class="dashboard">
    <header>
      <h1>Dashboard</h1>
      <div class="profile-controls">
        <label for="profile-select" class="profile-label">Profile:</label>
        <select
          id="profile-select"
          class="profile-select"
          :value="profile?.id"
          @change="onSwitchProfile"
        >
          <option v-for="p in profiles" :key="p.id" :value="p.id">
            {{ p.name }} ({{ DIETS[p.diet] ?? p.diet }})
          </option>
        </select>
        <button class="secondary btn-profile" @click="settings">Settings</button>
      </div>
    </header>

    <main>
      <ExpirationAlert :items="items" :now="now" />

      <p class="welcome-text">
        Welcome, <strong>{{ profile?.name }}</strong>
        <span v-if="profile" class="profile-diet-badge"
          >({{ DIETS[profile.diet] ?? profile.diet }})</span
        >
      </p>

      <div
        class="action-buttons"
        style="display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px"
      >
        <button class="add" @click="addProduct">Add product</button>
        <button class="add" @click="addCategory">Add category</button>
        <button class="recipe" @click="recipies">Search recipes</button>
        <button class="recipe" @click="bookmarks">Saved recipes</button>
        <button class="shopping" @click="shoppingList">Shopping list</button>
        <div class="data-actions">
          <button class="secondary" @click="onExport">Export data</button>
          <input
            ref="importInput"
            class="file-input"
            type="file"
            accept="application/json,.json"
            @change="onImport"
          />
          <button class="secondary" @click="chooseImportFile">Import data</button>
        </div>
      </div>

      <p v-if="exportMessage" class="export-message" role="status">{{ exportMessage }}</p>
      <p v-if="exportError" class="error" role="alert">{{ exportError }}</p>
      <p v-if="importMessage" class="import-message" role="status">{{ importMessage }}</p>
      <p v-if="importError" class="error" role="alert">{{ importError }}</p>
      <p v-if="editMessage" class="edit-message" role="status">{{ editMessage }}</p>
      <p v-if="removeMessage" class="remove-message" role="status">{{ removeMessage }}</p>
      <p v-if="removeError" class="error" role="alert">{{ removeError }}</p>

      <h2>Pantry</h2>
      <p v-if="items.length === 0">No food in your pantry</p>
      <table v-else>
        <thead>
          <tr>
            <th>Name</th>
            <th>Category</th>
            <th>Quantity</th>
            <th>Expiry date</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id">
            <td>{{ item.name }}</td>
            <td>{{ CATEGORIES[item.category] ?? item.category }}</td>
            <td>{{ item.quantity }} {{ UNITS[item.unit] ?? item.unit }}</td>
            <td>{{ formatDate(item.expirationDate) }}</td>
            <td class="actions">
              <button
                type="button"
                class="edit"
                :aria-label="`Edit ${item.name}`"
                @click="editItem(item)"
              >
                Edit
              </button>
              <button
                type="button"
                class="remove"
                :aria-label="`Remove ${item.name}`"
                @click="removeFromPantry(item)"
              >
                Remove
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </main>

    <EditItemDialog
      v-if="editingItem"
      :key="editingItem.id"
      :item="editingItem"
      :error="editError"
      @cancel="cancelEdit"
      @confirm="saveItem"
    />

    <ImportModeDialog
      v-if="pendingImport"
      :file-name="pendingImport.fileName"
      @cancel="cancelImport"
      @select="applyImport"
    />
  </div>
</template>

<style scoped>
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--color-border);
  gap: 1rem;
  flex-wrap: wrap;
}

h1 {
  font-size: 1.25rem;
}

.profile-controls {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.profile-label {
  font-size: 0.875rem;
  font-weight: 500;
}

.profile-select {
  width: auto;
  min-height: 36px;
  padding: 0.25rem 0.5rem;
  font-size: 0.875rem;
}

.btn-profile {
  width: auto;
  min-height: 36px;
  padding: 0.25rem 0.75rem;
  font-size: 0.875rem;
}

.welcome-text {
  margin-bottom: 1rem;
}

.profile-diet-badge {
  color: #6b7280;
  font-size: 0.9rem;
  margin-left: 0.25rem;
}

h2 {
  font-size: 1.1rem;
  margin-top: 1.5rem;
}

main {
  padding: 1rem;
}

.add {
  width: auto;
  margin-top: 1rem;
  padding-inline: 1.25rem;
}

.recipe {
  width: auto;
  margin-top: 1rem;
  padding-inline: 1.25rem;
}

.shopping {
  width: auto;
  margin-top: 1rem;
  padding-inline: 1.25rem;
}

.data-actions {
  display: flex;
  gap: 16px;
  margin-top: 1rem;
}

.error {
  color: var(--color-error);
}

.export-message,
.import-message,
.edit-message,
.remove-message {
  color: var(--color-primary);
  font-size: 0.875rem;
  margin-bottom: 1rem;
}

.file-input {
  display: none;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  text-align: left;
  padding: 0.5rem;
  border-bottom: 1px solid var(--color-border);
}

td .actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

td .edit,
td .remove {
  width: auto;
  min-height: 36px;
  padding: 0 0.75rem;
  border: 1px solid #94a3b8;
  border-radius: 6px;
  background: transparent;
  color: #475569;
  font-size: 0.85rem;
}

td .edit:hover {
  background: #f1f5f9;
}

td .remove {
  border-color: #fca5a5;
  color: #b91c1c;
}

td .remove:hover {
  background: #fee2e2;
}

@media (min-width: 768px) {
  .dashboard {
    max-width: 960px;
    margin: 0 auto;
  }
}
</style>
