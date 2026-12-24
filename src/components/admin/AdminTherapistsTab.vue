<template>
  <div class="adm-records adm-therapists" :aria-busy="store.usersLoading">
    <div class="adm-toolbar">
      <div class="adm-toolbar__filters">
        <div class="adm-field adm-field--grow">
          <label :for="searchId" class="adm-field__label">Search therapists</label>
          <div class="adm-search">
            <AppIcon :icon="Search" size="sm" />
            <input
              :id="searchId"
              v-model="search"
              type="search"
              class="sl-input adm-input"
              placeholder="Name, email or clinic"
              autocomplete="off"
            />
          </div>
        </div>
        <div class="adm-field">
          <label :for="statusId" class="adm-field__label">Status</label>
          <select :id="statusId" v-model="statusFilter" class="sl-select sl-select-md adm-select">
            <option value="all">All therapists</option>
            <option value="pending">Pending verification</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>
      </div>
      <AppButton variant="secondary" :loading="store.usersLoading" @click="store.loadUsers()">
        <AppIcon v-if="!store.usersLoading" :icon="RefreshCw" size="sm" /> Refresh
      </AppButton>
    </div>

    <div v-if="store.usersError" class="adm-banner adm-banner--error" role="alert">
      <span>
        {{ store.usersLoaded ? 'The therapist list could not be refreshed and may be out of date.' : 'The therapist list could not be loaded.' }}
        {{ store.usersError }}
      </span>
      <AppButton variant="secondary" size="small" :disabled="store.usersLoading" @click="store.loadUsers()">
        Try again
      </AppButton>
    </div>
    <div v-else-if="store.profileDetailsError" class="adm-banner adm-banner--warning" role="status">
      <span>Clinic names and licence numbers could not be loaded. {{ store.profileDetailsError }}</span>
    </div>

    <!-- First load -->
    <div v-if="!store.usersLoaded && store.usersLoading" class="adm-loading">
      <span class="sr-only" role="status">Loading therapists…</span>
      <AppSkeleton v-for="n in 5" :key="n" variant="text" height="40px" aria-hidden="true" />
    </div>

    <template v-else-if="store.usersLoaded">
      <div v-if="store.therapists.length === 0" class="adm-empty">
        <AppIcon :icon="ShieldCheck" size="lg" class="adm-empty__icon" />
        <p class="adm-empty__title">No therapists yet</p>
        <p class="adm-empty__text">
          Therapist accounts are created by invitation. Use “Invite therapist” at the top of this page.
        </p>
      </div>

      <div v-else-if="filtered.length === 0" class="adm-empty">
        <AppIcon :icon="SearchX" size="lg" class="adm-empty__icon" />
        <p class="adm-empty__title">No therapists match these filters</p>
        <AppButton variant="secondary" size="small" @click="clearFilters">Clear filters</AppButton>
      </div>

      <template v-else>
        <p class="adm-count" role="status" aria-live="polite">
          Showing {{ filtered.length }} of {{ store.therapists.length }}
          {{ store.therapists.length === 1 ? 'therapist' : 'therapists' }}
        </p>

        <AppTable :columns="COLUMNS" caption="Therapists">
          <tr v-for="row in filtered" :key="row.userId" :aria-busy="busyId === row.profileId">
            <th :data-label="COLUMNS[0]!.label" scope="row">
              <div class="adm-person">
                <AppAvatar :name="row.name" size="sm" color="var(--primary-light)" aria-hidden="true" />
                <div>
                  <div class="adm-person__name">{{ row.name }}</div>
                  <div class="adm-sub">{{ row.email }}</div>
                </div>
              </div>
            </th>
            <td :data-label="COLUMNS[1]!.label">
              <div>{{ row.clinicName || '—' }}</div>
              <div class="adm-sub">
                {{ row.licenseNumber ? `Licence ${row.licenseNumber}` : 'No licence number on file' }}
              </div>
            </td>
            <td :data-label="COLUMNS[2]!.label">
              <div class="adm-badges">
                <AppBadge :variant="verificationBadge(row.verification).variant">
                  {{ verificationBadge(row.verification).label }}
                </AppBadge>
                <AppBadge v-if="row.isActive === true" variant="success">Active</AppBadge>
                <AppBadge v-else-if="row.isActive === false" variant="neutral">Deactivated</AppBadge>
                <AppBadge v-else variant="neutral">Account unknown</AppBadge>
              </div>
            </td>
            <td :data-label="COLUMNS[3]!.label" class="adm-date">{{ row.lastSignInAt ? formatDateTime(row.lastSignInAt) : 'Never' }}</td>
            <td :data-label="COLUMNS[4]!.label">
              <p v-if="!row.profileId" class="adm-sub">No therapist profile</p>
              <p v-else-if="isSelf(row)" class="adm-sub">This is your own account</p>
              <div v-else class="adm-actions">
                <AppButton
                  v-if="row.verification !== 'verified'"
                  variant="primary"
                  size="small"
                  :disabled="busyId !== null"
                  :aria-label="`Verify ${row.name}`"
                  @click="verify(row)"
                >
                  Verify
                </AppButton>
                <AppButton
                  v-if="row.verification !== 'rejected'"
                  variant="secondary"
                  size="small"
                  :disabled="busyId !== null"
                  :aria-label="`Reject ${row.name}`"
                  @click="openDialog('reject', row)"
                >
                  Reject
                </AppButton>
                <AppButton
                  v-if="row.verification !== 'pending'"
                  variant="secondary"
                  size="small"
                  :disabled="busyId !== null"
                  :aria-label="`Set ${row.name} to pending`"
                  @click="setPending(row)"
                >
                  Set pending
                </AppButton>
                <AppButton
                  v-if="row.isActive !== false"
                  class="adm-deactivate"
                  variant="secondary"
                  size="small"
                  :disabled="busyId !== null"
                  :aria-label="`Deactivate ${row.name}`"
                  @click="openDialog('deactivate', row)"
                >
                  Deactivate
                </AppButton>
                <AppButton
                  v-else
                  variant="secondary"
                  size="small"
                  :disabled="busyId !== null"
                  :aria-label="`Reactivate ${row.name}`"
                  @click="reactivate(row)"
                >
                  Reactivate
                </AppButton>
              </div>
            </td>
          </tr>
        </AppTable>
      </template>
    </template>

    <AppConfirmDialog
      v-model="dialog.open"
      v-model:reason="dialog.reason"
      :title="dialogCopy.title"
      :confirm-label="dialogCopy.confirm"
      :destructive="dialog.kind !== 'pending'"
      :busy="dialog.busy"
      :error="dialog.error"
      :reason-label="dialogCopy.reasonLabel"
      reason-hint="Saved in the audit log. The therapist does not see it."
      @confirm="confirmDialog"
    >
      <template v-if="dialog.row">
        <p v-if="dialog.kind === 'deactivate'">
          Deactivate <strong>{{ dialog.row.name }}</strong> ({{ dialog.row.email }})?
        </p>
        <p v-else-if="dialog.kind === 'reject'">
          Reject <strong>{{ dialog.row.name }}</strong> ({{ dialog.row.email }})?
        </p>
        <p v-else>
          Set <strong>{{ dialog.row.name }}</strong> ({{ dialog.row.email }}) back to pending?
        </p>

        <p>
          They will still be able to sign in, but will see no patients, sessions, exercise plans or messages
          {{ dialog.kind === 'deactivate' ? 'until you reactivate them.' : 'until you verify them.' }}
        </p>
        <p v-if="assignedCount !== null && assignedCount > 0">
          <strong>{{ assignedCount }} {{ assignedCount === 1 ? 'patient is' : 'patients are' }}</strong>
          assigned to this therapist and will stay assigned. Reassign them on the Patients tab if they need
          care in the meantime.
        </p>
      </template>
    </AppConfirmDialog>
  </div>
