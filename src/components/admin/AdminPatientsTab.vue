<template>
  <div class="adm-records adm-patients" :aria-busy="store.patientsLoading">
    <div class="adm-toolbar">
      <div class="adm-toolbar__filters">
        <div class="adm-field adm-field--grow">
          <label :for="searchId" class="adm-field__label">Search patients</label>
          <div class="adm-search">
            <AppIcon :icon="Search" size="sm" />
            <input
              :id="searchId"
              v-model="search"
              type="search"
              class="sl-input adm-input"
              placeholder="Patient or therapist name"
              autocomplete="off"
            />
          </div>
        </div>
        <label class="adm-check">
          <input v-model="unassignedOnly" type="checkbox" />
          <span>Unassigned only</span>
        </label>
      </div>
      <AppButton variant="secondary" :loading="store.patientsLoading || store.usersLoading" @click="refresh">
        <AppIcon v-if="!(store.patientsLoading || store.usersLoading)" :icon="RefreshCw" size="sm" /> Refresh
      </AppButton>
    </div>

    <div v-if="store.patientsError" class="adm-banner adm-banner--error" role="alert">
      <span>
        {{ store.patientsLoaded ? 'The patient list could not be refreshed and may be out of date.' : 'The patient list could not be loaded.' }}
        {{ store.patientsError }}
      </span>
      <AppButton variant="secondary" size="small" :disabled="store.patientsLoading" @click="store.loadPatients()">
        Try again
      </AppButton>
    </div>
    <div v-if="store.usersError" class="adm-banner adm-banner--error" role="alert">
      <span>The therapist list could not be loaded, so patients cannot be assigned right now. {{ store.usersError }}</span>
      <AppButton variant="secondary" size="small" :disabled="store.usersLoading" @click="store.loadUsers()">
        Try again
      </AppButton>
    </div>
    <div
      v-else-if="store.usersLoaded && store.assignableTherapists.length === 0 && store.patients.length > 0"
      class="adm-banner adm-banner--warning"
      role="status"
    >
      <span>
        There are no verified, active therapists, so patients can only be unassigned. Verify a therapist on
        the Therapists tab first.
      </span>
    </div>

    <!-- First load -->
    <div v-if="!store.patientsLoaded && store.patientsLoading" class="adm-loading">
      <span class="sr-only" role="status">Loading patients…</span>
      <AppSkeleton v-for="n in 5" :key="n" variant="text" height="40px" aria-hidden="true" />
    </div>

    <template v-else-if="store.patientsLoaded">
      <div v-if="store.patients.length === 0" class="adm-empty">
        <AppIcon :icon="Users" size="lg" class="adm-empty__icon" />
        <p class="adm-empty__title">No patients yet</p>
        <p class="adm-empty__text">
          Patients appear here when a therapist adds them in the portal or when they register in the STREAM app.
        </p>
      </div>

      <div v-else-if="filtered.length === 0" class="adm-empty">
        <AppIcon :icon="SearchX" size="lg" class="adm-empty__icon" />
        <p class="adm-empty__title">
          {{ unassignedOnly && !search.trim() ? 'Every patient has a therapist' : 'No patients match these filters' }}
        </p>
        <AppButton variant="secondary" size="small" @click="clearFilters">Clear filters</AppButton>
      </div>

      <template v-else>
        <p class="adm-count" role="status" aria-live="polite">
          Showing {{ pageStart + 1 }} to {{ pageStart + paged.length }} of {{ filtered.length }}
          {{ filtered.length === 1 ? 'patient' : 'patients' }}
        </p>

        <AppTable :columns="COLUMNS" caption="Patients and their assigned therapists">
          <tr v-for="patient in paged" :key="patient.id" :aria-busy="busyId === patient.id">
            <th :data-label="COLUMNS[0]!.label" scope="row">
              <div class="adm-person">
                <AppAvatar :name="patient.name" size="sm" color="var(--primary-light)" aria-hidden="true" />
                <span class="adm-person__name">{{ patient.name }}</span>
              </div>
            </th>
            <td :data-label="COLUMNS[1]!.label">
              <AppBadge :variant="statusBadge(patient.status).variant">{{ statusBadge(patient.status).label }}</AppBadge>
            </td>
            <td :data-label="COLUMNS[2]!.label">{{ patient.has_account ? 'Linked' : 'Not yet' }}</td>
            <td :data-label="COLUMNS[3]!.label" class="adm-date">{{ formatDate(patient.enrolled_date) }}</td>
            <td :data-label="COLUMNS[4]!.label" class="adm-date">{{ patient.last_session ? formatDate(patient.last_session) : 'None' }}</td>
            <td :data-label="COLUMNS[5]!.label">
              <label :for="`${selectIdPrefix}-${patient.id}`" class="sr-only">Therapist for {{ patient.name }}</label>
              <select
                :id="`${selectIdPrefix}-${patient.id}`"
                class="sl-select sl-select-md adm-select patient-select"
                :title="patient.therapist_id ? therapistName(patient.therapist_id, patient.therapist_name) : 'Unassigned'"
                :value="patient.therapist_id ?? ''"
                :disabled="busyId !== null || !store.usersLoaded"
                @change="handleSelect(patient, $event)"
              >
                <option value="">Unassigned</option>
                <!-- The current therapist is shown even when no longer eligible, but cannot be chosen again. -->
                <option v-if="patient.therapist_id && !isAssignable(patient.therapist_id)" :value="patient.therapist_id" disabled>
                  {{ patient.therapist_name || 'Unknown therapist' }} (not verified and active)
                </option>
                <option v-for="therapist in store.assignableTherapists" :key="therapist.userId" :value="therapist.profileId ?? ''">
                  {{ therapist.name }}
                </option>
              </select>
              <p v-if="patient.therapist_id && store.usersLoaded && !store.usersError && !isAssignable(patient.therapist_id)" class="adm-sub adm-ineligible">
                Current therapist is inactive or unverified.
              </p>
            </td>
          </tr>
        </AppTable>

        <nav v-if="pageCount > 1" class="adm-pagination" aria-label="Patient list pages">
          <span>Page {{ page }} of {{ pageCount }}</span>
          <div class="adm-pagination__buttons">
            <AppButton variant="secondary" size="small" :disabled="page <= 1" @click="page--">Previous</AppButton>
            <AppButton variant="secondary" size="small" :disabled="page >= pageCount" @click="page++">Next</AppButton>
          </div>
        </nav>
      </template>
    </template>

    <AppConfirmDialog
      v-model="dialog.open"
      :title="dialogCopy.title"
      :confirm-label="dialogCopy.confirm"
      :destructive="dialog.toId === null"
      :busy="dialog.busy"
      :error="dialog.error"
      @confirm="confirmAssignment"
    >
      <template v-if="dialog.patient">
        <template v-if="dialog.toId === null">
          <p>
            Unassign <strong>{{ dialog.patient.name }}</strong> from <strong>{{ dialog.fromName }}</strong>?
          </p>
          <p>
            {{ dialog.fromName }} will lose access to this patient’s records, sessions and messages. No
            therapist will be able to see this patient until you assign one.
          </p>
        </template>
        <template v-else-if="dialog.fromId === null">
          <p>
            Assign <strong>{{ dialog.patient.name }}</strong> to <strong>{{ dialog.toName }}</strong>?
          </p>
          <p>{{ dialog.toName }} will be able to see this patient’s records, sessions and messages.</p>
        </template>
        <template v-else>
          <p>
            Move <strong>{{ dialog.patient.name }}</strong> from <strong>{{ dialog.fromName }}</strong> to
            <strong>{{ dialog.toName }}</strong>?
          </p>
          <p>
            {{ dialog.fromName }} will lose access to this patient’s records, sessions and messages, and
            {{ dialog.toName }} will gain it.
          </p>
        </template>
      </template>
    </AppConfirmDialog>
  </div>
