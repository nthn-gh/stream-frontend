<template>
  <div class="alerts-page">
    <PageHeader title="Alerts">
      <template #subtitle>
        <span v-if="isLoading && !alerts.length">Loading alerts…</span>
        <span v-else-if="error && !alerts.length">Unable to load alerts.</span>
        <span v-else>{{ unreadCount }} unresolved {{ unreadCount === 1 ? 'alert' : 'alerts' }} across your caseload.</span>
      </template>
    </PageHeader>

    <AppCard class="toolbar">
      <div class="filters" role="group" aria-label="Filter alerts by priority">
        <button
          v-for="filter in filters"
          :key="filter.value"
          type="button"
          :data-priority="filter.value"
          :aria-pressed="activeFilter === filter.value"
          @click="activeFilter = activeFilter === filter.value ? 'all' : filter.value"
        >
          <span class="filter-label">
            <span v-if="filter.value !== 'all'" class="dot" aria-hidden="true"></span>
            {{ filter.label }}
          </span>
          <span class="count">{{ filter.count }}</span>
        </button>
      </div>
      <label class="show-resolved">
        <input v-model="showResolved" type="checkbox" />
        Show resolved
      </label>
    </AppCard>

    <div v-if="error" class="error" role="alert">
      <AppIcon :icon="AlertCircle" />
      <span>{{ error }}</span>
      <AppButton v-if="!alerts.length" variant="secondary" @click="loadAlerts">Retry</AppButton>
    </div>

    <div v-if="isLoading && !alerts.length" class="alert-list">
      <AppSkeleton v-for="n in 3" :key="n" variant="card" height="106px" />
    </div>

    <ul v-else-if="displayedAlerts.length" class="alert-list" aria-label="Patient alerts">
      <li
        v-for="alert in displayedAlerts"
        :key="alert.id"
        class="alert-item"
        :class="{ 'is-resolved': alert.resolved }"
        :data-priority="alert.priority"
      >
        <div class="priority">
          <span class="badge">
            <AppIcon :icon="alert.level.icon" size="sm" />
            {{ alert.level.label }}
          </span>
          <time :datetime="alert.created_at" :title="new Date(alert.created_at).toLocaleString()">
            {{ formatTimestamp(alert.created_at) }}
          </time>
        </div>

        <div class="details">
          <div class="identity">
            <h2>{{ alert.patient?.name || 'Unknown patient' }}</h2>
            <span class="category">{{ typeLabels[alert.type] || 'Patient alert' }}</span>
          </div>
          <p>{{ alert.message }}</p>
        </div>

        <div v-if="alert.resolved" class="resolved">
          <AppIcon :icon="CheckCircle" size="sm" />
          Resolved
        </div>
        <div v-else class="actions">
          <RouterLink class="patient-link" :to="`/patients/${alert.patient_id}`">
            View patient <AppIcon :icon="ArrowRight" size="sm" />
          </RouterLink>
          <AppButton
            variant="secondary"
            :loading="resolvingId === alert.id"
            :disabled="resolvingId !== null"
            @click="handleResolve(alert.id)"
          >
            <AppIcon v-if="resolvingId !== alert.id" :icon="Check" size="sm" />
            Mark resolved
          </AppButton>
        </div>
      </li>
    </ul>

    <AppCard v-else-if="!error" class="empty" role="status">
      <AppIcon :icon="activeFilter === 'all' ? CheckCircle : ListFilter" size="lg" />
      <h2>{{ activeFilter === 'all' ? 'No alerts to show' : 'No matching alerts' }}</h2>
      <p v-if="activeFilter === 'all'">New alerts will appear here.</p>
      <AppButton v-else variant="secondary" @click="activeFilter = 'all'">Clear priority filter</AppButton>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { AlertCircle, AlertTriangle, ArrowRight, Check, CheckCircle, Info, ListFilter } from 'lucide-vue-next'
import AppButton from '@/components/shared/AppButton.vue'
import AppCard from '@/components/shared/AppCard.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { useAlertStore } from '@/stores/alertStore'

const alertStore = useAlertStore()
const { alerts, unreadCount, isLoading, error } = storeToRefs(alertStore)

// Priority is independent of the event that triggered the alert.
const priorities = [
  { value: 'high', label: 'High', icon: AlertTriangle },
  { value: 'moderate', label: 'Moderate', icon: AlertCircle },
  { value: 'low', label: 'Low', icon: Info },
] as const
const typeLabels: Record<string, string> = {
  missed_session: 'Missed session',
  low_performance: 'Low performance',
  technical_issue: 'Technical issue',
}
const activeFilter = ref<'all' | (typeof priorities)[number]['value']>('all')
const showResolved = ref(false)
const resolvingId = ref<string | null>(null)

const visibleAlerts = computed(() => showResolved.value ? alerts.value : alerts.value.filter((a) => !a.resolved))
const filters = computed(() => [
  { value: 'all' as const, label: 'All', count: visibleAlerts.value.length },
  ...priorities.map(({ value, label }) => ({
    value,
    label,
    count: visibleAlerts.value.filter((a) => a.priority === value).length,
  })),
])
const displayedAlerts = computed(() => visibleAlerts.value
  .filter((a) => activeFilter.value === 'all' || a.priority === activeFilter.value)
  .map((a) => ({
    ...a,
    level: priorities.find((level) => level.value === a.priority) ?? { label: 'Unspecified', icon: Info },
  })),
)

