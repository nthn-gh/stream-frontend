<template>
  <div class="page">
    <PageHeader
      :title="patient?.name || 'Patient Profile'"
      subtitle="View real plans, sessions, progress, and clinical notes from Supabase."
      back-to="/patients"
    >
      <template #actions>
        <AppButton variant="secondary" @click="openNoteModal">Add Clinical Note</AppButton>
        <AppButton v-if="managedPatient" variant="primary" @click="isAssignmentOpen = true">Assign exercise</AppButton>
      </template>
    </PageHeader>

    <AppCard v-if="isLoading" class="state-card dash-card">
      <p class="state-text">Loading patient details...</p>
    </AppCard>

    <AppCard v-else-if="loadError" class="state-card dash-card">
      <p class="state-title">Unable to load this patient</p>
      <p class="state-text">{{ loadError }}</p>
      <AppButton variant="secondary" @click="loadPatientDetail">Retry</AppButton>
    </AppCard>

    <template v-else-if="patient">
      <AppCard class="dash-card">
        <div class="profile-header">
          <div class="profile-avatar">{{ getInitials(patient.name) }}</div>

          <div class="profile-copy">
            <h2 class="h2">{{ patient.name }}</h2>
            <p class="profile-meta">{{ patient.email }}</p>
            <div class="badge-row">
              <AppBadge :variant="patient.status === 'active' ? 'success' : patient.status === 'needs_attention' ? 'warning' : 'neutral'">
                {{ formatStatus(patient.status || 'inactive') }}
              </AppBadge>
              <AppBadge variant="info">{{ patient.condition || 'No condition recorded' }}</AppBadge>
            </div>
          </div>

          <div v-if="PATIENT_STATS_SHOWN" class="stats-grid">
            <!-- No "Adherence" (plans store no frequency). Sessions and the average are hidden until
                 the patient_stats view exists: the stored columns are stale (composables/patientStats.ts). -->
            <div class="stat-card">
              <div class="stat-label">Sessions</div>
              <div class="stat-value">{{ countText(patient.total_sessions) }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Average Score</div>
              <div class="stat-value">{{ percentText(patient.avg_accuracy) }}</div>
            </div>
          </div>
        </div>
      </AppCard>

      <div class="tabs">
        <button v-for="tab in tabs" :key="tab.id" class="tab-button" :class="{ 'tab-button--active': activeTab === tab.id }" @click="activeTab = tab.id">
          {{ tab.label }}
        </button>
      </div>

      <div v-if="activeTab === 'overview'" class="overview-grid">
        <AppCard class="dash-card">
          <h3 class="h4">Patient Snapshot</h3>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">Age</span>
              <span class="detail-value">{{ patient.age ?? 'N/A' }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Stroke Type</span>
              <span v-if="strokeTypeCode" class="detail-value stroke-type-value">
                {{ strokeTypeCode === 'other' ? `Other: ${patient.stroke_type_other}` : strokeTypeLabels[strokeTypeCode] }}
              </span>
              <template v-else-if="patient.stroke_type?.trim()">
                <span class="detail-value stroke-type-value">{{ patient.stroke_type }}</span>
                <span class="profile-meta">Recorded at registration</span>
              </template>
              <span v-else class="detail-value">Not recorded</span>
              <AppButton
                v-if="editableStrokeTypePatient"
                class="stroke-type-edit"
                variant="secondary"
                @click="openStrokeTypeModal"
              >
                Edit stroke type
              </AppButton>
            </div>
            <div class="detail-item">
              <span class="detail-label">Enrolled</span>
              <span class="detail-value">{{ formatDate(patient.enrolled_date) }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Last Session</span>
              <span class="detail-value">{{ formatDate(patient.last_session) }}</span>
            </div>
          </div>
        </AppCard>

        <AppCard class="dash-card">
          <div class="card-header">
            <div>
              <h3 class="h4">ROM Progress</h3>
              <p class="card-copy">Based on `progress_metrics.rom_degrees`.</p>
            </div>
          </div>
          <div v-if="romChartData.labels.length" class="chart-wrap">
            <Line :data="romChartData" :options="lineChartOptions" />
          </div>
          <div v-else class="empty-card">No ROM metrics recorded yet.</div>
        </AppCard>

        <AppCard class="dash-card">
          <div class="card-header">
            <div>
              <h3 class="h4">Recent Session Accuracy</h3>
              <p class="card-copy">Pulled from recorded sessions.</p>
            </div>
          </div>
          <div v-if="accuracyChartData.labels.length" class="chart-wrap">
            <Bar :data="accuracyChartData" :options="barChartOptions" />
          </div>
          <div v-else class="empty-card">No session accuracy data recorded yet.</div>
        </AppCard>

        <AppCard class="dash-card">
          <h3 class="h4">Active Plan Exercises</h3>
          <div v-if="activePlanExercises.length" class="list-stack">
            <article v-for="exercise in activePlanExercises" :key="exercise.planExerciseId" class="list-card">
              <div class="list-card-head">
                <div>
                  <h4 class="list-title">{{ exercise.name }}</h4>
                  <p class="list-meta">
                    {{ exercise.sets }} sets x {{ exercise.reps }} reps · {{ formatDuration(exercise.duration_seconds) }}
                  </p>
                  <p class="list-meta">ROM: {{ formatRom(exercise.rom_min_degrees, exercise.rom_max_degrees) }}</p>
                  <p class="list-meta">Plan: {{ exercise.planName }}</p>
                  <p v-if="exercise.special_instructions" class="list-copy">{{ exercise.special_instructions }}</p>
                </div>
                <AppBadge :variant="exercise.planStatus === 'completed' ? 'info' : 'success'">
                  {{ formatStatus(exercise.planStatus) }}
                </AppBadge>
              </div>
            </article>
          </div>
          <div v-else class="empty-card">No active exercises assigned.</div>
        </AppCard>
      </div>

      <AppCard v-if="activeTab === 'sessions'" class="dash-card">
        <div class="card-header">
          <div>
            <h3 class="h4">Session History</h3>
            <p class="card-copy">Loaded from `sessions` and `session_logs`.</p>
          </div>
        </div>

        <div v-if="patientSessions.length" class="list-stack">
          <article v-for="session in patientSessions" :key="session.id" class="session-card">
            <div class="session-header">
              <div>
                <h4 class="list-title">{{ session.exercise?.name || 'Session' }}</h4>
                <p class="list-meta">
                  {{ formatDate(sessionDisplayDate(session)) }} · {{ formatStatus(session.status || 'completed') }} ·
                  {{ formatDuration(session.duration_seconds ?? 0) }}
                </p>
                <p class="list-meta">
                  Reps {{ session.reps_completed ?? 0 }} · Accuracy {{ formatPercent(sessionAccuracy(session)) }}
                </p>
                <p v-if="session.started_at || session.completed_at" class="list-meta">
                  {{ formatDateTime(session.started_at) }} to {{ formatDateTime(session.completed_at) }}
                </p>
                <p v-if="session.notes" class="list-copy">{{ session.notes }}</p>
              </div>
              <AppBadge :variant="session.status === 'completed' ? 'success' : session.status === 'paused' ? 'warning' : 'info'">
                {{ formatStatus(session.status || 'completed') }}
              </AppBadge>
            </div>

            <div v-if="session.session_logs?.length" class="log-list">
              <div v-for="log in session.session_logs" :key="log.id" class="log-row">
                <div>
                  <div class="log-title">{{ log.exercise?.name || session.exercise?.name || 'Exercise log' }}</div>
                  <div class="log-meta">
                    Reps {{ log.reps_completed ?? 0 }} · Accuracy {{ formatPercent(log.accuracy_score) }} · ROM {{ formatDecimal(log.range_of_motion) }} deg
                  </div>
                </div>
                <div class="log-note">{{ log.notes || 'No log notes' }}</div>
              </div>
            </div>
          </article>
        </div>
        <div v-else class="empty-card">No sessions recorded for this patient yet.</div>
      </AppCard>

      <AppCard v-if="activeTab === 'progress'" class="dash-card">
        <div class="card-header">
          <div>
            <h3 class="h4">Progress Metrics</h3>
            <p class="card-copy">Tracked from `progress_metrics`.</p>
          </div>
        </div>

        <div v-if="progressChartData.labels.length" class="chart-wrap chart-wrap--tall">
          <Line :data="progressChartData" :options="lineChartOptions" />
        </div>

        <div v-if="patientProgress.length" class="metrics-table">
          <div class="metrics-row metrics-row--header">
            <span>Date</span>
            <span>ROM</span>
            <span>Strength</span>
            <span>Balance</span>
          </div>
          <div v-for="metric in orderedProgress" :key="metric.id" class="metrics-row">
            <span>{{ formatDate(metric.date) }}</span>
            <span>{{ metric.rom_degrees ?? 0 }} deg</span>
            <span>{{ metric.strength_score ?? 0 }}</span>
            <span>{{ metric.balance_score ?? 0 }}</span>
          </div>
        </div>
        <div v-else class="empty-card">No progress metrics recorded yet.</div>
      </AppCard>

      <AppCard v-if="activeTab === 'notes'" class="dash-card">
        <div class="card-header">
          <div>
            <h3 class="h4">Clinical Notes</h3>
            <p class="card-copy">Therapist-authored entries saved to `session_notes`.</p>
          </div>
          <AppButton variant="primary" @click="openNoteModal">Add Clinical Note</AppButton>
        </div>

        <div v-if="patientNotes.length" class="list-stack">
          <article v-for="note in patientNotes" :key="note.id" class="list-card">
            <div class="list-card-head">
              <div>
                <h4 class="list-title">{{ (note as { therapist?: { name?: string } | null }).therapist?.name || 'Therapist' }}</h4>
                <p class="list-meta">{{ formatDateTime(note.created_at) }}</p>
                <p v-if="note.session_id" class="list-meta">Linked session: {{ note.session_id }}</p>
              </div>
            </div>
            <p class="list-copy">{{ note.note }}</p>
          </article>
        </div>
        <div v-else class="empty-card">No clinical notes have been added yet.</div>
      </AppCard>

      <AppCard v-if="activeTab === 'plans'" class="dash-card">
        <div class="card-header">
          <div>
            <h3 class="h4">Exercise Plans</h3>
            <p class="card-copy">Real plan metadata with ROM-aware plan exercise configuration.</p>
          </div>
          <AppButton v-if="managedPatient" variant="primary" @click="isAssignmentOpen = true">Assign exercise</AppButton>
        </div>

        <div v-if="exercisePlans.length" class="list-stack">
          <article v-for="plan in exercisePlans" :key="plan.id" class="list-card">
            <div class="list-card-head">
              <div>
                <h4 class="list-title">{{ plan.name }}</h4>
                <p class="list-meta">{{ formatDate(plan.start_date) }} to {{ formatDate(plan.end_date) }}</p>
              </div>
              <AppBadge :variant="plan.status === 'completed' ? 'info' : plan.status === 'draft' ? 'warning' : 'success'">
                {{ formatStatus(plan.status || 'active') }}
              </AppBadge>
            </div>

            <div v-if="plan.plan_exercises.length" class="plan-list">
              <div v-for="entry in orderedPlanExercises(plan.plan_exercises)" :key="entry.id" class="plan-row">
                <ExerciseDemoThumb :url="entry.exercise?.demo_url" :name="entry.exercise?.name || 'Exercise'" />
                <div>
                  <div class="log-title">{{ entry.exercise?.name || 'Exercise' }}</div>
                  <div class="log-meta">
                    {{ entry.sets ?? 0 }} sets x {{ entry.reps ?? 0 }} reps · {{ formatDuration(entry.duration_seconds ?? (entry.duration_minutes ?? 0) * 60) }}
                  </div>
                  <div class="log-meta">ROM: {{ formatRom(entry.rom_min_degrees, entry.rom_max_degrees) }}</div>
                  <div class="log-meta">Difficulty: {{ formatStatus(entry.difficulty || entry.exercise?.difficulty || 'medium') }}</div>
                  <p v-if="entry.special_instructions" class="list-copy">{{ entry.special_instructions }}</p>
                </div>
              </div>
            </div>
            <div v-else class="empty-card">This plan has no exercises yet.</div>
          </article>
        </div>
        <div v-else class="empty-card">No plans assigned to this patient yet.</div>
      </AppCard>
    </template>

    <AssignPlanExerciseModal
      v-if="managedPatient?.therapist_id"
      v-model="isAssignmentOpen"
      :patient-id="managedPatient.id"
      :therapist-id="managedPatient.therapist_id"
      @assigned="exerciseStore.fetchPatientPlans(patientId)"
      @create-plan="openPlanWizard"
    />

    <AppModal
      v-model="isStrokeTypeModalOpen"
      title="Edit stroke type"
      size="sm"
      :closable="!isSavingStrokeType"
    >
      <form :id="strokeTypeFormId" :aria-busy="isSavingStrokeType" @submit.prevent="saveStrokeType">
        <StrokeTypeFields
          ref="strokeTypeFields"
          v-model:code="strokeTypeForm.code"
          v-model:other="strokeTypeForm.other"
          :code-error="strokeTypeErrors.code"
          :other-error="strokeTypeErrors.other"
          :disabled="isSavingStrokeType"
        />
      </form>
      <p v-if="strokeTypeSaveError" class="status-message status-message--error stroke-type-save-error" role="alert">
        {{ strokeTypeSaveError }}
      </p>
      <template #footer>
        <AppButton variant="secondary" :disabled="isSavingStrokeType" @click="isStrokeTypeModalOpen = false">
          Cancel
        </AppButton>
        <AppButton type="submit" :form="strokeTypeFormId" :loading="isSavingStrokeType">
          {{ isSavingStrokeType ? 'Saving…' : 'Save stroke type' }}
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      v-model="isNoteModalOpen"
      class="dash-modal"
      title="Add Clinical Note"
      :closable="!isSavingNote"
    >
      <p class="card-copy">Save a therapist note directly to `session_notes`.</p>
      <div class="form-group">
        <label class="form-label" for="note-session">Link to session (optional)</label>
        <select id="note-session" v-model="noteForm.sessionId" class="sl-select">
          <option value="">No linked session</option>
          <option v-for="session in patientSessions" :key="session.id" :value="session.id">
            {{ formatDate(sessionDisplayDate(session)) }} · {{ session.exercise?.name || 'Session' }}
          </option>
        </select>
      </div>

      <div class="form-group">
        <label class="form-label" for="note-body">Clinical note</label>
        <textarea id="note-body" v-model.trim="noteForm.note" class="form-textarea" rows="6"></textarea>
      </div>

      <p v-if="noteError" class="status-message status-message--error">{{ noteError }}</p>
      <template #footer>
        <AppButton variant="secondary" :disabled="isSavingNote" @click="closeNoteModal">Cancel</AppButton>
        <AppButton variant="primary" :disabled="isSavingNote" @click="saveNote">
          {{ isSavingNote ? 'Saving...' : 'Save Note' }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
import { Bar, Line } from 'vue-chartjs'
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { computed, onMounted, reactive, ref, useId, useTemplateRef, watch } from 'vue'
import { PATIENT_STATS_SHOWN, countText, percentText } from '@/composables/patientStats'
import { useRoute, useRouter } from 'vue-router'
import AssignPlanExerciseModal from '@/components/modals/AssignPlanExerciseModal.vue'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppCard from '@/components/shared/AppCard.vue'
import ExerciseDemoThumb from '@/components/shared/ExerciseDemoThumb.vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppModal from '@/components/shared/AppModal.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import StrokeTypeFields, {
  getStrokeTypeErrors,
  isStrokeTypeCode,
  strokeTypeLabels,
  type StrokeTypeSelection,
} from '@/components/shared/StrokeTypeFields.vue'
import { useExerciseStore } from '@/stores/exerciseStore'
import { usePatientStore } from '@/stores/patientStore'
import { useAuthStore } from '@/stores/authStore'
import { resolveToken } from '@/services/designTokens'
import type { PlanExerciseWithExercise, SessionWithExercise } from '@/types'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Legend, Tooltip, Filler)

const route = useRoute()
const router = useRouter()
const patientStore = usePatientStore()
const exerciseStore = useExerciseStore()
const authStore = useAuthStore()

const patientId = String(route.params.id)
const activeTab = ref<'overview' | 'sessions' | 'progress' | 'notes' | 'plans'>('overview')
const isLoading = ref(true)
const loadError = ref('')
const isNoteModalOpen = ref(false)
const isSavingNote = ref(false)
const noteError = ref('')
const isAssignmentOpen = ref(false)
const isStrokeTypeModalOpen = ref(false)
const isSavingStrokeType = ref(false)
const strokeTypeSaveError = ref('')
const strokeTypeFormId = useId()
const strokeTypeFields = useTemplateRef<InstanceType<typeof StrokeTypeFields>>('strokeTypeFields')
const strokeTypeForm = reactive({ code: '' as StrokeTypeSelection, other: '' })
const strokeTypeErrors = ref({ code: '', other: '' })

const noteForm = reactive({
  note: '',
  sessionId: '',
})

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'sessions', label: 'Sessions' },
  { id: 'progress', label: 'Progress' },
  { id: 'notes', label: 'Clinical Notes' },
  { id: 'plans', label: 'Exercise Plans' },
] as const

const patient = computed(() => patientStore.selectedPatient)
const strokeTypeCode = computed(() => {
  const code = patient.value?.stroke_type_code ?? null
  return isStrokeTypeCode(code) ? code : null
})
const editableStrokeTypePatient = computed(() => {
  const record = patient.value
  return record && record.id === route.params.id && authStore.therapistAccess === 'active'
    && record.therapist_id === authStore.therapistProfile?.id ? record : null
})
const managedPatient = editableStrokeTypePatient
const patientSessions = computed(() => patientStore.patientSessions)
const patientProgress = computed(() => patientStore.patientProgress)
const patientNotes = computed(() => patientStore.patientNotes)
const exercisePlans = computed(() => exerciseStore.exercisePlans)

const orderedProgress = computed(() => [...patientProgress.value].reverse())

const activePlanExercises = computed(() => {
  return exercisePlans.value
    .filter((plan) => (plan.status ?? 'active') === 'active')
    .flatMap((plan) =>
      plan.plan_exercises.map((entry) => ({
        duration_seconds: entry.duration_seconds ?? (entry.duration_minutes ?? 0) * 60,
        name: entry.exercise?.name || 'Exercise',
        planExerciseId: entry.id,
        planName: plan.name,
        planStatus: plan.status ?? 'active',
        reps: entry.reps ?? 0,
        rom_max_degrees: entry.rom_max_degrees,
        rom_min_degrees: entry.rom_min_degrees,
        sets: entry.sets ?? 0,
        special_instructions: entry.special_instructions,
      })),
    )
})

const romChartData = computed(() => ({
  labels: orderedProgress.value.map((metric) => formatShortDate(metric.date)),
  datasets: [
    {
      label: 'ROM Degrees',
      data: orderedProgress.value.map((metric) => metric.rom_degrees ?? 0),
      borderColor: resolveToken('--info-dark', '#2563eb'),
      backgroundColor: 'rgba(37, 99, 235, 0.12)',
      tension: 0.3,
      fill: true,
    },
  ],
}))

// Accuracy now comes from session_logs.accuracy_score (patientStore's
// fetchPatientSessions joins session_logs onto each session), not the
// legacy sessions.accuracy_percent column, which the current app never
// writes -- reading it here always rendered a flat zero bar. A session
// can have multiple logged sets; average their scores for one bar per
// session, skipping sessions with no logged accuracy yet.
const accuracyChartData = computed(() => {
  const recentSessions = [...patientSessions.value].slice(0, 6).reverse()
  return {
    labels: recentSessions.map((session) => formatShortDate(sessionDisplayDate(session))),
    datasets: [
      {
        label: 'Accuracy %',
        data: recentSessions.map((session) => {
          const scores = (session.session_logs ?? [])
            .map((log) => log.accuracy_score)
            .filter((score): score is number => score !== null && score !== undefined)
          if (!scores.length) return 0
          return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
        }),
        backgroundColor: resolveToken('--teal', '#14b8a6'),
        borderRadius: 10,
      },
    ],
  }
})

const progressChartData = computed(() => ({
  labels: orderedProgress.value.map((metric) => formatShortDate(metric.date)),
  datasets: [
    {
      label: 'ROM',
      data: orderedProgress.value.map((metric) => metric.rom_degrees ?? 0),
      borderColor: resolveToken('--info-dark', '#2563eb'),
      backgroundColor: 'rgba(37, 99, 235, 0.08)',
      tension: 0.3,
    },
    {
      label: 'Strength',
      data: orderedProgress.value.map((metric) => metric.strength_score ?? 0),
      borderColor: resolveToken('--orange', '#f97316'),
      backgroundColor: 'rgba(249, 115, 22, 0.08)',
      tension: 0.3,
    },
    {
      label: 'Balance',
      data: orderedProgress.value.map((metric) => metric.balance_score ?? 0),
      borderColor: resolveToken('--teal', '#14b8a6'),
      backgroundColor: 'rgba(20, 184, 166, 0.08)',
      tension: 0.3,
    },
  ],
}))

const lineChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'bottom' as const,
    },
  },
}

const barChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'bottom' as const,
    },
  },
  scales: {
    y: {
      min: 0,
      max: 100,
    },
  },
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function formatStatus(value: string) {
  return value
    .split('_')
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(' ')
}

// sessions.date was a pre-cutover column, dropped 2026-09-15 (never
// written by any code since the 2026-09-06 session_logs rewrite --
// see the migration file for why). started_at/completed_at are the
// real timestamps for post-cutover sessions; created_at is the last
// resort for a row that was created but never actually started.
function sessionDisplayDate(session: Pick<SessionWithExercise, 'started_at' | 'completed_at' | 'created_at'>) {
  return session.started_at ?? session.completed_at ?? session.created_at
}

function formatDate(value?: string | null) {
  if (!value) {
    return 'N/A'
  }

  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatShortDate(value?: string | null) {
  if (!value) {
    return 'N/A'
  }

  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

function formatDateTime(value?: string | null) {
  if (!value) {
    return 'N/A'
  }

  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatDuration(totalSeconds: number) {
  if (!totalSeconds) {
    return '0 sec'
  }

  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (!minutes) {
    return `${seconds} sec`
  }

  if (!seconds) {
    return `${minutes} min`
  }

  return `${minutes} min ${seconds} sec`
}

function formatPercent(value?: number | string | null) {
  return `${Math.round(Number(value ?? 0))}%`
}

// Same session_logs-average approach as accuracyChartData above -- the
// legacy sessions.accuracy_percent column this summary line used to
// read is never written by the current app.
function sessionAccuracy(session: SessionWithExercise) {
  const scores = (session.session_logs ?? [])
    .map((log) => log.accuracy_score)
    .filter((score): score is number => score !== null && score !== undefined)
  if (!scores.length) return 0
  return scores.reduce((sum, score) => sum + score, 0) / scores.length
}

function formatDecimal(value?: number | string | null) {
  return Number(value ?? 0).toFixed(1)
}

function formatRom(min?: number | null, max?: number | null) {
  if (min == null && max == null) {
    return 'Not specified'
  }

  if (min != null && max != null) {
    return `${min} to ${max} deg`
  }

  if (min != null) {
    return `Min ${min} deg`
  }

  return `Max ${max} deg`
}

function orderedPlanExercises(planExercises: PlanExerciseWithExercise[]) {
  return [...planExercises].sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
}

function openPlanWizard() {
  const record = managedPatient.value
  if (!record) return
  isAssignmentOpen.value = false
  void router.push({ path: '/assign-exercise', query: { patientId: record.id } })
}

function openStrokeTypeModal() {
  const record = editableStrokeTypePatient.value
  if (!record || isSavingStrokeType.value) return

  strokeTypeForm.code = strokeTypeCode.value ?? ''
  strokeTypeForm.other = strokeTypeForm.code === 'other' ? record.stroke_type_other ?? '' : ''
  strokeTypeErrors.value = { code: '', other: '' }
  strokeTypeSaveError.value = ''
  isStrokeTypeModalOpen.value = true
}

async function saveStrokeType() {
  const record = editableStrokeTypePatient.value
  if (!record || isSavingStrokeType.value) return

  const { code, other } = strokeTypeForm
  const errors = getStrokeTypeErrors(code, other)
  strokeTypeErrors.value = errors
  strokeTypeSaveError.value = ''
  if (!code || errors.other) {
    await strokeTypeFields.value?.focusInvalid()
    return
  }

  isSavingStrokeType.value = true
  try {
    await patientStore.updateStrokeType(record.id, code, code === 'other' ? other.trim() : null)
    isStrokeTypeModalOpen.value = false
  } catch (error) {
    strokeTypeSaveError.value = error instanceof Error ? error.message : 'Could not save stroke type. Try again.'
  } finally {
    isSavingStrokeType.value = false
  }
}

watch(() => route.params.id, () => {
  isAssignmentOpen.value = false
  isStrokeTypeModalOpen.value = false
})

function openNoteModal() {
  noteError.value = ''
  isNoteModalOpen.value = true
}

function closeNoteModal() {
  if (!isSavingNote.value) {
    isNoteModalOpen.value = false
    noteForm.note = ''
    noteForm.sessionId = ''
    noteError.value = ''
  }
}

async function saveNote() {
  noteError.value = ''

  if (!noteForm.note.trim()) {
    noteError.value = 'Clinical note text is required.'
    return
  }

  isSavingNote.value = true

  try {
    // (the call used to pass the note text where the therapist id belongs, so saving a note could not work)
    const therapistId = useAuthStore().therapistProfile?.id
    if (!therapistId) throw new Error('Your therapist profile is not loaded. Reload the page and try again.')
    const result = await patientStore.addNote(patientId, therapistId, noteForm.note.trim(), noteForm.sessionId || null)

    if (!result.success) {
      throw new Error(result.error ?? 'Unable to save note.')
    }

    closeNoteModal()
  } catch (error: any) {
    noteError.value = error.message || 'Unable to save note.'
  } finally {
    isSavingNote.value = false
  }
}

async function loadPatientDetail() {
  isLoading.value = true
  loadError.value = ''

  try {
    const record = await patientStore.fetchPatientById(patientId)

    if (!record) {
      throw new Error(patientStore.error || 'Patient not found.')
    }

    await Promise.all([
      patientStore.fetchPatientSessions(patientId),
      patientStore.fetchPatientProgress(patientId),
      patientStore.fetchPatientNotes(patientId),
      exerciseStore.fetchPatientPlans(patientId),
    ])

    if (patientStore.error || exerciseStore.error) {
      throw new Error(patientStore.error || exerciseStore.error || 'Unable to load patient details.')
    }
  } catch (error: any) {
    loadError.value = error.message || 'Unable to load patient details.'
  } finally {
    isLoading.value = false
  }
}

onMounted(async () => {
  await loadPatientDetail()
})
</script>

<style scoped>
/* AppCard/AppModal hardcode bg-white/border-slate-200/text-slate-900
   with no dark-mode handling (same gap fixed in DashboardView.vue's
   .dash-card and AdminView.vue's .dash-modal). */
.dash-card {
  background: var(--bg-card);
  border-color: var(--border);
  box-shadow: var(--shadow-card);
}
.dash-modal :deep(.bg-white) {
  background: var(--bg-card);
}
.dash-modal :deep(.border-slate-200) {
  border-color: var(--border);
}
.dash-modal :deep(.text-slate-900) {
  color: var(--text-primary);
}

.page {
  display: flex;
  flex-direction: column;
  /* published so PageHeader can subtract the flex gap from its 32px bottom margin */
  --page-gap: var(--spacing-6);
  gap: var(--page-gap);
}

.card-header,
.list-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.profile-meta,
.card-copy,
.state-text,
.list-meta,
.log-meta,
.empty-card,
.list-copy {
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

.state-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: flex-start;
}

.state-title {
  font-size: var(--font-size-lg);
  font-weight: 700;
  color: var(--text-primary);
}

.profile-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 20px;
  align-items: center;
}

.profile-avatar {
  width: 88px;
  height: 88px;
  border-radius: 24px;
  background: var(--gradient-primary);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-3xl);
  font-weight: 700;
}

.profile-copy {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.badge-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.stat-card {
  min-width: 120px;
  padding: var(--spacing-4) var(--spacing-4);
  border-radius: 16px;
  background: var(--bg-hover);
}

.stat-label {
  color: var(--text-muted);
  font-size: var(--font-size-xs);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.stat-value {
  margin-top: var(--spacing-2);
  color: var(--text-primary);
  font-size: var(--font-size-2xl);
  font-weight: 700;
}

.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tab-button {
  height: 40px;
  padding: 0 16px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-secondary);
  font: inherit;
  font-size: var(--font-size-sm);
  font-weight: 600;
  cursor: pointer;
}

.tab-button--active {
  border-color: var(--primary);
  background: var(--primary-light);
  color: var(--primary);
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--spacing-6);
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: var(--spacing-4);
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: var(--spacing-4) var(--spacing-4);
  border: 1px solid var(--border);
  border-radius: 16px;
}

.detail-label {
  color: var(--text-muted);
  font-size: var(--font-size-xs);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.detail-value,
.list-title,
.log-title {
  color: var(--text-primary);
  font-size: var(--font-size-base);
  font-weight: 700;
}

.stroke-type-value {
  overflow-wrap: anywhere;
}

.stroke-type-edit {
  align-self: flex-start;
  margin-top: var(--spacing-1);
}

.stroke-type-save-error {
  margin-top: var(--spacing-4);
}

.chart-wrap {
  height: 280px;
  margin-top: var(--spacing-4);
}

.chart-wrap--tall {
  height: 320px;
}

.list-stack,
.plan-list,
.log-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: var(--spacing-4);
}

.list-card,
.session-card,
.plan-row,
.log-row {
  padding: var(--spacing-4);
  border-radius: 18px;
  border: 1px solid var(--border);
  background: var(--bg-card);
}

.plan-row {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-4);
}