</template>

<script setup lang="ts">
import { trackInitialData } from '@/startup/initialData'
import { computed, onMounted, reactive, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { RefreshCw, Search, SearchX, Users } from 'lucide-vue-next'
import { useAdminStore } from '@/stores/adminStore'
import { useToast } from '@/composables/useToast'
import type { AdminPatientRow } from '@/services/adminApi'
import AppAvatar from '@/components/shared/AppAvatar.vue'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppConfirmDialog from '@/components/shared/AppConfirmDialog.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import AppTable from '@/components/shared/AppTable.vue'
import { formatDate } from './format'

// Only what admin_list_patients() returns: no clinical fields and no email, by design.
const COLUMNS = [
  { key: 'patient', label: 'Patient', width: '21%' },
  { key: 'status', label: 'Status', width: '13%' },
  { key: 'account', label: 'App account', width: '13%' },
  { key: 'enrolled', label: 'Enrolled', width: '13%' },
  { key: 'lastSession', label: 'Last session', width: '14%' },
  { key: 'therapist', label: 'Therapist', width: '26%' },
]
const PAGE_SIZE = 25

const route = useRoute()
const store = useAdminStore()
const toast = useToast()

const searchId = useId()
const selectIdPrefix = useId()

const search = ref('')
const unassignedOnly = ref(false)
const page = ref(1)
/** patients.id of the row whose assignment is being saved. */
const busyId = ref<string | null>(null)

const dialog = reactive({
  open: false,
  patient: null as AdminPatientRow | null,
  fromId: null as string | null,
  fromName: '',
  toId: null as string | null,
  toName: '',
  busy: false,
  error: '',
  confirmed: false,
  select: null as HTMLSelectElement | null,
})

// The Overview "Unassigned" tile links here with ?unassigned=1.
watch(
  () => route.query.unassigned,
  (value) => {
    if (route.query.tab !== 'patients' || typeof value !== 'string') return
    search.value = ''
    unassignedOnly.value = value === '1'
    page.value = 1
  },
  { immediate: true },
)

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return store.patients.filter((patient) => {
    if (unassignedOnly.value && patient.therapist_id !== null) return false
    if (!query) return true
    return (
      patient.name.toLowerCase().includes(query) || (patient.therapist_name ?? '').toLowerCase().includes(query)
    )
  })
})

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
const pageStart = computed(() => (page.value - 1) * PAGE_SIZE)
const paged = computed(() => filtered.value.slice(pageStart.value, pageStart.value + PAGE_SIZE))

