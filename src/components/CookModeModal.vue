<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { buildCookingSteps, type TimedAction } from '@/domain/cooking'
import {
  buildConsumedQuantityRows,
  toConsumedQuantities,
  type ConsumedQuantityRow,
} from '@/domain/consumption'
import { buildPantryIndex, hasIngredient } from '@/domain/pantry'
import { formatClock } from '@/domain/timers'
import { useTimers } from '@/composables/useTimers'
import { useBookmarks } from '@/stores/bookmarks'
import { findAll as findAllItems, subscribe as subscribeItems } from '@/services/items'
import { recordPreparation, statsFor } from '@/services/preparations'
import { updatePantryAfterMeal, type ConsumedIngredient } from '@/services/pantry'
import ConsumedQuantitiesDialog from '@/components/ConsumedQuantitiesDialog.vue'
import MealSummary from '@/components/MealSummary.vue'
import TimerAlert from '@/components/TimerAlert.vue'
import type { RecipeDetails, RecipeIngredient } from '@/services/recipes'
import type { RecipeReference } from '@/types/bookmark'
import type { InventoryItem } from '@/types/item'

const props = defineProps<{ recipe: RecipeDetails }>()
const emit = defineEmits<{ close: [] }>()

const steps = computed(() => buildCookingSteps(props.recipe))
const current = ref(0)
const completed = ref(false)
const preparationCount = ref(statsFor(props.recipe.id).count)

const { timers, finishedTimers, addTimer, toggleTimer, resetTimer, dismissTimer, dismissFinished } =
  useTimers()
const { isBookmarked, toggle } = useBookmarks()

const pantry = ref<InventoryItem[]>(findAllItems())
const pantryIndex = computed(() => buildPantryIndex(pantry.value))
const notUpdatedIngredients = ref<ConsumedIngredient[]>([])
const pantryUpdateFailed = ref(false)
const pantrySkipped = ref(false)
const removedSummary = ref('')
const adjustingQuantities = ref(false)
const consumedRows = ref<ConsumedQuantityRow[]>([])

function isMissing(ingredient: RecipeIngredient): boolean {
  return !hasIngredient(pantryIndex.value, ingredient.name || ingredient.original)
}

const reference = computed<RecipeReference>(() => ({
  id: props.recipe.id,
  title: props.recipe.title,
  image: props.recipe.image,
}))
const saved = computed(() => isBookmarked(props.recipe.id))

function startStepTimer(action: TimedAction, stepNumber: number) {
  addTimer({ seconds: action.seconds, label: action.label, stepNumber })
}

const isLast = computed(() => current.value >= steps.value.length - 1)
const progress = computed(() =>
  steps.value.length > 0 ? ((current.value + 1) / steps.value.length) * 100 : 0,
)

function next() {
  if (current.value < steps.value.length - 1) current.value += 1
}

function previous() {
  if (current.value > 0) current.value -= 1
}

function startFinish() {
  if (completed.value) return

  consumedRows.value = buildConsumedQuantityRows(props.recipe.extendedIngredients, pantry.value)
  adjustingQuantities.value = true
}

function confirmConsumedQuantities(rows: ConsumedQuantityRow[]) {
  adjustingQuantities.value = false
  finish(rows)
}

/** Finishes the meal without deducting anything from the pantry. */
function skipPantryUpdate() {
  adjustingQuantities.value = false
  finish([], true)
}

function finish(rows: readonly ConsumedQuantityRow[], skipPantry = false) {
  if (completed.value) return

  try {
    recordPreparation(reference.value)
  } catch (error) {
    console.error('[preparations] não foi possível registar a preparação', error)
  }

  if (skipPantry) {
    pantrySkipped.value = true
  } else {
    try {
      const { items, removed, notUpdated } = updatePantryAfterMeal(toConsumedQuantities(rows))

      pantry.value = items
      notUpdatedIngredients.value = notUpdated
      removedSummary.value = removed
        .map(
          (ingredient) =>
            `${ingredient.name} −${ingredient.amount}${ingredient.unit ? ` ${ingredient.unit}` : ''}`,
        )
        .join(' · ')
    } catch (error) {
      console.error('[pantry] não foi possível atualizar a despensa', error)
      pantryUpdateFailed.value = true
    }
  }

  preparationCount.value = statsFor(props.recipe.id).count
  completed.value = true
}

function saveRecipe() {
  if (!saved.value) toggle(reference.value)
}

let touchStart: { x: number; y: number } | null = null

function onTouchStart(event: TouchEvent) {
  const touch = event.changedTouches[0]

  touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null
}

function onTouchEnd(event: TouchEvent) {
  const start = touchStart
  const touch = event.changedTouches[0]

  touchStart = null

  if (!start || !touch) return

  const dx = touch.clientX - start.x
  const dy = touch.clientY - start.y

  if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy)) return

  if (dx < 0) next()
  else previous()
}