.plan-row > :last-child {
  min-width: 0;
}

.session-header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}

.log-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(220px, 320px);
  gap: 14px;
  background: var(--bg-hover);
}

.log-note {
  color: var(--text-primary);
  font-size: var(--font-size-sm);
}

.metrics-table {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin-top: var(--spacing-4);
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
}

.metrics-row {
  display: grid;
  grid-template-columns: 1.3fr repeat(4, 1fr);
  gap: 12px;
  padding: var(--spacing-4) var(--spacing-4);
  background: var(--bg-card);
}

.metrics-row--header {
  background: var(--bg-hover);
  color: var(--text-muted);
  font-size: var(--font-size-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.empty-card {
  margin-top: var(--spacing-4);
  padding: var(--spacing-4);
  border: 1px dashed var(--border);
  border-radius: 16px;
  text-align: center;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-label {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--text-primary);
}

.form-input,
.form-textarea {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  color: var(--text-primary);
  font: inherit;
}

.form-input {
  height: 44px;
  padding: 0 var(--spacing-4);
}

.form-textarea {
  padding: var(--spacing-4) var(--spacing-4);
  resize: vertical;
}

.form-input:focus,
.form-textarea:focus {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-light);
}

/* .btn-primary/.btn-secondary/.icon-btn removed: every button in this
   file now renders through AppButton's own primary/secondary variants
   (dark-mode-safe as of the AppButton.vue fix). .modal-overlay,
   .modal-card, .modal-header, .modal-footer, .modal-body, and the
   .modal-enter/.modal-leave transition classes removed: AppModal now
   owns all of that chrome (see .dash-modal override above).
   NOTE: this comment previously ended a class name with an asterisk
   immediately followed by a slash, which is the literal CSS
   comment-close token -- it terminated this comment early and broke
   the production build (Vite/postcss-selector-parser: "Expected a
   pseudo-class or pseudo-element"), silently failing the GitHub Pages
   CI deploy on every push since commit 04d3739. Never write that two-
   character sequence adjacently inside a CSS comment again. */
.status-message {
  padding: var(--spacing-4) var(--spacing-4);
  border-radius: 12px;
  font-size: var(--font-size-sm);
}

.status-message--error {
  background: rgba(239, 68, 68, 0.08);
  color: var(--status-danger-text);
}

@media (max-width: 1080px) {
  .overview-grid,
  .profile-header,
  .stats-grid,
  .detail-grid,
  .log-row,
  .metrics-row {
    grid-template-columns: 1fr;
  }

  .profile-header {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
