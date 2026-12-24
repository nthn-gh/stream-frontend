<template>
  <div class="page">
    <PageHeader title="Assign Exercise Plan" />

    <AppCard class="step-panel">
      <div class="step-indicator" role="group" aria-label="Assignment progress">
        <div v-for="(step, index) in steps" :key="step" class="step-item" :aria-current="currentStep === index ? 'step' : undefined">
          <div class="step-number" :class="{ active: currentStep === index, complete: currentStep > index }">
            <AppIcon v-if="currentStep > index" :icon="Check" size="sm" /><span v-else>{{ index + 1 }}</span>
          </div>
          <span class="step-label" :class="{ active: currentStep >= index }">{{ step }}</span>
        </div>
      </div>
    </AppCard>

    <AppCard v-if="isBootstrapping" class="state-card">
      <p class="state-title">Loading assignment data</p>
      <p class="state-copy">Loading patients and exercises…</p>
    </AppCard>

    <AppCard v-else-if="bootstrapError" class="state-card">
      <p class="state-title">Unable to load assignment data</p>
      <p class="state-copy">{{ bootstrapError }}</p>
      <AppButton variant="secondary" @click="initialize">Retry</AppButton>
    </AppCard>

    <template v-else>
      <AppCard v-if="currentStep === 0">
        <div class="section-header">
          <div>
            <h3 class="h4">Select Patient</h3>
          </div>
        </div>

        <div class="search-input">
          <AppIcon :icon="Search" size="sm" class="search-icon" />
          <input v-model.trim="patientSearch" aria-label="Find a patient" type="text" placeholder="Search patients by name or email" />
        </div>

        <div v-if="filteredPatients.length === 0" class="empty-state">
          <p class="state-title">No patients found</p>
          <p class="state-copy">Try clearing the search or create the patient account first.</p>
        </div>

        <div v-else class="patient-grid">
          <button
            v-for="patient in filteredPatients"
            :key="patient.id"
            type="button"
            class="patient-card"
            :aria-pressed="selectedPatient?.id === patient.id"
            :class="{ selected: selectedPatient?.id === patient.id }"
            @click="selectPatient(patient)"
          >
            <div class="patient-avatar">{{ getInitials(patient.name) }}</div>
            <div class="patient-info">
              <div class="patient-name">{{ patient.name }}</div>
              <div class="patient-email">{{ patient.email }}</div>
              <div class="patient-meta">{{ patient.condition || 'No condition recorded' }}</div>
            </div>
          </button>
        </div>

        <div v-if="selectedPatient" class="selection-note" :class="{ warning: !selectedPatient.user_id }">
          <p>
            Assigning to {{ selectedPatient.name }}
            <span v-if="selectedPatient.user_id">
              with a linked patient app account.
            </span>
            <span v-else>
              requires a linked account. Ask the patient to register in the STREAM app with the email on file.
            </span>
          </p>
        </div>

        <div class="step-actions">
          <AppButton variant="primary" :disabled="!selectedPatient" @click="nextStep">Continue to Exercises</AppButton>
        </div>
      </AppCard>

      <AppCard v-if="currentStep === 1">
        <div class="section-header">
          <div>
            <h3 class="h4">Select Exercises</h3>
            <p class="section-copy">Choose one or more exercises for {{ selectedPatient?.name }}.</p>
          </div>
        </div>

        <div class="filters-row">
          <div class="filter-group">
            <label for="field-filters-category" class="filter-label">Category</label>
            <select id="field-filters-category" v-model="filters.category" class="sl-select sl-select-md">
              <option value="all">All Categories</option>
              <option value="upper_body">Upper Body</option>
              <option value="lower_body">Lower Body</option>
              <option value="balance">Balance</option>
              <option value="flexibility">Flexibility</option>
            </select>
          </div>

          <div class="filter-group">
            <label for="field-filters-difficulty" class="filter-label">Difficulty</label>
            <select id="field-filters-difficulty" v-model="filters.difficulty" class="sl-select sl-select-md">
              <option value="">All Levels</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <div class="filter-group">
            <label for="field-filters-search" class="filter-label">Search</label>
            <div class="search-input">
              <AppIcon :icon="Search" size="sm" class="search-icon" />
              <input id="field-filters-search" v-model.trim="filters.search" type="text" placeholder="Search exercises..." />
            </div>
          </div>
        </div>

        <div v-if="filteredExercises.length === 0" class="empty-state">
          <p class="state-title">No exercises match these filters</p>
          <p class="state-copy">Adjust the filters or load the exercise library again.</p>
        </div>

        <div v-else class="exercise-grid">
          <div
            v-for="exercise in filteredExercises"
            :key="exercise.id"
            class="exercise-card"
            :class="{ selected: isExerciseSelected(exercise.id) }"
          >
            <div class="exercise-header">
              <div class="exercise-info">
                <div class="exercise-name">{{ exercise.name }}</div>
                <p class="exercise-desc">{{ exercise.description || 'No description provided.' }}</p>
              </div>
              <input
                type="checkbox"
                :checked="isExerciseSelected(exercise.id)"
                @change="toggleExercise(exercise)"
                class="exercise-checkbox" :aria-label="exercise.name"
              />
            </div>
            <div class="exercise-badges">
              <AppBadge variant="info">{{ exercise.category?.replace('_', ' ') }}</AppBadge>
              <AppBadge :variant="exercise.difficulty === 'easy' ? 'success' : exercise.difficulty === 'hard' ? 'error' : 'warning'">
                {{ exercise.difficulty }}
              </AppBadge>
            </div>
          </div>
        </div>

        <div v-if="selectedExercises.length > 0" class="selected-summary">
          <h4 class="h4">Selected: {{ selectedExercises.length }} exercise(s)</h4>
          <div class="selected-tags">
            <span v-for="exercise in selectedExercises" :key="exercise.id" class="selected-tag">
              {{ exercise.name }}
              <button type="button" class="tag-remove" :aria-label="'Remove ' + exercise.name" @click="removeExercise(exercise.id)">
                <AppIcon :icon="X" size="sm" />
              </button>
            </span>
          </div>
        </div>

        <div class="step-actions">
          <AppButton variant="secondary" @click="previousStep">Back</AppButton>
          <AppButton variant="primary" :disabled="selectedExercises.length === 0" @click="nextStep">
            Continue to Plan Details
          </AppButton>
        </div>
      </AppCard>

      <AppCard v-if="currentStep === 2">
        <div class="section-header">
          <div>
            <h3 class="h4">Configure Plan</h3>
            <p class="section-copy">
              Saving assigns these exercises to the patient and sends them a notification.
            </p>
          </div>
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label for="field-planForm-name" class="form-label">Plan Name</label>
            <input id="field-planForm-name" v-model.trim="planForm.name" type="text" class="form-input" placeholder="Stroke Recovery Week 1" />
          </div>

          <div class="form-group">
            <label for="field-planForm-startDate" class="form-label">Start Date</label>
            <input id="field-planForm-startDate" v-model="planForm.startDate" type="date" class="form-input" />
          </div>

          <div class="form-group">
            <label for="field-planForm-endDate" class="form-label">End Date</label>
            <input id="field-planForm-endDate" v-model="planForm.endDate" type="date" class="form-input" />
          </div>
        </div>

        <div class="exercise-config-list">
          <div v-for="exercise in selectedExercises" :key="exercise.id" class="exercise-config-card">
            <div class="config-header">
              <div>
                <h5 class="exercise-config-title">{{ exercise.name }}</h5>
              </div>
            </div>

            <div class="form-grid-small">
              <div class="form-group">
                <label :for="'config-sets-' + exercise.id" class="form-label">Sets</label>
                <input :id="'config-sets-' + exercise.id" v-model.number="exerciseConfig[exercise.id]!.sets" type="number" min="1" class="form-input" />
              </div>

              <div class="form-group">
                <label :for="'config-reps-' + exercise.id" class="form-label">Reps</label>
                <input :id="'config-reps-' + exercise.id" v-model.number="exerciseConfig[exercise.id]!.reps" type="number" min="1" class="form-input" />
              </div>

              <div class="form-group">
                <label :for="'config-durationSeconds-' + exercise.id" class="form-label">Duration (seconds)</label>
                <input :id="'config-durationSeconds-' + exercise.id" v-model.number="exerciseConfig[exercise.id]!.durationSeconds" type="number" min="1" class="form-input" />
              </div>

              <div class="form-group">
                <label :for="'config-difficulty-' + exercise.id" class="form-label">Difficulty</label>
                <select :id="'config-difficulty-' + exercise.id" v-model="exerciseConfig[exercise.id]!.difficulty" class="sl-select sl-select-md">
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              <div class="form-group">
                <label :for="'config-romMinDegrees-' + exercise.id" class="form-label">ROM Min</label>
                <input :id="'config-romMinDegrees-' + exercise.id" v-model.number="exerciseConfig[exercise.id]!.romMinDegrees" type="number" min="0" class="form-input" />
              </div>

              <div class="form-group">
                <label :for="'config-romMaxDegrees-' + exercise.id" class="form-label">ROM Max</label>
                <input :id="'config-romMaxDegrees-' + exercise.id" v-model.number="exerciseConfig[exercise.id]!.romMaxDegrees" type="number" min="0" class="form-input" />
              </div>
            </div>

            <div class="form-group instructions-group">
              <label :for="'config-specialInstructions-' + exercise.id" class="form-label">Special Instructions</label>
              <textarea
                :id="'config-specialInstructions-' + exercise.id" v-model.trim="exerciseConfig[exercise.id]!.specialInstructions"
                rows="3"
                class="form-textarea"
                placeholder="Breathing cues, posture reminders, or pain precautions"
              ></textarea>
            </div>
          </div>
        </div>

        <div v-if="assignmentError" class="message-box error">
          <p class="message-title">Assignment failed</p>
          <p>{{ assignmentError }}</p>
        </div>

        <details v-if="assignmentLog.length" class="message-box info">
          <summary>Assignment details</summary>
          <ul class="log-list">
            <li v-for="entry in assignmentLog" :key="entry">{{ entry }}</li>
          </ul>
        </details>

        <div class="step-actions">
          <AppButton variant="secondary" :disabled="isCreating" @click="previousStep">Back</AppButton>
          <AppButton variant="primary" :disabled="!isValidPlan || isCreating" @click="createPlan">
            {{ isCreating ? 'Saving Plan...' : 'Create Exercise Plan' }}
          </AppButton>
        </div>
      </AppCard>

      <AppCard v-if="currentStep === 3">
        <div class="success-state">
          <div class="success-icon">
            <Check :size="40" aria-hidden="true" />
          </div>
          <h2 class="h2">Plan Created Successfully</h2>
          <p class="state-copy">
            The plan was saved for {{ selectedPatient?.name }}.
          </p>
          <details v-if="assignmentLog.length" class="message-box info">
            <summary>Assignment details</summary>
            <ul class="log-list">
              <li v-for="entry in assignmentLog" :key="entry">{{ entry }}</li>
            </ul>
          </details>
          <div class="success-actions">
            <AppButton variant="secondary" @click="resetForm">Create Another Plan</AppButton>
            <AppButton variant="primary" @click="$router.push(`/patients/${selectedPatient?.id}`)">View Patient</AppButton>
          </div>
        </div>
      </AppCard>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onInitialLoad } from '@/startup/initialData'