function onKeydown(event: KeyboardEvent) {
  if (adjustingQuantities.value) return

  if (event.key === 'Escape') {
    emit('close')
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    next()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    previous()
  }
}

let previousOverflow = ''
let unsubscribePantry: (() => void) | undefined

onMounted(() => {
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  document.addEventListener('keydown', onKeydown)
  unsubscribePantry = subscribeItems((items) => {
    pantry.value = items
  })
})

onBeforeUnmount(() => {
  document.body.style.overflow = previousOverflow
  document.removeEventListener('keydown', onKeydown)
  unsubscribePantry?.()
})
</script>

<template>
  <div class="cook-overlay" role="dialog" aria-modal="true" aria-label="Cook mode">
    <div class="cook">
      <header class="cook-header">
        <div class="heading">
          <span class="eyebrow">Cook mode</span>
          <h2 :title="recipe.title">{{ recipe.title }}</h2>
        </div>
        <button
          type="button"
          class="close-btn"
          aria-label="Exit cook mode"
          @click="emit('close')"
        >
          ×
        </button>
      </header>

      <div
        v-if="steps.length"
        class="progress-track"
        role="progressbar"
        aria-label="Recipe progress"
        :aria-valuenow="current + 1"
        :aria-valuemin="1"
        :aria-valuemax="steps.length"
      >
        <div class="progress-fill" :style="{ width: `${progress}%` }" />
      </div>

      <div v-if="steps.length === 0" class="empty">
        <p>This recipe has no instructions available.</p>
        <button type="button" class="nav primary" @click="emit('close')">Close</button>
      </div>

      <div v-else-if="completed" class="complete">
        <span class="complete-check" aria-hidden="true">✓</span>
        <h2>Meal complete!</h2>
        <p class="complete-text">Save this recipe so you can cook it again later.</p>
        <p v-if="preparationCount > 0" class="preparation-note" role="status">
          {{
            preparationCount === 1
              ? 'This is the first time you\'ve prepared this recipe.'
              : `You've prepared this recipe ${preparationCount} times.`
          }}
        </p>

        <p v-if="pantrySkipped" class="pantry-skipped" role="status">
          Pantry was not updated.
        </p>

        <div
          v-if="notUpdatedIngredients.length > 0 || pantryUpdateFailed"
          class="pantry-warning"
          role="status"
        >
          <p v-if="pantryUpdateFailed">Could not update the pantry.</p>
          <template v-else>
            <p>
              These ingredients were not deducted because the item is not in the pantry or the
              unit doesn't match:
            </p>
            <ul>
              <li
                v-for="(ingredient, index) in notUpdatedIngredients"
                :key="`${ingredient.name}-${index}`"
              >
                {{ ingredient.name }} — {{ ingredient.amount }} {{ ingredient.unit }}
              </li>
            </ul>
          </template>
        </div>

        <p v-if="removedSummary" class="pantry-removed" role="status">
          <span aria-hidden="true">✓</span> Removed from the pantry: {{ removedSummary }}
        </p>

        <div class="summary-wrap">
          <MealSummary :recipe="recipe" />
        </div>

        <p v-if="saved" class="saved-note" role="status">
          Recipe saved to your recipes.
        </p>

        <div class="complete-actions">
          <button v-if="!saved" type="button" class="nav primary" @click="saveRecipe">
            Save recipe
          </button>
          <button type="button" class="nav secondary" @click="emit('close')">
            {{ saved ? 'Done' : 'Not now' }}
          </button>
        </div>
      </div>

      <template v-else>
        <div class="carousel" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
          <div class="track" :style="{ transform: `translateX(-${current * 100}%)` }">
            <section
              v-for="(step, index) in steps"
              :key="index"
              class="slide"
              :aria-hidden="index !== current"
              :inert="index !== current"
            >
              <p class="step-count">Step {{ index + 1 }} of {{ steps.length }}</p>

              <div class="slide-grid">
                <p class="step-text">
                  <template v-for="(segment, segmentIndex) in step.segments" :key="segmentIndex">
                    <mark v-if="segment.highlight">{{ segment.text }}</mark>
                    <template v-else>{{ segment.text }}</template>
                  </template>
                </p>

                <div class="slide-aside">
                  <aside class="ingredients">
                    <h3>Ingredients for this step</h3>
                    <ul v-if="step.ingredients.length">
                      <li
                        v-for="(ingredient, ingredientIndex) in step.ingredients"
                        :key="`${ingredient.id}-${ingredientIndex}`"
                      >
                        <span
                          v-if="isMissing(ingredient)"
                          class="missing-ingredient"
                          role="img"
                          aria-label="You don't have this ingredient in your pantry"
                          title="You don't have this ingredient in your pantry"
                          >!</span
                        >
                        {{ ingredient.original }}
                      </li>
                    </ul>
                    <p v-else class="muted">No specific ingredients for this step.</p>
                  </aside>

                  <aside v-if="step.timedActions.length" class="timers">
                    <h3>Timers</h3>
                    <div class="timer-presets">
                      <button
                        v-for="action in step.timedActions"
                        :key="action.seconds"
                        type="button"
                        class="timer-preset"
                        @click="startStepTimer(action, index + 1)"
                      >
                        <span aria-hidden="true">▶</span> {{ action.label }}
                      </button>
                    </div>
                  </aside>
                </div>
              </div>
            </section>
          </div>
        </div>

        <TimerAlert :timers="finishedTimers" @dismiss="dismissFinished" @restart="toggleTimer" />

        <div v-if="timers.length" class="timer-panel" role="group" aria-label="Active timers">
          <div
            v-for="timer in timers"
            :key="timer.id"
            class="timer-row"
            :class="{ finished: timer.finished }"
          >
            <div class="timer-main">
              <span class="timer-clock">{{ formatClock(timer.remaining) }}</span>
              <span class="timer-meta">{{ timer.label }} · Step {{ timer.stepNumber }}</span>
            </div>

            <div class="timer-actions">
              <button
                type="button"
                class="timer-btn"
                :aria-label="
                  timer.running
                    ? 'Pause timer'
                    : timer.finished
                      ? 'Restart timer'
                      : 'Resume timer'
                "
                :title="timer.running ? 'Pause' : timer.finished ? 'Restart' : 'Resume'"
                @click="toggleTimer(timer)"
              >
                {{ timer.running ? '‖' : '▶' }}
              </button>
              <button
                type="button"
                class="timer-btn"
                aria-label="Restart timer"
                title="Restart"
                @click="resetTimer(timer)"
              >
                ↺
              </button>
              <button
                type="button"
                class="timer-btn"
                aria-label="Close timer"
                title="Close"
                @click="dismissTimer(timer)"
              >
                ×
              </button>
            </div>
          </div>
        </div>

        <footer class="cook-footer">
          <button type="button" class="nav secondary" :disabled="current === 0" @click="previous">
            ← Previous
          </button>

          <span class="position">{{ current + 1 }} / {{ steps.length }}</span>

          <button v-if="!isLast" type="button" class="nav primary" @click="next">Next →</button>
          <button v-else type="button" class="nav primary" @click="startFinish">
            Finish meal
          </button>
        </footer>
      </template>
    </div>

    <ConsumedQuantitiesDialog
      v-if="adjustingQuantities"
      :rows="consumedRows"
      :title="recipe.title"
      @confirm="confirmConsumedQuantities"
      @skip="skipPantryUpdate"
      @cancel="adjustingQuantities = false"
    />
  </div>