</template>

<script setup lang="ts">
import { trackInitialData } from '@/startup/initialData'
import { computed, onMounted, reactive, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { RefreshCw, Search, SearchX, ShieldCheck } from 'lucide-vue-next'
import { useAdminStore } from '@/stores/adminStore'
import type { TherapistRow } from '@/stores/adminStore'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/composables/useToast'
import type { VerificationStatus } from '@/services/adminApi'
import AppAvatar from '@/components/shared/AppAvatar.vue'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppConfirmDialog from '@/components/shared/AppConfirmDialog.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import AppTable from '@/components/shared/AppTable.vue'
import { formatDateTime } from './format'

type StatusFilter = 'all' | 'pending' | 'verified' | 'rejected' | 'deactivated'
type DialogKind = 'reject' | 'deactivate' | 'pending'

const STATUS_FILTERS: StatusFilter[] = ['all', 'pending', 'verified', 'rejected', 'deactivated']

const COLUMNS = [
  { key: 'therapist', label: 'Therapist', width: '26%' },
  { key: 'clinic', label: 'Clinic and licence', width: '17%' },
  { key: 'status', label: 'Status', width: '15%' },
  { key: 'lastSignIn', label: 'Last sign-in', width: '13%' },
  { key: 'actions', label: 'Actions', width: '29%' },
]

const route = useRoute()
const store = useAdminStore()
const authStore = useAuthStore()
const toast = useToast()

const searchId = useId()
const statusId = useId()

const search = ref('')
const statusFilter = ref<StatusFilter>('all')
/** therapist_profiles.id of the row whose action is in flight; all row buttons wait for it. */
const busyId = ref<string | null>(null)

const dialog = reactive({
  open: false,
  kind: 'reject' as DialogKind,
  row: null as TherapistRow | null,
  reason: '',
  busy: false,
  error: '',
})

// Overview tiles link here with ?status=pending etc.
watch(
  () => route.query.status,
  (status) => {
    if (route.query.tab !== 'therapists' || typeof status !== 'string') return
    search.value = ''
    statusFilter.value =
      (STATUS_FILTERS as string[]).includes(status) ? (status as StatusFilter) : 'all'
  },
  { immediate: true },
)

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return store.therapists.filter((row) => {
    if (statusFilter.value === 'deactivated' && row.isActive !== false) return false
    if (
      statusFilter.value !== 'all' &&
      statusFilter.value !== 'deactivated' &&
      row.verification !== statusFilter.value
    ) {
      return false
    }
    if (!query) return true
    return (
      row.name.toLowerCase().includes(query) ||
      row.email.toLowerCase().includes(query) ||
      (row.clinicName ?? '').toLowerCase().includes(query)
    )
  })
})