import { usePortalDates } from '@/composables/usePortalDates'
import { computed, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Search, X, Check } from 'lucide-vue-next'
import { useToast } from '@/composables/useToast'
import AppIcon from '@/components/shared/AppIcon.vue'
import { usePatientStore } from '@/stores/patientStore'
import { useExerciseStore } from '@/stores/exerciseStore'
import { useAuthStore } from '@/stores/authStore'
import AppCard from '@/components/shared/AppCard.vue'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppButton from '@/components/shared/AppButton.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import type { Exercise, ExerciseDifficulty, Patient } from '@/types'

const { timeText } = usePortalDates()

const route = useRoute()
const patientStore = usePatientStore()
const exerciseStore = useExerciseStore()
const authStore = useAuthStore()
const toast = useToast()

const steps = ['Select Patient', 'Choose Exercises', 'Configure Plan', 'Complete']
const currentStep = ref(0)
const patientSearch = ref('')
const selectedPatient = ref<Patient | null>(null)
const selectedExercises = ref<Exercise[]>([])
const isCreating = ref(false)
const bootstrapError = ref('')
const isBootstrapping = ref(true)
const assignmentError = ref('')
const assignmentLog = ref<string[]>([])
const createdPlanId = ref('')

const filters = reactive({
  category: 'all',
  difficulty: '',
  search: '',
})