function formatTimestamp(timestamp: string) {
  const date = new Date(timestamp)
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

async function handleResolve(alertId: string) {
  resolvingId.value = alertId
  try {
    await alertStore.resolveAlert(alertId)
  } finally {
    resolvingId.value = null
  }
}

async function loadAlerts() {
  await alertStore.fetchAlerts()
  alertStore.subscribeRealtime()
}

onMounted(loadAlerts)
onBeforeUnmount(() => alertStore.unsubscribeRealtime())
</script>

<style scoped>
.alerts-page {
  container: alerts / inline-size;
  --page-gap: var(--spacing-5);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--page-gap);
  color: var(--text-primary);
}

[data-priority] {
  --accent: var(--primary);
  --tint: var(--primary-light);
  --ink: var(--primary-text);
}
[data-priority="high"] {
  --accent: var(--error);
  --tint: var(--status-danger-bg);
  --ink: var(--status-danger-text);
}
[data-priority="moderate"] {
  --accent: var(--warning);
  --tint: var(--status-warning-bg);
  --ink: var(--status-warning-text);
}
[data-priority="low"] {
  --accent: var(--info);
  --tint: var(--status-info-bg);
  --ink: var(--status-info-text);
}

.alerts-page .toolbar, .show-resolved, .filter-label, .filters button,
.priority, .badge, .identity, .actions, .patient-link, .resolved, .error {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}
.alerts-page .toolbar {
  justify-content: space-between;
  gap: var(--spacing-4);
  padding: 8px 18px 8px 8px;
  font-size: var(--font-size-sm);
}
.filters {
  display: flex;
  gap: 4px;
}
.filters button {
  min-height: 44px;
  padding: 6px 14px;
  border-radius: 10px;
  font-weight: 600;
  color: var(--text-secondary);
  justify-content: center;
}
.filters button:hover, .patient-link:hover { background: var(--bg-hover); }
.filters button[aria-pressed="true"] {
  color: var(--ink);
  background: var(--tint);
  box-shadow: inset 0 -3px var(--ink);
}
.filters button:focus-visible, .patient-link:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
}
.count {
  border-radius: 7px;
  padding: 2px 7px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  background: var(--bg-input);
  color: var(--text-secondary);
}
[aria-pressed="true"] .count { background: var(--bg-card); color: var(--ink); }
.show-resolved { min-height: 44px; cursor: pointer; color: var(--text-secondary); }
.show-resolved input { width: 18px; height: 18px; accent-color: var(--color-primary-solid); }

.alert-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--spacing-3);
  list-style: none;
  margin: 0;
  padding: 0;
}
.alert-item {
  position: relative;
  display: grid;
  grid-template-columns: 124px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--spacing-5);
  padding: 20px 22px 20px 24px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  overflow-wrap: anywhere;
}
.alert-item::before {
  content: '';
  position: absolute;
  inset: 12px auto 12px 0;
  width: 5px;
  background: var(--accent);
  border-radius: 0 5px 5px 0;
}
.priority {
  align-items: flex-start;
  flex-direction: column;
  gap: 6px;
}
.badge {
  gap: 6px;
  padding: 5px 10px;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  background: var(--tint);
  border-radius: 8px;
}
time, .category { font-size: var(--font-size-sm); color: var(--text-muted); }
.identity { flex-wrap: wrap; gap: 4px 12px; }
h2 { font-size: var(--font-size-lg); font-weight: 700; line-height: 1.4; }
.category { border-left: 1px solid var(--border); padding-left: 12px; }
.details p {
  margin-top: 6px;
  font-size: 15px;
  line-height: 1.55;
  color: var(--text-secondary);
  white-space: pre-wrap;
}
.patient-link {
  color: var(--primary-text);
  justify-content: center;
  font-size: var(--font-size-sm);
  font-weight: 600;
  min-height: 44px;
  padding-inline: 12px;
  border-radius: 10px;
}
.actions .app-button { min-height: 44px; height: auto; padding-block: 8px; }
.is-resolved { box-shadow: none; background: var(--bg-app); }
.resolved { color: var(--status-active-text); font-weight: 600; font-size: var(--font-size-sm); }
.empty {
  display: grid;
  justify-items: center;
  gap: var(--spacing-3);
  padding-block: 48px;
  color: var(--text-secondary);
}
.empty > .app-icon { color: var(--primary-text); }
.error {
  padding: var(--spacing-4);
  color: var(--status-danger-text);
  background: var(--status-danger-bg);
  border-radius: var(--radius-lg);
  overflow-wrap: anywhere;
}
.error .app-button { margin-left: auto; }

@container alerts (max-width: 930px) {
  .alert-item { grid-template-columns: 124px minmax(0, 1fr); align-items: start; row-gap: 12px; }
  .actions, .resolved { grid-column: 2; }
  .patient-link { padding-left: 0; }
}
@container alerts (max-width: 740px) {
  .alerts-page .toolbar { flex-direction: column; align-items: stretch; padding: 8px 8px 0; gap: 4px; }
  .filters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .filters button { padding-inline: 2px; }
  .show-resolved { justify-content: flex-end; padding-inline: 8px; }
}
@container alerts (max-width: 580px) {
  .alert-item { grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 16px 16px 16px 20px; }
  .priority { flex-direction: row; align-items: center; justify-content: space-between; }
  .identity { flex-direction: column; align-items: flex-start; }
  .category { padding: 0; border: 0; }
  .actions, .resolved { grid-column: 1; border-top: 1px solid var(--border); padding-top: 12px; }
  .actions { justify-content: space-between; }
  .patient-link, .actions .app-button { padding-inline: 6px; gap: 5px; }
  .filters button { flex-direction: column; gap: 4px; overflow-wrap: anywhere; }
  .filters { grid-template-columns: 0.75fr 1fr 1.45fr 0.8fr; }
}
@container alerts (max-width: 350px) {
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .filters button { flex-direction: row; }
  .actions { flex-direction: column; align-items: stretch; }
}
</style>
