<template>
  <div class="adm-records adm-audit" :aria-busy="isLoading">
    <div class="adm-toolbar">
      <div class="adm-toolbar__filters">
        <div class="adm-field">
          <label :for="actionId" class="adm-field__label">Action</label>
          <select :id="actionId" v-model="actionFilter" class="sl-select sl-select-md adm-select">
            <option value="">All actions</option>
            <option v-for="action in AUDIT_ACTIONS" :key="action" :value="action">{{ actionLabel(action) }}</option>
          </select>
        </div>
      </div>
      <p class="adm-note audit-intro">Audit entries are read-only.</p>
      <AppButton variant="secondary" :loading="isLoading" @click="load">
        <AppIcon v-if="!isLoading" :icon="RefreshCw" size="sm" /> Refresh
      </AppButton>
    </div>

    <div v-if="error" class="adm-banner adm-banner--error" role="alert">
      <span>{{ hasLoaded ? 'The audit log could not be refreshed and may be out of date.' : 'The audit log could not be loaded.' }} {{ error }}</span>
      <AppButton variant="secondary" size="small" :disabled="isLoading" @click="load">Try again</AppButton>
    </div>

    <!-- First load -->
    <div v-if="!hasLoaded && isLoading" class="adm-loading">
      <span class="sr-only" role="status">Loading the audit log…</span>
      <AppSkeleton v-for="n in 6" :key="n" variant="text" height="40px" aria-hidden="true" />
    </div>

    <template v-else-if="hasLoaded">
      <div v-if="entries.length === 0" class="adm-empty">
        <AppIcon :icon="ScrollText" size="lg" class="adm-empty__icon" />
        <p class="adm-empty__title">
          {{ actionFilter ? `No “${actionLabel(actionFilter)}” entries` : 'No audit entries yet' }}
        </p>
        <p v-if="!actionFilter" class="adm-empty__text">
          Entries appear here as administrators invite, verify, deactivate and assign.
        </p>
        <AppButton v-else variant="secondary" size="small" @click="actionFilter = ''">Show all actions</AppButton>
      </div>

      <template v-else>
        <p class="adm-count" role="status" aria-live="polite">
          Showing {{ rangeStart }} to {{ rangeStart + entries.length - 1 }} of {{ total }}
          {{ total === 1 ? 'entry' : 'entries' }}, newest first
        </p>

        <AppTable :columns="COLUMNS" caption="Administrator audit log, newest first">
          <tr v-for="entry in entries" :key="entry.id">
            <td :data-label="COLUMNS[0]!.label" class="adm-date">{{ formatDateTime(entry.created_at) }}</td>
            <td :data-label="COLUMNS[1]!.label">{{ entry.actor_email || 'Unknown administrator' }}</td>
            <td :data-label="COLUMNS[2]!.label"><AppBadge :variant="actionVariant(entry.action)">{{ actionLabel(entry.action) }}</AppBadge></td>
            <td :data-label="COLUMNS[3]!.label">
              <div class="adm-person__name">{{ describeTarget(entry).name }}</div>
              <div class="adm-sub">{{ describeTarget(entry).kind }}</div>
            </td>
            <td :data-label="COLUMNS[4]!.label" class="audit-details">
              <span v-for="(line, index) in describeDetails(entry)" :key="index" class="audit-details__line">{{ line }}</span>
            </td>
          </tr>
        </AppTable>

        <nav v-if="pageCount > 1" class="adm-pagination" aria-label="Audit log pages">
          <span>Page {{ page }} of {{ pageCount }}</span>
          <div class="adm-pagination__buttons">
            <AppButton variant="secondary" size="small" :disabled="page <= 1 || isLoading" @click="goTo(page - 1)">
              Newer
            </AppButton>
            <AppButton variant="secondary" size="small" :disabled="page >= pageCount || isLoading" @click="goTo(page + 1)">
              Older
            </AppButton>
          </div>
        </nav>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { trackInitialData } from '@/startup/initialData'
import { computed, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { RefreshCw, ScrollText } from 'lucide-vue-next'
import { AUDIT_ACTIONS, fetchAuditLog, toAdminApiError } from '@/services/adminApi'
import type { AuditLogEntry } from '@/services/adminApi'
import type { Json } from '@/services/database.types'
import { useAdminStore } from '@/stores/adminStore'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import AppTable from '@/components/shared/AppTable.vue'
import { formatDateTime } from './format'

const props = defineProps<{ active: boolean; invites: number }>()

const COLUMNS = [
  { key: 'when', label: 'When', width: '16%' },
  { key: 'actor', label: 'Administrator', width: '21%' },
  { key: 'action', label: 'Action', width: '19%' },
  { key: 'target', label: 'Applies to', width: '17%' },
  { key: 'details', label: 'Details', width: '27%' },
]
const PAGE_SIZE = 25

const ACTION_LABELS: Record<string, string> = {
  'admin.bootstrap': 'First admin created',
  'therapist.provision': 'Therapist invited',
  'therapist.verification': 'Verification changed',
  'therapist.activate': 'Therapist reactivated',
  'therapist.deactivate': 'Therapist deactivated',
  'patient.assign': 'Patient assignment',
}

const store = useAdminStore()
const actionId = useId()

// shallowRef: rows are replaced wholesale, and deep-unwrapping the recursive Json type of `details`
// exceeds TypeScript's instantiation depth.
const entries = shallowRef<AuditLogEntry[]>([])
const total = ref(0)
const page = ref(1)
const actionFilter = ref('')
const isLoading = ref(false)
const hasLoaded = ref(false)
const error = ref('')
let requestToken = 0

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const rangeStart = computed(() => (page.value - 1) * PAGE_SIZE + 1)

// Names for the ids in the log, taken from the lists the other tabs already load.
const therapistNames = computed(() => {
  const names = new Map<string, string>()
  for (const therapist of store.therapists) {
    if (therapist.profileId) names.set(therapist.profileId, therapist.name)
  }
  return names
})
const patientNames = computed(() => new Map(store.patients.map((patient) => [patient.id, patient.name])))
const userNames = computed(() => new Map(store.users.map((user) => [user.id, user.full_name?.trim() || user.email])))

function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? action
}