const planForm = reactive({
  name: '',
  startDate: '',
  endDate: '',
})

const exerciseConfig = reactive<
  Record<
    string,
    {
      difficulty: ExerciseDifficulty
      durationSeconds: number
      reps: number
      romMaxDegrees: number | null
      romMinDegrees: number | null
      sets: number
      specialInstructions: string
    }
  >
>({})

const filteredPatients = computed(() => {
  if (!patientSearch.value) return patientStore.patients
  const query = patientSearch.value.toLowerCase()
  return patientStore.patients.filter(
    (patient) =>
      patient.name.toLowerCase().includes(query) ||
      patient.email.toLowerCase().includes(query) ||
      (patient.condition || '').toLowerCase().includes(query),
  )
})

const filteredExercises = computed(() => {
  let exercises = exerciseStore.library

  if (filters.category !== 'all') {
    exercises = exercises.filter((exercise) => exercise.category === filters.category)
  }

  if (filters.difficulty) {
    exercises = exercises.filter((exercise) => exercise.difficulty === filters.difficulty)
  }

  if (filters.search) {
    const query = filters.search.toLowerCase()
    exercises = exercises.filter(
      (exercise) =>
        exercise.name.toLowerCase().includes(query) ||
        (exercise.description || '').toLowerCase().includes(query),
    )
  }

  return exercises
})

