<template>
  <div class="page patient-record">
    <PageHeader
      :title="patient?.name || 'Patient Profile'"
      back-to="/patients"
    >
      <template v-if="patient && !isLoading && !loadError" #subtitle>
        <span class="profile-meta">
          <span>{{ patient.email }}</span>
          <AppBadge :variant="patient.status === 'active' ? 'success' : patient.status === 'needs_attention' ? 'warning' : 'neutral'">
            {{ formatStatus(patient.status || 'inactive') }}
          </AppBadge>
          <AppBadge variant="info">{{ patient.condition || 'No condition recorded' }}</AppBadge>
        </span>
      </template>
      <template #actions>
        <AppButton v-if="managedPatient" variant="secondary" @click="openNoteModal">Add Clinical Note</AppButton>
        <AppButton v-if="managedPatient" variant="primary" @click="isAssignmentOpen = true">Assign exercise</AppButton>
      </template>
    </PageHeader>

    <AppCard v-if="isLoading" class="state-card">
      <p class="state-text">Loading patient details...</p>
    </AppCard>

    <AppCard v-else-if="loadError" class="state-card">
      <p class="state-title">Unable to load this patient</p>
      <p class="state-text">{{ loadError }}</p>
      <AppButton variant="secondary" @click="loadPatientDetail">Retry</AppButton>
    </AppCard>

    <template v-else-if="patient">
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

      <nav class="patient-nav" aria-label="Patient record">
        <button v-for="tab in tabs" :key="tab.id" :aria-pressed="activeTab === tab.id" @click="activeTab = tab.id">
          <AppIcon :icon="tab.icon" size="sm" />
          {{ tab.label }}
        </button>
      </nav>

      <div v-if="activeTab === 'overview'" class="overview-grid">
        <AppCard class="snapshot">
          <div class="section-head">
            <h2 class="h4">Patient Snapshot</h2>
            <AppButton v-if="managedPatient" variant="secondary" @click="openStrokeTypeModal">Edit stroke type</AppButton>
          </div>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">Age</span>
              <span class="detail-value">{{ patient.age ?? 'N/A' }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Stroke Type</span>
              <span v-if="strokeTypeCode" class="detail-value">
                {{ strokeTypeCode === 'other' ? `Other: ${patient.stroke_type_other}` : strokeTypeLabels[strokeTypeCode] }}
              </span>
              <template v-else-if="patient.stroke_type?.trim()">
                <span class="detail-value">{{ patient.stroke_type }}</span>
                <span class="list-meta">Recorded at registration</span>
              </template>
              <span v-else class="detail-value">Not recorded</span>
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

        <AppCard class="trend">
          <h2 class="h4">ROM Progress</h2>
          <p class="card-copy">Range of motion in degrees per completed session.</p>
          <div v-if="hasRomData" class="chart-wrap">
            <Line aria-label="Range of motion in degrees per completed session" :data="romChartData" :options="romChartOptions" />
          </div>
          <div v-else class="empty-card">No range of motion recorded yet.</div>
        </AppCard>

        <AppCard class="trend">
          <h2 class="h4">Recent Session Scores</h2>
          <p class="card-copy">Share of target reps completed in the last 6 finished sessions.</p>
          <div v-if="hasScoreData" class="chart-wrap">
            <Bar aria-label="Percentage of target reps completed in the last six sessions" :data="scoreChartData" :options="barChartOptions" />
          </div>
          <div v-else class="empty-card">No completed sessions with a score yet.</div>
        </AppCard>

        <AppCard class="active-plan">
          <h2 class="h4">Active Plan Exercises</h2>
          <div v-if="activePlanExercises.length">
            <article v-for="exercise in activePlanExercises" :key="exercise.planExerciseId" class="exercise-row">
              <div class="exercise-name">
                <h3>{{ exercise.name }}</h3>
                <p class="list-meta">{{ exercise.planName }}</p>
              </div>
              <div><span class="detail-label">Repetitions</span>{{ exercise.sets }} sets x {{ exercise.reps }} reps</div>
              <div><span class="detail-label">Duration</span>{{ formatDuration(exercise.duration_seconds) }}</div>
              <div><span class="detail-label">ROM</span>{{ formatRom(exercise.rom_min_degrees, exercise.rom_max_degrees) }}</div>
              <div>
                <AppBadge :variant="exercise.planStatus === 'completed' ? 'info' : 'success'">
                  {{ formatStatus(exercise.planStatus) }}
                </AppBadge>
              </div>
              <p v-if="exercise.special_instructions" class="instructions">{{ exercise.special_instructions }}</p>
            </article>
          </div>
          <div v-else class="empty-card">No active exercises assigned.</div>
        </AppCard>
      </div>

      <AppCard v-if="activeTab === 'sessions'">
        <p v-if="replayListError" class="status-message status-message--error" role="alert">
          {{ replayListError }} <AppButton variant="secondary" @click="loadReplayIds">{{ replayListError === REPLAY_CONTENT.videoListFailed ? REPLAY_CONTENT.retryVideoList : REPLAY_CONTENT.retryList }}</AppButton>
        </p>
        <SessionHistoryTable :rows="historyRows" :replay-ids="replayIds" :video-ids="videoIds" @open-replay="openReplay" />
        <ProgressMeasureNote />
      </AppCard>

      <AppCard v-if="activeTab === 'progress'">
        <PatientProgressCharts :rows="historyRows" />
        <ProgressMeasureNote />
      </AppCard>

      <AppCard v-if="activeTab === 'notes'">
        <h2 class="h4">Clinical Notes</h2>
        <div v-if="patientNotes.length">
          <article v-for="note in patientNotes" :key="note.id" class="note-row">
            <div>
              <h3>{{ (note as { therapist?: { name?: string } | null }).therapist?.name || 'Therapist' }}</h3>
              <time class="list-meta" :datetime="note.created_at || undefined">{{ formatDateTime(note.created_at) }}</time>
            </div>
            <div>
              <p v-if="note.session_id" class="linked-session">Linked session · {{ sessionLabel(note.session_id) }}</p>
              <p class="note-body">{{ note.note }}</p>
            </div>
          </article>
        </div>
        <div v-else class="empty-card">No clinical notes have been added yet.</div>
      </AppCard>

      <AppCard v-if="activeTab === 'plans'">
        <h2 class="h4">Exercise Plans</h2>
        <div v-if="exercisePlans.length">
          <article v-for="plan in exercisePlans" :key="plan.id" class="plan">
            <div class="section-head">
              <div>
                <h3>{{ plan.name }}</h3>
                <p class="list-meta">{{ formatDate(plan.start_date) }} to {{ formatDate(plan.end_date) }}</p>
              </div>
              <AppBadge :variant="plan.status === 'completed' ? 'info' : plan.status === 'draft' ? 'warning' : 'success'">
                {{ formatStatus(plan.status || 'active') }}
              </AppBadge>
            </div>

            <div v-if="plan.plan_exercises.length">
              <div v-for="entry in orderedPlanExercises(plan.plan_exercises)" :key="entry.id" class="plan-row exercise-row">
                <div class="exercise-name demo">
                  <ExerciseDemoThumb :url="entry.exercise?.demo_url" :name="entry.exercise?.name || 'Exercise'" />
                  <h4>{{ entry.exercise?.name || 'Exercise' }}</h4>
                </div>
                <div><span class="detail-label">Repetitions</span>{{ entry.sets ?? 0 }} sets x {{ entry.reps ?? 0 }} reps</div>
                <div>
                  <span class="detail-label">Duration</span>
                  {{ formatDuration(entry.duration_seconds ?? (entry.duration_minutes ?? 0) * 60) }}
                </div>
                <div><span class="detail-label">ROM</span>{{ formatRom(entry.rom_min_degrees, entry.rom_max_degrees) }}</div>
                <div><span class="detail-label">Difficulty</span>{{ formatStatus(entry.difficulty || entry.exercise?.difficulty || 'medium') }}</div>
                <p v-if="entry.special_instructions" class="instructions">{{ entry.special_instructions }}</p>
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
      v-if="managedPatient"
      :model-value="isNoteModalOpen"
      @update:model-value="closeNoteModal"
      class="dash-modal"
      title="Add Clinical Note"
      :closable="!isSavingNote"
    >
      <p class="note-patient">Patient · <strong>{{ managedPatient.name }}</strong></p>
      <div class="form-group">
        <label class="form-label" for="note-session">Link to session (optional)</label>
        <select id="note-session" :disabled="isSavingNote" v-model="noteForm.sessionId" class="sl-select">
          <option value="">No linked session</option>
          <option v-for="session in completedSessions" :key="session.id" :value="session.id">
            {{ formatDate(sessionDate(session)) }} · {{ session.exercise?.name || 'Session' }}
          </option>
        </select>
      </div>

      <div class="form-group">
        <label class="form-label" for="note-body">Clinical note</label>
        <textarea ref="noteEditor" id="note-body" :disabled="isSavingNote" v-model.trim="noteForm.note" class="form-textarea" rows="6"></textarea>
      </div>

      <p v-if="noteError" role="alert" class="status-message status-message--error">{{ noteError }}</p>
      <template #footer>
        <AppButton variant="secondary" :disabled="isSavingNote" @click="closeNoteModal">Cancel</AppButton>
        <AppButton variant="primary" :disabled="isSavingNote" @click="saveNote">
          {{ isSavingNote ? 'Saving...' : 'Save Note' }}
        </AppButton>
      </template>
    </AppModal>
    <AppModal v-model="isReplayOpen" :title="REPLAY_CONTENT.title" class="dash-modal">
      <div v-if="replayCheckBadges.length" class="media-checks" aria-label="Session checks">
        <AppBadge v-for="badge in replayCheckBadges" :key="badge.label" :variant="badge.variant"
          :title="badge.title" :aria-label="badge.title">{{ badge.label }}</AppBadge>
      </div>
      <AppTabs v-model="replayTab" :tabs="replayTabs" label="Session media">
        <template #skeleton>
          <SessionReplayPlayer v-if="isReplayOpen && replaySessionId && replayTab === 'skeleton' && replayIds.has(replaySessionId)" :key="replaySessionId" :session-id="replaySessionId" />
          <p v-else>{{ REPLAY_CONTENT.missing }}</p>
        </template>
        <template #video>
          <SessionVideoPlayer v-if="isReplayOpen && replaySessionId && replayTab === 'video'" :key="replaySessionId" :session-id="replaySessionId" :was-listed="videoIds.has(replaySessionId)" />
        </template>
      </AppTabs>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
import { onInitialLoad } from '@/startup/initialData'
import { usePortalDates } from '@/composables/usePortalDates'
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
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, useTemplateRef } from 'vue'
import { PATIENT_STATS_SHOWN, countText, percentText } from '@/composables/patientStats'
import {
  buildTargetLookup,
  isCountedSession,
  sessionDate,
  sessionRom,
  sessionScore,
} from '@/composables/sessionRules'
import { buildHistoryRows, buildPlanTargetLookup } from '@/composables/sessionHistory'
import { sessionCheckBadges } from '@/composables/sessionChecks'
import { useRoute, useRouter } from 'vue-router'
import AssignPlanExerciseModal from '@/components/modals/AssignPlanExerciseModal.vue'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppCard from '@/components/shared/AppCard.vue'
import ExerciseDemoThumb from '@/components/shared/ExerciseDemoThumb.vue'
import AppButton from '@/components/shared/AppButton.vue'
import PatientProgressCharts from '@/components/history/PatientProgressCharts.vue'
import ProgressMeasureNote from '@/components/history/ProgressMeasureNote.vue'
import SessionHistoryTable from '@/components/history/SessionHistoryTable.vue'
import SessionReplayPlayer from '@/components/history/SessionReplayPlayer.vue'
import SessionVideoPlayer from '@/components/history/SessionVideoPlayer.vue'
import AppTabs from '@/components/shared/AppTabs.vue'
import AppModal from '@/components/shared/AppModal.vue'
import { LayoutGrid, History, ChartLine, NotebookPen, ClipboardList } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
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
import { useRecordChartColors } from '@/components/history/useRecordChartColors'
import { fetchReplayIds } from '@/services/sessionReplay'
import { fetchVideoIds } from '@/services/sessionVideo'
import { REPLAY_CONTENT } from '@/content/sessionReplay'
import type { PlanExerciseWithExercise, SessionWithExercise } from '@/types'

