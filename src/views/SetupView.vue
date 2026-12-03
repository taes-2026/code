<script setup lang="ts">
import '@/assets/setup.css'

import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { INTOLERANCES, DIETS, RESTRICTIONS } from '@/domain/diet'
import { create, findById, getActiveProfile, hasProfile, save } from '@/services/profiles'
import type { ProfileForm } from '@/types/profile'

const router = useRouter()
const route = useRoute()

const isNewProfile = route.query.new === 'true' || !hasProfile()
const fromSettings = route.query.from === 'settings'
const requestedProfileId = typeof route.query.id === 'string' ? route.query.id : undefined
const existing = isNewProfile
  ? null
  : requestedProfileId
    ? findById(requestedProfileId)
    : getActiveProfile()
const isEditing = existing !== null
const profileNotFound = !isNewProfile && requestedProfileId !== undefined && existing === null

const form = reactive<ProfileForm>(
  existing
    ? {
        name: existing.name,
        diet: existing.diet,
        intolerances: [...existing.intolerances],
        restrictions: [...existing.restrictions],
      }
    : {
        name: '',
        diet: 'omnivore',
        intolerances: [],
        restrictions: [],
      },
)
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''

  if (!form.name.trim()) {
    error.value = 'Enter the profile name.'

    return
  }

  loading.value = true

  try {
    if (isNewProfile) {
      create({ ...form, name: form.name.trim() }, true)
    } else if (existing) {
      save({ ...form, name: form.name.trim() }, existing.id)
    }

    if (fromSettings && isEditing) {
      await router.push({ name: 'settings', query: { updated: 'true' } })
    } else {
      await router.push({ name: 'dashboard' })
    }
  } catch {
    error.value = 'Could not save the profile.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="auth setup">
    <template v-if="profileNotFound">
      <h1>Profile not found</h1>
      <p class="error" role="alert">The profile you tried to edit no longer exists.</p>
      <router-link :to="fromSettings ? '/settings' : '/dashboard'" class="switch">
        Back
      </router-link>
    </template>

    <template v-else>
      <h1>{{ isEditing ? 'Edit profile' : 'New profile' }}</h1>

      <form @submit.prevent="submit">
        <label>
          Profile name
          <input v-model.trim="form.name" type="text" autocomplete="name" maxlength="80" required />
        </label>

        <label>
          Diet
          <select v-model="form.diet" required>
            <option v-for="(label, id) in DIETS" :key="id" :value="id">
              {{ label }}
            </option>
          </select>
        </label>

        <fieldset>
          <legend>Intolerances</legend>
          <label v-for="(label, id) in INTOLERANCES" :key="id" class="check">
            <input v-model="form.intolerances" type="checkbox" :value="id" />
            {{ label }}
          </label>
        </fieldset>

        <fieldset>
          <legend>Restrictions</legend>
          <label v-for="(label, id) in RESTRICTIONS" :key="id" class="check">
            <input v-model="form.restrictions" type="checkbox" :value="id" />
            {{ label }}
          </label>
        </fieldset>

        <p v-if="error" class="error">{{ error }}</p>

        <button type="submit" :disabled="loading">
          {{ loading ? '...' : isEditing ? 'Save changes' : 'Get started' }}
        </button>

        <router-link
          v-if="hasProfile()"
          :to="fromSettings ? '/settings' : '/dashboard'"
          class="switch"
        >
          {{ fromSettings ? 'Cancel and go back to settings' : 'Cancel and go back to the dashboard' }}
        </router-link>
      </form>
    </template>
  </main>
</template>