const isValidPlan = computed(() => {
  return Boolean(
    selectedPatient.value &&
      selectedPatient.value.user_id &&
      planForm.name &&
      planForm.startDate &&
      planForm.endDate &&
      selectedExercises.value.length > 0,
  )
})

function isoDate(date: Date) {
  return date.toISOString().split('T')[0] || ''
}

function appendLog(message: string) {
  assignmentLog.value = [...assignmentLog.value, `${timeText(new Date())}: ${message}`]
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function selectPatient(patient: Patient) {
  selectedPatient.value = patient
  appendLog(`Selected patient ${patient.name}`)
  if (!planForm.name) {
    planForm.name = `${patient.name} Recovery Plan`
  }
}

function isExerciseSelected(id: string) {
  return selectedExercises.value.some((exercise) => exercise.id === id)
}

function toggleExercise(exercise: Exercise) {
  if (isExerciseSelected(exercise.id)) {
    removeExercise(exercise.id)
    return
  }

  selectedExercises.value.push(exercise)
  exerciseConfig[exercise.id] = {
    sets: 3,
    reps: 10,
    durationSeconds: exercise.duration_seconds || Math.max(60, (exercise.duration_minutes || 10) * 60),
    difficulty: exercise.difficulty as ExerciseDifficulty,
    romMinDegrees: null,
    romMaxDegrees: null,
    specialInstructions: '',
  }
  appendLog(`Queued ${exercise.name}`)
}

function ensureConfig(exerciseId: string) {
  const config = exerciseConfig[exerciseId]
  if (!config) {
    throw new Error(`Exercise configuration is missing for ${exerciseId}`)
  }
  return config
}

function removeExercise(id: string) {
  const removedExercise = selectedExercises.value.find((exercise) => exercise.id === id)
  selectedExercises.value = selectedExercises.value.filter((exercise) => exercise.id !== id)
  delete exerciseConfig[id]
  appendLog(`Removed ${removedExercise?.name || 'exercise'} from the plan draft`)
}

function nextStep() {
  currentStep.value += 1
}

function previousStep() {
  currentStep.value -= 1
}

async function initialize() {
  isBootstrapping.value = true
  bootstrapError.value = ''

  try {
    await Promise.all([patientStore.fetchPatients(), exerciseStore.fetchExercises()])
    appendLog(`Loaded ${patientStore.patients.length} patients and ${exerciseStore.library.length} exercises`)
    const patient = patientStore.patients.find((entry) => entry.id === route.query.patientId)
    if (patient) selectPatient(patient)
  } catch (error) {
    bootstrapError.value = (error instanceof Error && error.message) || patientStore.error || exerciseStore.error || 'Unable to load assignment data.'
  } finally {
    if (patientStore.error || exerciseStore.error) {
      bootstrapError.value =
        bootstrapError.value || patientStore.error || exerciseStore.error || 'Unable to load assignment data.'
    }
    isBootstrapping.value = false
  }
}

async function createPlan() {
  assignmentError.value = ''
  createdPlanId.value = ''
  assignmentLog.value = []

  if (!selectedPatient.value) {
    assignmentError.value = 'Select a patient before creating the plan.'
    return
  }

  if (!selectedPatient.value.user_id) {
    assignmentError.value =
      'Ask the patient to link their STREAM account before assigning a plan.'
    appendLog('Blocked assignment because the selected patient has no linked patient app account')
    return
  }

  if (!authStore.therapistProfile?.id) {
    assignmentError.value = 'Therapist profile is not loaded.'
    appendLog('Blocked assignment because therapist profile is missing')
    return
  }

  if (new Date(planForm.endDate) < new Date(planForm.startDate)) {
    assignmentError.value = 'End date cannot be earlier than the start date.'
    appendLog('Blocked assignment because plan dates are invalid')
    return
  }

  isCreating.value = true

  try {
    appendLog(`Saving plan for ${selectedPatient.value.name}`)
    appendLog('Verified the linked patient account')

    exerciseStore.clearPlan()

    selectedExercises.value.forEach((exercise) => {
      const config = ensureConfig(exercise.id)
      exerciseStore.addToPlan(exercise, {
        sets: config.sets,
        reps: config.reps,
        duration_seconds: config.durationSeconds,
        difficulty: config.difficulty,
        rom_min_degrees: config.romMinDegrees,
        rom_max_degrees: config.romMaxDegrees,
        special_instructions: config.specialInstructions || null,
      })
      appendLog(`Prepared ${exercise.name}`)
    })

    const result = await exerciseStore.submitPlan(
      selectedPatient.value.id,
      authStore.therapistProfile.id,
      planForm.startDate,
      planForm.endDate,
      planForm.name,
    )

    if (!result.success) {
      throw new Error(result.error || exerciseStore.error || 'Unable to save the plan. Please try again.')
    }

    createdPlanId.value = result.plan.id
    appendLog('Created the exercise plan and assigned exercises')
    if (result.notificationCreated) {
      appendLog('Created the patient notification')
    } else {
      toast.info('Plan saved, but the patient could not be notified.')
    }
    currentStep.value = 3
  } catch (error) {
    assignmentError.value = (error instanceof Error && error.message) || 'Failed to create exercise plan.'
    appendLog(`Create plan failed: ${assignmentError.value}`)
  } finally {
    isCreating.value = false
  }
}

function resetForm() {
  currentStep.value = 0
  selectedPatient.value = null
  selectedExercises.value = []
  assignmentError.value = ''
  assignmentLog.value = []
  createdPlanId.value = ''
  planForm.name = ''
  planForm.startDate = isoDate(new Date())
  planForm.endDate = isoDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
  Object.keys(exerciseConfig).forEach((key) => delete exerciseConfig[key])
  exerciseStore.clearPlan()
}

onInitialLoad(async () => {
  planForm.startDate = isoDate(new Date())
  planForm.endDate = isoDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
  await initialize()
})
</script>

<style scoped>

.page {
  display: flex;
  flex-direction: column;
  --page-gap: var(--spacing-5);
  gap: var(--page-gap);
}

.section-copy,
.state-copy,
.patient-email,
.patient-meta,
.exercise-desc {
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

.step-indicator {
  display: flex;
  align-items: center;
  justify-content: space-evenly;
  gap: var(--spacing-3);
  flex-wrap: wrap;
}

.step-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}

.step-number {
  width: 30px;
  height: 30px;
  font-size: 14px;
  border-radius: 50%;
  background: var(--bg-hover);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
}

.step-number.active {
  box-shadow:0 0 0 4px var(--primary-light);
  background: var(--color-primary-solid);
  color: white;
}

.step-number.complete {
  background: var(--status-active-bg);
  color: var(--status-active-text);
}

.step-label {
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--text-muted);
}