const { dateText, shortDateText, dateTimeText } = usePortalDates()

const chartColors = useRecordChartColors()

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
const isReplayOpen = ref(false)
const replaySessionId = ref<string | null>(null)
const replayIds = ref(new Set<string>())
const videoIds = ref(new Set<string>())
const replayTab = ref('skeleton')
const replayTabs = [
  { value: 'skeleton', label: REPLAY_CONTENT.skeletonTab },
  { value: 'video', label: REPLAY_CONTENT.videoTab },
]
const replayListError = ref('')
const isSavingNote = ref(false)
const noteError = ref('')
const noteEditor = useTemplateRef<HTMLTextAreaElement>('noteEditor')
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
  { id: 'overview', icon: LayoutGrid, label: 'Overview' },
  { id: 'sessions', icon: History, label: 'Sessions' },
  { id: 'progress', icon: ChartLine, label: 'Progress' },
  { id: 'notes', icon: NotebookPen, label: 'Clinical Notes' },
  { id: 'plans', icon: ClipboardList, label: 'Exercise Plans' },
] as const

const patient = computed(() => {
  const record = patientStore.selectedPatient
  return !isLoading.value && !loadError.value && record?.id === patientId && route.params.id === patientId
    ? record : null
})
const strokeTypeCode = computed(() => {
  const code = patient.value?.stroke_type_code ?? null
  return isStrokeTypeCode(code) ? code : null
})
const managedPatient = computed(() => {
  const record = patient.value
  return record && record.id === route.params.id && authStore.therapistAccess === 'active'
    && record.therapist_id === authStore.therapistProfile?.id ? record : null
})
const patientSessions = computed(() => patientStore.patientSessions)
const patientNotes = computed(() => patientStore.patientNotes)
const exercisePlans = computed(() => exerciseStore.exercisePlans)

