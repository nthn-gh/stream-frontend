<template>
  <div class="dashboard">
    <!-- Add Patient Modal -->
    <AddPatientModal
      :isOpen="showAddPatientModal"
      :therapistId="authStore.therapistProfile?.id || ''"
      @close="showAddPatientModal = false"
      @patientAdded="loadDashboard"
    />

    <PageHeader title="Dashboard">
      <template #actions>
        <AppButton variant="secondary" @click="$router.push('/assign-exercise')">
          <AppIcon :icon="ClipboardCheck" size="sm" /> Assign Exercise
        </AppButton>
        <AppButton @click="showAddPatientModal = true">
          <AppIcon :icon="UserPlus" size="sm" /> Add Patient
        </AppButton>
      </template>
    </PageHeader>

    <!-- Stat Cards -->
    <div class="stats-grid" aria-label="Caseload summary" role="group">
      <StatCard
        summary
        :value="String(stats.totalPatients)"
        label="Total patients"
        icon-bg="var(--primary-light)"
        to="/patients"
        link-text="View patient list"
      >
        <template #icon><AppIcon :icon="Users" /></template>
      </StatCard>
      <StatCard
        summary
        :value="sessionsLoading ? '…' : sessionError ? '—' : String(sessionsTodayCount)"
        label="Sessions today"
        to="/patients"
        link-text="View patients"
        icon-bg="var(--status-active-bg)"
        icon-color="var(--status-active-text)"
      >
        <template #icon><AppIcon :icon="Activity" /></template>
      </StatCard>
      <StatCard
        summary
        :value="String(stats.pendingReviews)"
        label="Needs attention"
        :to="{ path: '/patients', query: { status: 'needs_attention' } }"
        link-text="Review patients"
        :icon-bg="stats.pendingReviews ? 'var(--status-warning-bg)' : 'var(--bg-input)'"
        :icon-color="stats.pendingReviews ? 'var(--status-warning-text)' : 'var(--text-muted)'"
      >
        <template #icon><AppIcon :icon="ClipboardCheck" /></template>
      </StatCard>
      <StatCard
        summary
        :value="String(unreadCount)"
        label="Unread alerts"
        to="/alerts"
        link-text="View alerts"
        :icon-bg="unreadCount ? 'var(--status-danger-bg)' : 'var(--bg-input)'"
        :icon-color="unreadCount ? 'var(--status-danger-text)' : 'var(--text-muted)'"
      >
        <template #icon><AppIcon :icon="Bell" /></template>
      </StatCard>
    </div>

    <div class="dashboard-body">
      <PatientDirectory
        compact
        :patients="patients"
        :loading="isLoading"
        :failed="!!patientStore.error"
      />
      <aside class="activity" aria-label="Caseload activity">
        <section>
          <div class="section-heading">
            <h2><AppIcon :icon="Bell" size="sm" /> Recent alerts</h2>
            <RouterLink to="/alerts">View all</RouterLink>
          </div>
          <p v-if="alertStore.isLoading" role="status">Loading alerts…</p>
          <p v-else-if="alertStore.error" role="alert">Unable to load alerts.</p>
          <p v-else-if="!recentAlerts.length">No unresolved alerts.</p>
          <div
            v-for="alert in recentAlerts"
            :key="alert.id"
            class="alert-row"
            :style="{ borderLeftColor: alert.color }"
          >
            <strong>{{ alert.patient }}</strong> · {{ alert.time }}
            <p>{{ alert.text }}</p>
          </div>
        </section>
        <section>
          <h2><AppIcon :icon="Activity" size="sm" /> Sessions today</h2>
          <p v-if="sessionsLoading" role="status">Loading sessions…</p>
          <div v-else-if="sessionError" role="alert">
            <p>Unable to load today's sessions.</p>
            <AppButton variant="secondary" @click="loadDashboard">Retry</AppButton>
          </div>
          <p v-else-if="!todaySessions.length">No sessions recorded today.</p>
          <RouterLink
            v-for="session in todaySessions"
            :key="session.id"
            class="session-row"
            :to="'/patients/' + session.patientId"
          >
            <span>{{ session.name }}</span>
            <time :datetime="session.completedAt ?? undefined">{{ timeText(session.completedAt) }}</time>
            <AppIcon :icon="ChevronRight" size="sm" />
          </RouterLink>
        </section>
        <RouterLink class="reports" to="/reports">
          <AppIcon :icon="FileText" size="sm" /> Generate report
          <AppIcon :icon="ChevronRight" size="sm" />
        </RouterLink>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onInitialLoad, trackInitialData } from '@/startup/initialData'
import { usePortalDates } from '@/composables/usePortalDates'
import { ref, computed } from 'vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/authStore'
import { usePatientStore } from '@/stores/patientStore'
import { useAlertStore } from '@/stores/alertStore'
import { useMessageStore } from '@/stores/messageStore'
import { storeToRefs } from 'pinia'
import PatientDirectory from '@/components/shared/PatientDirectory.vue'
import AppButton from '@/components/shared/AppButton.vue'
import StatCard from '@/components/shared/StatCard.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import {
  Activity,
  Bell,
  ChevronRight,
  ClipboardCheck,
  FileText,
  UserPlus,
  Users,
} from 'lucide-vue-next'
import PageHeader from '@/components/shared/PageHeader.vue'
import AddPatientModal from '@/components/modals/AddPatientModal.vue'