</template>

<style scoped>
.cook-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: #f4f8f5;
  color: var(--color-text, #1f2937);
}

.cook {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  max-width: 1000px;
  margin: 0 auto;
  padding: 0 16px;
}

.cook-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 0 12px;
}

.heading {
  min-width: 0;
}

.eyebrow {
  display: block;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #198754;
}

.cook-header h2 {
  margin: 2px 0 0;
  font-size: 1.15rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.close-btn {
  width: 44px;
  height: 44px;
  min-height: 0;
  padding: 0;
  flex: none;
  border: 1px solid var(--color-border, #ddd);
  border-radius: 50%;
  background: #fff;
  color: inherit;
  font-size: 1.6rem;
  line-height: 1;
  cursor: pointer;
}

.progress-track {
  height: 6px;
  border-radius: 999px;
  background: #dfe8e2;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: #198754;
  transition: width 0.3s ease;
}

.carousel {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.track {
  display: flex;
  height: 100%;
  transition: transform 0.35s ease;
}

.slide {
  flex: 0 0 100%;
  height: 100%;
  overflow-y: auto;
  padding: 20px 2px 24px;
}

.step-count {
  margin: 0 0 16px;
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #198754;
}

.slide-grid {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.step-text {
  margin: 0;
  font-size: clamp(1.35rem, 2.4vw, 1.75rem);
  font-weight: 500;
  line-height: 1.6;
}

.step-text mark {
  padding: 0 3px;
  border-radius: 5px;
  background: #d1e7dd;
  color: #0f5132;
  font-weight: 700;
}

.ingredients {
  padding: 16px 18px;
  border: 1px solid var(--color-border, #ddd);
  border-radius: 12px;
  background: #fff;
}

.ingredients h3 {
  margin: 0 0 10px;
  font-size: 0.95rem;
  color: #198754;
}

.ingredients ul {
  margin: 0;
  padding-left: 20px;
  line-height: 1.7;
}

.missing-ingredient {
  display: inline-block;
  margin-right: 6px;
  color: #dc3545;
  font-weight: 800;
  cursor: help;
}

.muted {
  margin: 0;
  color: #6b7280;
  font-size: 0.9rem;
}

.slide-aside {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.timers {
  padding: 16px 18px;
  border: 1px solid var(--color-border, #ddd);
  border-radius: 12px;
  background: #fff;
}

.timers h3 {
  margin: 0 0 10px;
  font-size: 0.95rem;
  color: #198754;
}

.timer-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.timer-preset {
  width: auto;
  min-height: 40px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid #198754;
  border-radius: 999px;
  background: #eaf5ef;
  color: #0f5132;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
}

.timer-preset:hover {
  background: #d1e7dd;
}

.timer-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 32vh;
  overflow-y: auto;
  padding-top: 10px;
}

.timer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--color-border, #ddd);
  border-radius: 10px;
  background: #fff;
}

.timer-row.finished {
  border-color: #dc3545;
  background: #fdecee;
  animation: timer-pulse 1.1s infinite;
}

.timer-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.timer-clock {
  font-size: 1.45rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.timer-row.finished .timer-clock {
  color: #b02a37;
}

.timer-meta {
  font-size: 0.78rem;
  color: #6b7280;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.timer-actions {
  display: flex;
  gap: 6px;
  flex: none;
}

.timer-btn {
  width: 40px;
  height: 40px;
  min-height: 0;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border, #ddd);
  border-radius: 50%;
  background: #fff;
  color: #1f2937;
  font-size: 0.95rem;
  line-height: 1;
  cursor: pointer;
}

.timer-btn:hover {
  background: #f1f5f3;
}

@keyframes timer-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgba(220, 53, 69, 0.4);
  }

  50% {
    box-shadow: 0 0 0 6px rgba(220, 53, 69, 0);
  }
}

.cook-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0 max(20px, env(safe-area-inset-bottom));
  border-top: 1px solid var(--color-border, #ddd);
}

.position {
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
  color: #6b7280;
}

.nav {
  width: auto;
  min-height: 48px;
  padding: 0 14px;
  border-radius: 10px;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
}

.nav.primary {
  background: #198754;
  color: #fff;
}

.nav.primary:hover {
  background: #157347;
}

.nav.secondary {
  background: #fff;
  color: var(--color-text, #1f2937);
  border: 1px solid var(--color-border, #ddd);
}

.nav:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  text-align: center;
  color: #6b7280;
}

.complete {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 14px;
  padding: 24px 8px;
  overflow-y: auto;
  text-align: center;
}

.summary-wrap {
  width: 100%;
  max-width: 560px;
}

.complete-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: #198754;
  color: #fff;
  font-size: 2.1rem;
  font-weight: 700;
}

.complete h2 {
  margin: 0;
  font-size: 1.5rem;
}

.complete-text {
  margin: 0;
  max-width: 38ch;
  color: #4b5563;
  line-height: 1.5;
}

.saved-note {
  margin: 0;
  padding: 8px 14px;
  border-radius: 999px;
  background: #d1e7dd;
  color: #0f5132;
  font-weight: 600;
}

.preparation-note {
  margin: 0;
  padding: 8px 14px;
  border-radius: 999px;
  background: #e0f2fe;
  color: #075985;
  font-weight: 600;
}

.pantry-warning {
  width: 100%;
  max-width: 560px;
  padding: 12px 16px;
  border: 1px solid #f0c36d;
  border-radius: 12px;
  background: #fffbeb;
  color: #92400e;
  text-align: left;
  font-size: 0.9rem;
}

.pantry-warning p {
  margin: 0;
}

.pantry-warning ul {
  margin: 8px 0 0;
  padding-left: 20px;
  line-height: 1.5;
}

.pantry-skipped {
  margin: 0;
  max-width: 560px;
  padding: 10px 16px;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  background: #f1f5f9;
  color: #334155;
  font-size: 0.9rem;
  font-weight: 600;
  text-align: center;
}

.pantry-removed {
  margin: 0;
  max-width: 560px;
  padding: 10px 16px;
  border: 1px solid #a3cfbb;
  border-radius: 12px;
  background: #d1e7dd;
  color: #0f5132;
  font-size: 0.9rem;
  font-weight: 600;
  text-align: center;
}

.complete-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 6px;
}

.complete-actions .nav {
  min-width: 150px;
}

@media (min-width: 600px) {
  .slide {
    padding: 24px 4px 32px;
  }

  .nav {
    padding: 0 20px;
    font-size: 1rem;
  }
}

@media (min-width: 900px) {
  .slide-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
    align-items: start;
    gap: 32px;
  }
}
</style>
