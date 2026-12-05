<script setup lang="ts">
import { computed, reactive, ref, useId, watch } from 'vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppModal from '@/components/shared/AppModal.vue'
import ExerciseDemoThumb from '@/components/shared/ExerciseDemoThumb.vue'
import { useToast } from '@/composables/useToast'
import { useExerciseStore } from '@/stores/exerciseStore'

const props = defineProps<{ patientId: string; therapistId: string }>()
const emit = defineEmits<{ assigned: []; createPlan: [] }>()
const isOpen = defineModel<boolean>({ required: true })

const exerciseStore = useExerciseStore()
const toast = useToast()
const formId = useId()
const plan = ref<Awaited<ReturnType<typeof exerciseStore.fetchActiveAssignmentPlan>>>(null)
const exercises = ref<Awaited<ReturnType<typeof exerciseStore.fetchAssignableExercises>>>([])
const isLoading = ref(false)
const isSaving = ref(false)
const loadError = ref('')
const saveError = ref('')
const form = reactive({ exerciseId: '', sets: 3 as number | '', reps: 10 as number | '', romMin: '' as number | '', romMax: '' as number | '' })
let loadVersion = 0

const ownsPlan = computed(() => plan.value?.therapist_id === props.therapistId)
const assignedIds = computed(() => new Set(plan.value?.plan_exercises.map((entry) => entry.exercise_id)))
const selectedExercise = computed(() => exercises.value.find((exercise) => exercise.id === form.exerciseId))
const hasAvailableExercises = computed(() => exercises.value.some((exercise) => !assignedIds.value.has(exercise.id)))

async function loadAssignment() {
  const version = ++loadVersion
  isLoading.value = true
  loadError.value = ''

  try {
    const [currentPlan, catalog] = await Promise.all([
      exerciseStore.fetchActiveAssignmentPlan(props.patientId),
      exerciseStore.fetchAssignableExercises(),
    ])
    if (version !== loadVersion) return
    plan.value = currentPlan
    exercises.value = catalog
  } catch (error) {
    if (version !== loadVersion) return
    loadError.value = error instanceof Error ? error.message : 'Could not load assignment details.'
  } finally {
    if (version === loadVersion) isLoading.value = false
  }
}

watch(isOpen, (open) => {
  if (open) {
    Object.assign(form, { exerciseId: '', sets: 3, reps: 10, romMin: '', romMax: '' })
    saveError.value = ''
    void loadAssignment()
  } else {
    loadVersion += 1
  }
}, { immediate: true })

function isValidCount(value: number | ''): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647
}

function isValidRom(value: number | undefined) {
  return value === undefined || (Number.isInteger(value) && value >= 0 && value <= 180)
}