// Only completed sessions count, newest first (composables/sessionRules.ts, same rules as the patient app).
const completedSessions = computed(() =>
  patientSessions.value
    .filter(isCountedSession)
    .sort((a, b) => (sessionDate(b) ?? '').localeCompare(sessionDate(a) ?? '')),
)
const targetFor = computed(() =>
  buildTargetLookup(
    exercisePlans.value.flatMap((plan) =>
      plan.plan_exercises.map((entry) => ({
        plan_id: entry.plan_id,
        exercise_id: entry.exercise_id,
        reps: entry.reps,
        order: entry.order,
      })),
    ),
  ),
)
function sessionScoreFor(session: SessionWithExercise) {
  return sessionScore(session, targetFor.value)
}

// Rows for the Sessions and Progress tabs: every session (unfinished ones too), with the plan's CURRENT
// reps and ROM target (not a copy from the day of the session). See composables/sessionHistory.ts.
const historyRows = computed(() => {
  const planTargetFor = buildPlanTargetLookup(
    exercisePlans.value.flatMap((plan) =>
      plan.plan_exercises.map((entry) => ({
        plan_id: entry.plan_id,
        exercise_id: entry.exercise_id,
        sets: entry.sets,
        reps: entry.reps,
        rom_min_degrees: entry.rom_min_degrees,
        rom_max_degrees: entry.rom_max_degrees,
        order: entry.order,
      })),
    ),
  )
  return buildHistoryRows(patientSessions.value, planTargetFor)
})
const replayCheckBadges = computed(() => {
  const row = historyRows.value.find((item) => item.id === replaySessionId.value)
  return row ? sessionCheckBadges(row.checks) : []
})