const dialogCopy = computed(() => {
  if (dialog.kind === 'deactivate') {
    return { title: 'Deactivate therapist', confirm: 'Deactivate', reasonLabel: 'Reason (optional)' }
  }
  if (dialog.kind === 'reject') {
    return { title: 'Reject therapist', confirm: 'Reject', reasonLabel: 'Note (optional)' }
  }
  return { title: 'Set back to pending', confirm: 'Set pending', reasonLabel: 'Note (optional)' }
})

/** Patients assigned to the therapist in the dialog; null while the patient list is not loaded. */
const assignedCount = computed(() => {
  if (!dialog.row?.profileId || !store.patientsLoaded) return null
  return store.patients.filter((patient) => patient.therapist_id === dialog.row?.profileId).length
})

function verificationBadge(status: VerificationStatus | null) {
  if (status === 'verified') return { variant: 'success' as const, label: 'Verified' }
  if (status === 'rejected') return { variant: 'error' as const, label: 'Rejected' }
  if (status === 'pending') return { variant: 'warning' as const, label: 'Pending' }
  return { variant: 'neutral' as const, label: 'Unknown' }
}

function isSelf(row: TherapistRow) {
  return row.userId === authStore.user?.id
}

function clearFilters() {
  search.value = ''
  statusFilter.value = 'all'
}

function openDialog(kind: DialogKind, row: TherapistRow) {
  dialog.kind = kind
  dialog.row = row
  dialog.reason = ''
  dialog.error = ''
  dialog.busy = false
  dialog.open = true
  // Needed only to say how many patients are affected; the dialog works without it.
  if (!store.patientsLoaded && !store.patientsLoading) void store.loadPatients()
}

/** Runs one row action, with the row marked busy; reports the result in a toast. */
async function run(row: TherapistRow, action: (profileId: string) => Promise<{ ok: boolean; error?: string }>, done: string) {
  if (!row.profileId) return
  busyId.value = row.profileId
  try {
    const result = await action(row.profileId)
    if (result.ok) toast.success(done)
    else toast.error(`${row.name} was not changed. ${result.error ?? ''}`.trim())
  } finally {
    busyId.value = null
  }
}

function verify(row: TherapistRow) {
  void run(
    row,
    (id) => store.setTherapistVerification(id, 'verified'),
    row.isActive === false
      ? `${row.name} is verified. They stay without access until you reactivate them.`
      : `${row.name} is verified and can now see their assigned patients.`,
  )
}

function reactivate(row: TherapistRow) {
  void run(
    row,
    (id) => store.setTherapistActive(id, true),
    row.verification === 'verified'
      ? `${row.name} is reactivated and can see their assigned patients again.`
      : `${row.name} is reactivated. They still need to be verified to see patients.`,
  )
}

function setPending(row: TherapistRow) {
  // Taking a verified therapist back to pending removes their access, so it is confirmed first.
  if (row.verification === 'verified') {
    openDialog('pending', row)
    return
  }
  void run(row, (id) => store.setTherapistVerification(id, 'pending'), `${row.name} is set to pending.`)
}

async function confirmDialog() {
  const row = dialog.row
  if (!row?.profileId) return
  const reason = dialog.reason.trim() || undefined

  dialog.busy = true
  dialog.error = ''
  busyId.value = row.profileId
  try {
    const result =
      dialog.kind === 'deactivate'
        ? await store.setTherapistActive(row.profileId, false, reason)
        : await store.setTherapistVerification(row.profileId, dialog.kind === 'reject' ? 'rejected' : 'pending', reason)

    if (!result.ok) {
      dialog.error = result.error ?? 'The change could not be saved. Try again.'
      return
    }

    dialog.open = false
    toast.success(
      dialog.kind === 'deactivate'
        ? `${row.name} is deactivated and no longer has access to patient data.`
        : dialog.kind === 'reject'
          ? `${row.name} is rejected and has no access to patient data.`
          : `${row.name} is set back to pending and has no access to patient data.`,
    )
  } finally {
    dialog.busy = false
    busyId.value = null
  }
}

onMounted(() => {
  if (!store.usersLoaded && !store.usersLoading) void trackInitialData(store.loadUsers())
})
</script>