const { shortDateText, timeText } = usePortalDates()

const authStore = useAuthStore()
const patientStore = usePatientStore()
const alertStore = useAlertStore()
const messageStore = useMessageStore()

const { patients, isLoading } = storeToRefs(patientStore)
const { alerts, unreadCount } = storeToRefs(alertStore)

const sessionsTodayCount = ref(0)
const sessionsLoading = ref(true)
const sessionError = ref(false)
const todaySessions = ref<{ id: string; patientId: string; name: string; completedAt: string | null }[]>([])
const showAddPatientModal = ref(false)

const stats = computed(() => {
  const totalPatients = patients.value.length
  const pendingReviews = patients.value.filter((p) => p.status === 'needs_attention').length

  return {
    totalPatients,
    pendingReviews,
  }
})

const recentAlerts = computed(() => {
  return alerts.value
    .filter((a) => !a.resolved)
    .slice(0, 3)
    .map((alert) => ({
      id: alert.id,
      text: alert.message,
      patient: alert.patient?.name || 'Unknown',
      time: formatTimestamp(alert.created_at),
      color:
        alert.priority === 'high'
          ? 'var(--error)'
          : alert.priority === 'moderate'
            ? 'var(--warning)'
            : 'var(--info)',
    }))
})

const formatTimestamp = (timestamp: string | null) => {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffHours < 1) return 'Just now'
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return shortDateText(date)
}

// Fetch the total and the four latest rows together so the card and list cannot disagree.
let dashboardRequest = 0
async function loadDashboard() {
  const request = ++dashboardRequest
  sessionsLoading.value = true
  sessionError.value = false
  todaySessions.value = []
  sessionsTodayCount.value = 0
  await patientStore.fetchPatients()
  if (request !== dashboardRequest) return
  if (patientStore.error) {
    sessionError.value = true
    sessionsLoading.value = false
    return
  }
  void trackInitialData(alertStore.fetchAlerts({ resolved: false }))
  void trackInitialData(messageStore.fetchAllThreads())
  try {
    const names = new Map(patients.value.map(patient => [patient.id, patient.name]))
    if (!names.size) return
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    const { data, count, error } = await supabase
      .from('sessions')
      .select('id,patient_id,completed_at', { count: 'exact' })
      .in('patient_id', [...names.keys()])
      .eq('status', 'completed')
      .gte('completed_at', start.toISOString())
      .lt('completed_at', end.toISOString())
      .order('completed_at', { ascending: false })
      .limit(4)
    if (request !== dashboardRequest) return
    if (error || !data || count == null) {
      sessionError.value = true
      return
    }
    sessionsTodayCount.value = count
    todaySessions.value = data.map(row => ({
      id: row.id,
      patientId: row.patient_id,
      completedAt: row.completed_at,
      name: names.get(row.patient_id) ?? 'Patient',
    }))
  } catch {
    if (request === dashboardRequest) sessionError.value = true
  } finally {
    if (request === dashboardRequest) sessionsLoading.value = false
  }
}

onInitialLoad(loadDashboard)
</script>

<style scoped>
.dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  --page-gap: var(--spacing-5);
  gap: var(--page-gap);
}
.activity {
  border: 1px solid var(--border);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
  border-radius: var(--radius-lg);
}
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: clamp(10px, 1.2vw, 20px);
}

.dashboard-body {
  display: grid;
  align-items: start;
  gap: var(--spacing-4);
  grid-template-columns: minmax(0, 1fr) clamp(270px, 24%, 330px);
}
.activity {
  min-width: 0;
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}
.activity section {
  padding: var(--spacing-5);
}
.activity section + section,
.reports {
  border-top: 1px solid var(--border);
}
h2 {
  font-size: 16px;
  font-weight: 650;
  display: flex;
  align-items: center;
  gap: 8px;
}
.section-heading,
.reports,
.session-row {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}
.section-heading,
.session-row {
  justify-content: space-between;
}
.activity a {
  color: var(--primary-text);
  font-weight: 600;
  display: flex;
  align-items: center;
  min-height: 44px;
}
.session-row {
  overflow-wrap: anywhere;
}
.session-row time {
  margin-left: auto;
  white-space: nowrap;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
.activity a:hover {
  text-decoration: underline;
}
.section-heading a {
  margin-block: -8px;
}
.activity p {
  color: var(--text-secondary);
  margin-top: var(--spacing-2);
}
.alert-row {
  margin-top: var(--spacing-4);
  padding-left: var(--spacing-3);
  border-left: 3px solid;
}
.reports {
  background: color-mix(in srgb, var(--primary-light) 38%, var(--bg-card));
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  padding: var(--spacing-3) var(--spacing-5);
}
.reports :last-child {
  margin-left: auto;
}
@media (max-width: 1280px) {
  .dashboard-body {
    grid-template-columns: minmax(0, 1fr);
  }
  .activity {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .activity section + section {
    border: none;
    border-left: 1px solid var(--border);
  }
  .reports {
    grid-column: 1 / -1;
  }
}
@media (max-width: 800px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 600px) {
  .activity {
    display: block;
  }
  .activity section + section {
    border-left: none;
    border-top: 1px solid var(--border);
  }
}
</style>
