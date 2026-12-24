<template>
  <div class="alerts-page">
    <PageHeader title="Alerts">
      <template #subtitle>
        <span v-if="isLoading && !alerts.length">Loading alerts…</span>
        <span v-else-if="error && !alerts.length">Unable to load alerts.</span>
        <span v-else>{{ unreadCount }} unresolved {{ unreadCount === 1 ? 'alert' : 'alerts' }} across your caseload.</span>
      </template>
    </PageHeader>

    <div class="toolbar">
      <div class="filters" role="group" aria-label="Filter alerts by priority">
        <button
          v-for="filter in filters"
          :key="filter.value"
          type="button"
          :aria-pressed="activeFilter === filter.value"
          @click="activeFilter = activeFilter === filter.value ? 'all' : filter.value"
        >
          <span>{{ filter.label }}</span>
          <span class="count">{{ filter.count }}</span>
        </button>
      </div>
      <label class="show-resolved">
        <input v-model="showResolved" type="checkbox" />
        Show resolved
      </label>
    </div>

    <div v-if="error" class="error" role="alert">
      <AppIcon :icon="AlertCircle" />
      <span>{{ error }}</span>
      <AppButton v-if="!alerts.length" variant="secondary" @click="loadAlerts">Retry</AppButton>
    </div>

    <div v-if="isLoading && !alerts.length" class="skeletons">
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
          <span class="priority-label">
            <AppIcon :icon="alert.level.icon" size="sm" />
            {{ alert.level.label }}
          </span>
          <time :datetime="alert.created_at" :title="dateTimeText(alert.created_at)">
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
import { onInitialLoad } from '@/startup/initialData'
import { usePortalDates } from '@/composables/usePortalDates'
import { computed, onBeforeUnmount, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { AlertCircle, AlertTriangle, ArrowRight, Check, CheckCircle, Info, ListFilter } from 'lucide-vue-next'
import AppButton from '@/components/shared/AppButton.vue'
import AppCard from '@/components/shared/AppCard.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { useAlertStore } from '@/stores/alertStore'

const { shortDateText, dateTimeText } = usePortalDates()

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
  return shortDateText(date)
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

onInitialLoad(loadAlerts)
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

[data-priority="high"] {
  --priority-ink: var(--status-danger-text);
  --priority-accent: var(--error);
}
[data-priority="moderate"] {
  --priority-ink: var(--status-warning-text);
  --priority-accent: var(--warning);
}
[data-priority="low"] {
  --priority-ink: var(--status-info-text);
  --priority-accent: var(--info);
}

.toolbar, .show-resolved, .filters button,
.priority, .priority-label, .identity, .actions, .patient-link, .resolved, .error {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}
.toolbar {
  justify-content: space-between;
  gap: var(--spacing-4);
  padding: 0 4px 0 0;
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
  color: var(--primary-text);
  background: var(--primary-light);
  font-weight: 700;
}
.filters button:focus-visible, .patient-link:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}
.count {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  color: var(--text-muted);
}
[aria-pressed="true"] .count { color: inherit; }
.show-resolved { min-height: 44px; cursor: pointer; color: var(--text-secondary); }
.show-resolved input { width: 18px; height: 18px; accent-color: var(--color-primary-solid); }

.skeletons { display: grid; gap: var(--spacing-3); }
.alert-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow: clip;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}
.alert-item {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--spacing-5);
  padding: 22px 24px;
  overflow-wrap: anywhere;
}
.alert-item + .alert-item { border-top: 1px solid var(--border); }
.alert-item[data-priority="high"]:not(.is-resolved) {
  background-color: color-mix(in srgb, var(--error) 6%, var(--bg-card));
}
.priority {
  align-items: flex-start;
  flex-direction: column;
  gap: 6px;
}
.priority-label {
  gap: 6px;
  min-height: 30px;
  padding: 3px 9px;
  border: 1px solid color-mix(in srgb, var(--priority-accent, var(--text-muted)) 36%, transparent);
  border-radius: var(--radius-md);
  background-color: color-mix(in srgb, var(--priority-accent, var(--text-muted)) 7%, var(--bg-card));
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--priority-ink, var(--text-secondary));
}
[data-priority="high"]:not(.is-resolved) .priority-label {
  font-weight: 700;
  border-color: color-mix(in srgb, var(--error) 55%, transparent);
  background-color: color-mix(in srgb, var(--error) 15%, var(--bg-card));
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
.is-resolved .priority-label {
  color: var(--text-muted);
  background-color: transparent;
  border-color: var(--border);
}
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
  .alert-item { grid-template-columns: 112px minmax(0, 1fr); align-items: start; row-gap: 12px; }
  .actions, .resolved { grid-column: 2; }
  .patient-link { padding-left: 0; }
}
@container alerts (max-width: 740px) {
  .toolbar { flex-direction: column; align-items: stretch; padding: 0; gap: 4px; }
  .filters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .filters button { padding-inline: 2px; }
  .show-resolved { justify-content: flex-end; padding-inline: 8px; }
}
@container alerts (max-width: 580px) {
  .alert-item { grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 20px 16px; }
  .priority { flex-direction: row; align-items: center; justify-content: space-between; }
  .identity { flex-direction: column; align-items: flex-start; }
  .category { padding: 0; border: 0; }
  .actions, .resolved { grid-column: 1; padding-top: 4px; }
  .actions { justify-content: space-between; }
  .patient-link, .actions .app-button { padding-inline: 6px; gap: 5px; }
  .filters button { gap: 5px; overflow-wrap: anywhere; }
  .filters { grid-template-columns: 0.75fr 1fr 1.45fr 0.8fr; }
}
@container alerts (max-width: 350px) {
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .actions { flex-direction: column; align-items: stretch; }
}
</style>