async function loadReplayIds() {
  replayIds.value = new Set()
  videoIds.value = new Set()
  replayListError.value = ''
  const ids = patientSessions.value.filter(isCountedSession).map((session) => session.id)
  const [replays, videos] = await Promise.allSettled([fetchReplayIds(ids), fetchVideoIds(ids)])
  if (replays.status === 'fulfilled') replayIds.value = replays.value
  if (videos.status === 'fulfilled') videoIds.value = videos.value
  if (replays.status === 'rejected') replayListError.value = REPLAY_CONTENT.listFailed
  if (videos.status === 'rejected') replayListError.value +=
    (replayListError.value ? ' ' : '') + REPLAY_CONTENT.videoListFailed
}

function openReplay(sessionId: string, tab: 'skeleton' | 'video' = 'skeleton') {
  if (!replayIds.value.has(sessionId) && !videoIds.value.has(sessionId)) return
  replaySessionId.value = sessionId
  replayTab.value = tab
  isReplayOpen.value = true
}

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

// One point per completed session that measured a range of motion, oldest first. Sessions with nothing
// measured are left out (no invented 0), and a chart with nothing to draw is not shown.
const romPoints = computed(() =>
  completedSessions.value
    .map((session) => ({ session, rom: sessionRom(session) }))
    .filter((point): point is { session: SessionWithExercise; rom: number } => point.rom !== null)
    .reverse(),
)
const hasRomData = computed(() => romPoints.value.length > 0)