.step-label.active {
  color: var(--text-primary);
}

.section-header {
  margin-bottom: var(--spacing-4);
}

.state-card,
.empty-state {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  align-items: flex-start;
}

.state-title {
  color: var(--text-primary);
  font-size: var(--font-size-lg);
  font-weight: 700;
}

.search-input {
  position: relative;
  width: 100%;
}

.search-icon {
  position: absolute;
  left: var(--spacing-3);
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.search-input input {
  width: 100%;
  height: 44px;
  padding: 0 var(--spacing-3) 0 calc(var(--spacing-3) * 2 + 16px);
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  outline: none;
}

.patient-grid,
.exercise-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
  gap: var(--spacing-3);
  margin-top: var(--spacing-4);
}

.patient-card,
.exercise-card,
.exercise-config-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
}

.patient-card {
  display: flex;
  gap: var(--spacing-3);
  padding: var(--spacing-4);
  cursor: pointer;
  text-align: left;
}

.patient-card.selected,
.exercise-card.selected {
  border-color: var(--primary);
  background: var(--primary-light);
}

.patient-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--primary-light);
  color: var(--primary-text);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: var(--font-size-sm);
  flex-shrink: 0;
}

.patient-info,
.exercise-info {
  min-width: 0;
}

.patient-name,
.exercise-name,
.exercise-config-title,
.message-title {
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.selection-note,
.selected-summary,
.message-box {
  margin-top: var(--spacing-4);
  padding: var(--spacing-4);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg-hover);
}