watch([search, unassignedOnly], () => {
  page.value = 1
})
watch(pageCount, (count) => {
  if (page.value > count) page.value = count
})

const dialogCopy = computed(() => {
  if (dialog.toId === null) return { title: 'Unassign patient', confirm: 'Unassign' }
  if (dialog.fromId === null) return { title: 'Assign patient', confirm: 'Assign' }
  return { title: 'Reassign patient', confirm: 'Reassign' }
})

function statusBadge(status: string | null) {
  if (status === 'active') return { variant: 'success' as const, label: 'Active' }
  if (status === 'needs_attention') return { variant: 'warning' as const, label: 'Needs attention' }
  if (status === 'inactive') return { variant: 'neutral' as const, label: 'Inactive' }
  return { variant: 'neutral' as const, label: status || 'Unknown' }
}

function isAssignable(profileId: string) {
  return store.assignableTherapists.some((therapist) => therapist.profileId === profileId)
}

function therapistName(profileId: string | null, fallback: string | null = null) {
  if (!profileId) return ''
  return store.therapists.find((therapist) => therapist.profileId === profileId)?.name ?? fallback ?? 'Unknown therapist'
}

function clearFilters() {
  search.value = ''
  unassignedOnly.value = false
}

function refresh() {
  void store.loadPatients()
  void store.loadUsers()
}

/** Choosing a therapist never saves by itself: it opens a confirmation naming everyone involved. */
function handleSelect(patient: AdminPatientRow, event: Event) {
  const select = event.target as HTMLSelectElement
  const toId = select.value || null
  if (toId === patient.therapist_id) return

  dialog.patient = patient
  dialog.fromId = patient.therapist_id
  dialog.fromName = therapistName(patient.therapist_id, patient.therapist_name)
  dialog.toId = toId
  dialog.toName = therapistName(toId)
  dialog.error = ''
  dialog.busy = false
  dialog.confirmed = false
  dialog.select = select
  dialog.open = true
}

// Cancelled or dismissed: put the select back on the therapist the patient actually has.
watch(
  () => dialog.open,
  (open) => {
    if (open || dialog.confirmed) return
    if (dialog.select && dialog.patient) dialog.select.value = dialog.patient.therapist_id ?? ''
    dialog.select = null
  },
)

async function confirmAssignment() {
  const patient = dialog.patient
  if (!patient) return

  dialog.busy = true
  dialog.error = ''
  busyId.value = patient.id
  try {
    const result = await store.assignPatient(patient.id, dialog.toId)
    if (!result.ok) {
      dialog.error = result.error ?? 'The assignment could not be saved. Try again.'
      return
    }

    dialog.confirmed = true
    dialog.open = false
    toast.success(
      dialog.toId === null
        ? `${patient.name} is unassigned.`
        : `${patient.name} is now assigned to ${dialog.toName}.`,
    )
  } finally {
    dialog.busy = false
    busyId.value = null
  }
}

onMounted(() => {
  if (!store.patientsLoaded && !store.patientsLoading) void trackInitialData(store.loadPatients())
  if (!store.usersLoaded && !store.usersLoading) void trackInitialData(store.loadUsers())
})
</script>