async function assignExercise() {
  if (isSaving.value || !ownsPlan.value) return
  saveError.value = ''

  const { exerciseId, sets, reps } = form
  const romMin = form.romMin === '' ? undefined : form.romMin
  const romMax = form.romMax === '' ? undefined : form.romMax

  if (!exerciseId) {
    saveError.value = 'Select an exercise.'
    return
  }
  if (assignedIds.value.has(exerciseId)) {
    saveError.value = 'This exercise is already assigned to the active plan.'
    return
  }
  if (!isValidCount(sets) || !isValidCount(reps)) {
    saveError.value = 'Enter positive whole numbers for sets and reps.'
    return
  }
  if (!isValidRom(romMin) || !isValidRom(romMax) || (romMin !== undefined && romMax !== undefined && romMin > romMax)) {
    saveError.value = 'Enter whole degrees from 0 to 180, with the minimum no higher than the maximum.'
    return
  }

  isSaving.value = true
  try {
    const result = await exerciseStore.assignActivePlanExercise(props.patientId, { exerciseId, sets, reps, romMin, romMax })
    emit('assigned')
    if (result.notificationCreated) toast.success(`Exercise added to ${result.planName}.`)
    else toast.info('Exercise assigned, but the patient could not be notified.')
    isOpen.value = false
  } catch (error) {
    saveError.value = error instanceof Error ? error.message : 'Could not assign the exercise. Try again.'
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <AppModal v-model="isOpen" size="sm" title="Assign exercise" :closable="!isSaving">
    <p v-if="isLoading" class="assignment-hint" role="status">Loading the active plan and exercises…</p>
    <div v-else-if="loadError" class="assignment-fields">
      <p class="assignment-error" role="alert">{{ loadError }}</p>
      <AppButton variant="secondary" class="retry-button" @click="loadAssignment">Retry</AppButton>
    </div>
    <p v-else-if="!ownsPlan" class="assignment-hint">
      {{ plan ? 'The patient’s active plan belongs to another therapist.' : 'This patient has no active plan.' }}
    </p>
    <form v-else :id="formId" class="assignment-fields" novalidate :aria-busy="isSaving" @submit.prevent="assignExercise">
      <p class="assignment-hint">Adding to: <strong>{{ plan?.name }}</strong></p>
      <p v-if="!exercises.length" class="assignment-hint">No supported upper-limb exercises are available.</p>
      <template v-else>
        <div class="assignment-field">
          <label :for="`${formId}-exercise`">Exercise</label>
          <select :id="`${formId}-exercise`" v-model="form.exerciseId" class="sl-select" required :disabled="isSaving"
            :aria-describedby="assignedIds.size ? `${formId}-assigned` : undefined">
            <option value="" disabled>Select an exercise</option>
            <option v-for="exercise in exercises" :key="exercise.id" :value="exercise.id" :disabled="assignedIds.has(exercise.id)">
              {{ exercise.name }}{{ assignedIds.has(exercise.id) ? ' (already assigned)' : '' }}
            </option>
          </select>
          <p v-if="assignedIds.size" :id="`${formId}-assigned`" class="assignment-hint">Exercises already in this plan are disabled.</p>
          <ExerciseDemoThumb v-if="selectedExercise" :url="selectedExercise.demo_url" :name="selectedExercise.name" size="md" />
        </div>
        <div v-if="hasAvailableExercises" class="assignment-fields">
          <div class="assignment-pair">
            <div class="assignment-field">
              <label :for="`${formId}-sets`">Sets</label>
              <input :id="`${formId}-sets`" v-model.number="form.sets" class="sl-input" type="number" min="1" step="1" required :disabled="isSaving" />
            </div>
            <div class="assignment-field">
              <label :for="`${formId}-reps`">Reps</label>
              <input :id="`${formId}-reps`" v-model.number="form.reps" class="sl-input" type="number" min="1" step="1" required :disabled="isSaving" />
            </div>
          </div>
          <div class="assignment-pair">
            <div class="assignment-field">
              <label :for="`${formId}-rom-min`">ROM min (°)</label>
              <input :id="`${formId}-rom-min`" v-model.number="form.romMin" class="sl-input" type="number" min="0" max="180" step="1" :disabled="isSaving" />
            </div>
            <div class="assignment-field">
              <label :for="`${formId}-rom-max`">ROM max (°)</label>
              <input :id="`${formId}-rom-max`" v-model.number="form.romMax" class="sl-input" type="number" min="0" max="180" step="1" :disabled="isSaving" />
            </div>
          </div>
          <p class="assignment-hint">ROM is optional and measured from the starting position.</p>
        </div>
        <p v-else class="assignment-hint">All supported exercises are already assigned to this plan.</p>
      </template>
      <p v-if="saveError" class="assignment-error" role="alert">{{ saveError }}</p>
    </form>
    <template #footer>
      <AppButton variant="secondary" :disabled="isSaving" @click="isOpen = false">Cancel</AppButton>
      <AppButton v-if="!isLoading && !loadError && !ownsPlan" @click="emit('createPlan')">Create exercise plan</AppButton>
      <AppButton v-if="!isLoading && !loadError && ownsPlan" type="submit" :form="formId" :loading="isSaving" :disabled="!hasAvailableExercises">
        {{ isSaving ? 'Assigning…' : 'Assign exercise' }}
      </AppButton>
    </template>
  </AppModal>
</template>

<style scoped>
.assignment-fields,
.assignment-pair,
.assignment-field {
  display: grid;
  gap: var(--spacing-4);
  min-width: 0;
}

.assignment-pair {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 120px), 1fr));
}

.assignment-field {
  gap: var(--spacing-2);
}

.assignment-field label {
  font-weight: var(--weight-medium);
  font-size: var(--font-size-sm);
}

.assignment-field .sl-input {
  color: var(--text-primary);
  background-color: var(--bg-input);
  min-width: 0;
}

.assignment-hint,
.assignment-error {
  font-size: var(--font-size-sm);
}

.assignment-hint {
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.assignment-error {
  color: var(--status-danger-text);
}

.retry-button {
  justify-self: start;
}
</style>