.selection-note.warning {
  border-color: var(--warning);
  background: rgba(245, 158, 11, 0.12);
}

.filters-row,
.form-grid,
.form-grid-small {
  display: grid;
  gap: var(--spacing-6);
}

.filters-row {
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}

.form-grid {
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  margin-bottom: var(--spacing-6);
}

.form-grid-small {
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
}

.filter-group,
.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.filter-label,
.form-label {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--text-primary);
}

.form-input,
.form-textarea {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  font-family: inherit;
  outline: none;
}

.form-input {
  height: 44px;
  padding: 0 var(--spacing-3);
}

.form-textarea {
  padding: var(--spacing-3);
  resize: vertical;
}

.exercise-card {
  padding: var(--spacing-4);
}

.exercise-header,
.config-header {
  display: flex;
  gap: var(--spacing-3);
  justify-content: space-between;
}

.exercise-badges {
  display: flex;
  gap: var(--spacing-2);
  margin-top: var(--spacing-3);
}

.selected-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-2);
  margin-top: var(--spacing-2);
}

.selected-tag {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-2);
  padding: var(--spacing-2) var(--spacing-3);
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.tag-remove {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
}

.exercise-config-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-6);
}

.exercise-config-card {
  padding: var(--spacing-4);
}

.instructions-group {
  margin-top: var(--spacing-3);
}

.message-box.info {
  background: rgba(59, 130, 246, 0.08);
  border-color: rgba(59, 130, 246, 0.3);
}

.message-box.error {
  background: rgba(239, 68, 68, 0.08);
  border-color: rgba(239, 68, 68, 0.3);
  color: var(--status-danger-text);
}

.log-list {
  margin: var(--spacing-2) 0 0 var(--spacing-4);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
}

.step-actions,
.success-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--spacing-2);
  margin-top: var(--spacing-4);
}

.success-state {
  text-align: center;
  padding: var(--spacing-8) var(--spacing-4);
}

.success-icon {
  width: 80px;
  height: 80px;
  border-radius: var(--radius-lg);
  background: var(--status-active-bg);
  color: var(--success);
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto var(--spacing-4);
}

.success-details {
  margin-top: var(--spacing-3);
}

@media (max-width: 768px) {
  .patient-grid,
  .exercise-grid,
  .filters-row,
  .form-grid,
  .form-grid-small {
    grid-template-columns: 1fr;
  }
}
summary { cursor: pointer; text-align: left; color: var(--primary-text); }
.log-list { text-align: left; overflow-wrap: anywhere; }
.patient-info, .exercise-info { overflow-wrap: anywhere; }
.patient-card:hover, .exercise-card:hover { border-color: var(--primary); }
.search-input input:focus, .form-input:focus, .form-textarea:focus {
  border-color: var(--border-focus);
  box-shadow: 0 0 0 3px var(--primary-light);
}
.step-item:not(:last-child)::after {
  content: "";
  width: clamp(16px, 4vw, 72px);
  margin-left: var(--spacing-2);
  border-top: 1px solid var(--border);
}
@media (max-width: 880px) {
  .step-item:not(:last-child)::after { display: none; }
  .step-indicator { justify-content: flex-start; gap: var(--spacing-2); }
  .step-item:not([aria-current]) .step-label { display: none; }
  .tag-remove { min-width: 44px; min-height: 44px; justify-content: center; }
  .step-actions, .success-actions { flex-wrap: wrap; }
  .step-actions > *, .success-actions > * { flex: 1 1 auto; }
}
@media (max-width: 380px) {
  .step-item:not([aria-current]) { display: none; }
}

.step-item[aria-current] .step-label {font-weight:700;color:var(--primary-text)}
.patient-card.selected,.exercise-card.selected{box-shadow:inset 0 0 0 1px var(--primary-text)}
.patient-card{align-items:center}
.patient-card.selected .patient-avatar{background:var(--color-primary-solid);color:white}
@media(max-width:600px){.step-panel{padding-inline:12px}.step-label{font-size:13px}}

</style>