const romChartData = computed(() => ({
  labels: romPoints.value.map((point) => formatShortDate(sessionDate(point.session))),
  datasets: [
    {
      label: 'ROM (degrees)',
      data: romPoints.value.map((point) => point.rom),
      borderColor: chartColors.value.blue,
      backgroundColor: 'rgba(37, 99, 235, 0.12)',
      tension: 0.3,
      cubicInterpolationMode: 'monotone' as const,
      fill: true,
    },
  ],
}))

// The last 6 completed sessions as bars, oldest to newest; a session with no known score has no bar.
const recentScoredSessions = computed(() => completedSessions.value.slice(0, 6).reverse())
const hasScoreData = computed(() => recentScoredSessions.value.some((session) => sessionScoreFor(session) !== null))
const scoreChartData = computed(() => ({
  labels: recentScoredSessions.value.map((session) => formatShortDate(sessionDate(session))),
  datasets: [
    {
      label: 'Score %',
      data: recentScoredSessions.value.map((session) => sessionScoreFor(session)),
      backgroundColor: chartColors.value.teal,
      borderRadius: 10,
    },
  ],
}))

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

function overviewOptions(unit: '°' | '%') {
  const { text, grid } = chartColors.value
  const ticks = { color: text, maxTicksLimit: 6, maxRotation: 0 }
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: reducedMotion ? false as const : undefined,
    plugins: { legend: { display: false } },
    scales: {
      x: { ticks, grid: { display: false } },
      y: {
        ...(unit === '%' ? { min: 0, max: 100 } : {}),
        grid: { color: grid },
        ticks: { ...ticks, callback: (value: number | string) => `${value}${unit}` },
      },
    },
  }
}

// Readings of different exercises share the line, so the tooltip names the exercise.
const romChartOptions = computed(() => {
  const options = overviewOptions('°')
  return {
    ...options,
    plugins: {
      ...options.plugins,
      tooltip: {
        callbacks: {
          afterLabel: (item: { dataIndex: number }) => romPoints.value[item.dataIndex]?.session.exercise?.name ?? '',
        },
      },
    },
  }
})

const barChartOptions = computed(() => overviewOptions('%'))

function formatStatus(value: string) {
  return value
    .split('_')
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(' ')
}

const formatDate = (value?: string | null) => value ? dateText(value) : 'N/A'
const formatShortDate = (value?: string | null) => value ? shortDateText(value) : 'N/A'
const formatDateTime = (value?: string | null) => value ? dateTimeText(value) : 'N/A'