function actionVariant(action: string) {
  if (action === 'therapist.deactivate') return 'error' as const
  if (action === 'therapist.activate' || action === 'therapist.provision') return 'success' as const
  if (action === 'patient.assign') return 'info' as const
  if (action === 'therapist.verification') return 'warning' as const
  return 'neutral' as const
}

function shortId(id: string) {
  return `id ${id.slice(0, 8)}…`
}

function therapistLabel(id: unknown) {
  if (typeof id !== 'string' || !id) return 'no therapist'
  return therapistNames.value.get(id) ?? `a therapist no longer listed (${shortId(id)})`
}

function describeTarget(entry: AuditLogEntry) {
  const id = entry.target_id
  if (entry.target_type === 'therapist_profile') {
    return { kind: 'Therapist', name: id ? (therapistNames.value.get(id) ?? shortId(id)) : '—' }
  }
  if (entry.target_type === 'patient') {
    return { kind: 'Patient', name: id ? (patientNames.value.get(id) ?? shortId(id)) : '—' }
  }
  if (entry.target_type === 'user') {
    return { kind: 'User', name: id ? (userNames.value.get(id) ?? shortId(id)) : '—' }
  }
  return { kind: entry.target_type, name: id ? shortId(id) : '—' }
}

function isRecord(value: Json): value is { [key: string]: Json | undefined } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: Json | undefined) {
  return typeof value === 'string' && value.trim() ? value.trim() : ''
}

function plain(value: Json | undefined): string {
  if (value === null || value === undefined) return 'none'
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** details jsonb as sentences. Unknown actions fall back to "key: value" pairs so nothing is hidden. */
function describeDetails(entry: AuditLogEntry): string[] {
  const details = isRecord(entry.details) ? entry.details : {}
  const lines: string[] = []

  switch (entry.action) {
    case 'therapist.provision':
      lines.push(details.verified_now === true ? 'Verified at invitation.' : 'Created as pending verification.')
      break
    case 'therapist.verification':
      lines.push(`Changed from ${plain(details.from)} to ${plain(details.to)}.`)
      if (text(details.note)) lines.push(`Note: ${text(details.note)}`)
      break
    case 'therapist.activate':
    case 'therapist.deactivate':
      lines.push(details.to === true ? 'Account reactivated.' : 'Account deactivated.')
      if (details.from === details.to) lines.push('It was already in that state.')
      if (text(details.reason)) lines.push(`Reason: ${text(details.reason)}`)
      break
    case 'patient.assign':
      if (!details.to) lines.push(`Unassigned from ${therapistLabel(details.from)}.`)
      else if (!details.from) lines.push(`Assigned to ${therapistLabel(details.to)}.`)
      else lines.push(`Moved from ${therapistLabel(details.from)} to ${therapistLabel(details.to)}.`)
      break
    default:
      for (const [key, value] of Object.entries(details)) {
        lines.push(`${key.replace(/_/g, ' ')}: ${plain(value)}`)
      }
  }

  return lines.length > 0 ? lines : ['—']
}

async function load() {
  const token = ++requestToken
  isLoading.value = true
  error.value = ''
  try {
    const result = await fetchAuditLog({ page: page.value, pageSize: PAGE_SIZE, action: actionFilter.value || undefined })
    if (token !== requestToken) return
    entries.value = result.entries
    total.value = result.total
    hasLoaded.value = true
    // A page past the end (entries were filtered away): step back to the last real page.
    if (result.entries.length === 0 && result.total > 0 && page.value > 1) {
      page.value = Math.max(1, Math.ceil(result.total / PAGE_SIZE))
      void load()
    }
  } catch (cause) {
    if (token !== requestToken) return
    error.value = toAdminApiError(cause).message
  } finally {
    if (token === requestToken) isLoading.value = false
  }
}

function goTo(target: number) {
  page.value = target
  void load()
}

watch(actionFilter, () => {
  page.value = 1
  void load()
})

// The tab stays mounted to preserve its filter. Reconcile on return and after an inline invite.
watch([() => props.active, () => props.invites], ([active]) => {
  if (active) {
    page.value = 1
    void trackInitialData(load())
  }
}, { immediate: true })

onMounted(() => {
  // Only for turning ids into names; the log is readable without them.
  if (!store.usersLoaded && !store.usersLoading) void store.loadUsers()
  if (!store.patientsLoaded && !store.patientsLoading) void store.loadPatients()
})
</script>

<style scoped>
.audit-intro {
  align-self: flex-end;
  padding-bottom: 10px;
}
.audit-details {
  line-height: 1.55;
}
.audit-details__line {
  display: block;
  overflow-wrap: anywhere;
}
</style>