function sessionLabel(id: string) {
  const session = completedSessions.value.find(item => item.id === id)
  if (!session) return id
  return [formatDateTime(sessionDate(session)), session.exercise?.name].filter(Boolean).join(' · ')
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
  const record = managedPatient.value
  if (!record || isSavingStrokeType.value) return

  strokeTypeForm.code = strokeTypeCode.value ?? ''
  strokeTypeForm.other = strokeTypeForm.code === 'other' ? record.stroke_type_other ?? '' : ''
  strokeTypeErrors.value = { code: '', other: '' }
  strokeTypeSaveError.value = ''
  isStrokeTypeModalOpen.value = true
}

async function saveStrokeType() {
  const record = managedPatient.value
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

let closed = false
onBeforeUnmount(() => {
  closed = true
  patientStore.closeRecord()
  exerciseStore.clearPatientPlans()
})

function openNoteModal() {
  if (!managedPatient.value || isSavingNote.value) return
  noteError.value = ''
  isNoteModalOpen.value = true
}

function closeNoteModal() {
  isNoteModalOpen.value = false
  noteForm.note = ''
  noteForm.sessionId = ''
  noteError.value = ''
}

async function saveNote() {
  const record = managedPatient.value
  if (!record?.therapist_id || !isNoteModalOpen.value || isSavingNote.value) return
  noteError.value = ''
  if (noteForm.sessionId && !completedSessions.value.some((row) => row.id === noteForm.sessionId)) {
    noteError.value = 'Select a session from this record.'
    return
  }
  if (!noteForm.note.trim()) {
    noteError.value = 'Clinical note text is required.'
    return
  }

  isSavingNote.value = true

  try {
    const result = await patientStore.addNote(
      record.id, record.therapist_id, noteForm.note.trim(), noteForm.sessionId || null,
    )
    if (closed) return
    if (!result.success) {
      throw new Error(result.error ?? 'Unable to save note.')
    }

    closeNoteModal()
    activeTab.value = 'notes'
  } catch (error) {
    noteError.value = (error instanceof Error && error.message) || 'Unable to save note.'
  } finally {
    isSavingNote.value = false
    if (noteError.value && !closed) {
      await nextTick()
      noteEditor.value?.focus()
    }
  }
}

async function loadPatientDetail() {
  isLoading.value = true
  loadError.value = ''

  try {
    const record = await patientStore.fetchPatientById(patientId)

    if (closed) return
    if (!record) {
      throw new Error(patientStore.error || 'Patient not found.')
    }

    await Promise.all([
      patientStore.fetchPatientSessions(patientId),
      patientStore.fetchPatientNotes(patientId),
      exerciseStore.fetchPatientPlans(patientId),
    ])

    if (closed) return
    if (patientStore.error || exerciseStore.error) {
      throw new Error(patientStore.error || exerciseStore.error || 'Unable to load patient details.')
    }
    await loadReplayIds()
  } catch (error) {
    loadError.value = (error instanceof Error && error.message) || 'Unable to load patient details.'
  } finally {
    isLoading.value = false
  }
}

onInitialLoad(async () => {
  await loadPatientDetail()
})
</script>

<style scoped>
.note-patient { margin-bottom: var(--spacing-4); overflow-wrap: anywhere; }
.media-checks { display: flex; flex-wrap: wrap; gap: var(--spacing-1); margin-bottom: var(--spacing-3); }
.dash-modal :deep(.bg-white) {
  background: var(--bg-card);
}
.dash-modal :deep(.border-slate-200) {
  border-color: var(--border);
}
.dash-modal :deep(.text-slate-900) {
  color: var(--text-primary);
}

.patient-record {
  container: record / inline-size;
  display: flex;
  flex-direction: column;
  --page-gap: var(--spacing-5);
  gap: var(--page-gap);
  overflow-wrap: anywhere;
}

.profile-meta, .section-head, .demo {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}
.profile-meta, .section-head { flex-wrap: wrap; }
.section-head { justify-content: space-between; }
.profile-meta > :first-child { margin-right: var(--spacing-1); }
.patient-record :deep(.page-header__main) { flex: 1 1 360px; }
.patient-record :deep(.page-header__back) { align-self: center; }

.patient-nav {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
  padding: 5px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
}
.patient-nav button {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  min-height: 46px;
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  font-weight: 600;
}
.patient-nav button:hover { background: var(--bg-hover); }
.patient-nav button[aria-pressed="true"] {
  background: var(--primary-light);
  color: var(--primary-text);
}
.patient-nav button:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}

.patient-record .h4, .state-title {
  font-size: var(--font-size-lg);
  font-weight: 700;
  color: var(--text-primary);
}
.state-card { display: grid; justify-items: start; gap: 12px; }
.card-copy, .list-meta, .state-text, .empty-card {
  font-size: var(--font-size-sm);
  color: var(--text-muted);
}
.empty-card, .note-row, .exercise-row {
  padding-block: var(--spacing-5);
  border-top: 1px solid var(--border);
}
.empty-card, .note-row:first-child, .active-plan .exercise-row:first-child { margin-top: var(--spacing-4); }
.note-row:last-child, .exercise-row:last-child { padding-bottom: 0; }

.overview-grid, .stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--page-gap);
}
.snapshot, .active-plan { grid-column: 1 / -1; }
.detail-grid {
  display: grid;
  grid-template-columns: 0.65fr 1.45fr 1fr 1fr;
  gap: var(--spacing-4);
  border-top: 1px solid var(--border);
  margin-top: var(--spacing-4);
  padding-top: var(--spacing-4);
}
.detail-item { display: flex; flex-direction: column; }
.detail-label, .stat-label {
  display: block;
  color: var(--text-muted);
  font-size: var(--font-size-sm);
  font-weight: 500;
  margin-bottom: 4px;
}
.detail-value, .stat-value, .exercise-name h4, .note-row h3, .plan h3, .exercise-name h3 {
  color: var(--text-primary);
  font-weight: 700;
  font-size: var(--font-size-base);
}
.stroke-type-save-error { margin-top: var(--spacing-4); }
.trend {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-row: span 3;
  grid-template-rows: subgrid;
  row-gap: var(--spacing-1);
}
.chart-wrap {
  position: relative;
  min-width: 0;
  height: clamp(218px, 24cqi, 280px);
  margin-top: var(--spacing-4);
}

.note-row {
  display: grid;
  grid-template-columns: minmax(200px, 23%) minmax(0, 1fr);
  gap: var(--spacing-6);
}
.linked-session {
  color: var(--primary-text);
  font-size: var(--font-size-sm);
  font-weight: 600;
  margin-bottom: var(--spacing-2);
}
.note-body, .instructions {
  white-space: pre-wrap;
  line-height: 1.65;
  color: var(--text-primary);
  max-width: 78ch;
}
.plan { margin-top: var(--spacing-4); }
.plan + .plan { margin-top: var(--spacing-8); }
.plan .section-head {
  background: var(--bg-input);
  padding: var(--spacing-4);
  border-radius: var(--radius-md) var(--radius-md) 0 0;
}
.exercise-row {
  display: grid;
  grid-template-columns: 2fr 1.25fr repeat(3, minmax(0, 1fr));
  align-items: center;
  gap: var(--spacing-4);
  font-variant-numeric: tabular-nums;
}
.demo { gap: var(--spacing-3); }
.instructions {
  grid-column: 1 / -1;
  padding-left: var(--spacing-3);
  border-left: 3px solid var(--teal);
}

@container record (max-width: 820px) {
  .overview-grid { grid-template-columns: minmax(0, 1fr); }
  .trend { display: block; grid-row: auto; }
  .patient-nav .app-icon { display: none; }
  .exercise-row { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .exercise-name { grid-column: 1 / -1; }
}
@container record (max-width: 660px) {
  .patient-nav { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .patient-nav button { grid-column: span 2; }
  .patient-nav button:nth-last-child(-n+2) { grid-column: span 3; }
  .detail-grid, .exercise-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .note-row { grid-template-columns: minmax(0, 1fr); gap: var(--spacing-3); }
  .profile-meta > :first-child { flex-basis: 100%; }
  .patient-record :deep(.page-header__actions) {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .patient-record :deep(.page-header__actions .app-button) {
    height: auto;
    min-height: 44px;
    padding: 6px;
  }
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

</style>
