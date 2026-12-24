<template>
  <div class="overview" :aria-busy="store.overviewLoading">
    <div class="snapshot">
      <p class="adm-note" role="status">
        <template v-if="store.overviewLoading && !overview">Loading platform activity…</template>
        <template v-else-if="overview"
          >Updated {{ formatDateTime(overview.generated_at) }}</template
        >
      </p>
      <AppButton variant="secondary" :loading="store.overviewLoading" @click="store.loadOverview()">
        <AppIcon v-if="!store.overviewLoading" :icon="RefreshCw" size="sm" /> Refresh
      </AppButton>
    </div>
    <div v-if="store.overviewError" class="adm-banner adm-banner--error" role="alert">
      <span
        >{{ overview ? 'These figures may be out of date.' : 'Platform figures are unavailable.' }}
        {{ store.overviewError }}</span
      >
      <AppButton variant="secondary" :disabled="store.overviewLoading" @click="store.loadOverview()"
        >Try again</AppButton
      >
    </div>
    <div v-if="!overview && store.overviewLoading" class="totals" aria-hidden="true">
      <div v-for="n in 4" :key="n" class="adm-loading">
        <AppSkeleton variant="text" width="60%" />
        <AppSkeleton variant="text" width="30%" height="32px" />
      </div>
    </div>
    <template v-else-if="overview">
      <div
        v-if="!overview.users_by_role.therapist && !overview.patients.total"
        class="adm-banner adm-banner--info"
      >
        No therapists or patients yet. Invite a therapist to get started.
      </div>
      <div class="totals">
        <StatCard
          summary
          label="Total patients"
          :value="formatCount(overview.patients.total)"
          :to="{ path: '/admin', query: { tab: 'patients', unassigned: '0' } }"
          link-text="View patients"
          icon-bg="var(--primary-light)"
        >
          <template #icon><AppIcon :icon="Users" /></template>
        </StatCard>
        <StatCard
          summary
          label="Unassigned"
          :value="formatCount(overview.patients.unassigned)"
          :to="{ path: '/admin', query: { tab: 'patients', unassigned: '1' } }"
          link-text="Assign therapists"
          icon-bg="var(--primary-light)"
        >
          <template #icon><AppIcon :icon="UserRoundSearch" /></template>
        </StatCard>
        <StatCard
          summary
          label="Pending verification"
          :value="formatCount(overview.therapists.pending)"
          :to="{ path: '/admin', query: { tab: 'therapists', status: 'pending' } }"
          link-text="Review pending"
          :icon-bg="overview.therapists.pending ? 'var(--status-warning-bg)' : 'var(--bg-input)'"
          :icon-color="
            overview.therapists.pending ? 'var(--status-warning-text)' : 'var(--text-secondary)'
          "
        >
          <template #icon><AppIcon :icon="Clock" /></template>
        </StatCard>
        <StatCard
          summary
          label="Stuck sessions"
          :value="formatCount(overview.sessions.stuck)"
          :icon-bg="overview.sessions.stuck ? 'var(--status-danger-bg)' : 'var(--bg-input)'"
          :icon-color="
            overview.sessions.stuck ? 'var(--status-danger-text)' : 'var(--text-secondary)'
          "
        >
          <template #icon><AppIcon :icon="TimerReset" /></template>
        </StatCard>
      </div>

      <div class="panels">
        <AppCard class="panel">
          <div class="panel-heading">
            <h2>Therapist accounts</h2>
            <RouterLink
              class="directory"
              :to="{ path: '/admin', query: { tab: 'therapists', status: 'all' } }"
            >
              View all <AppIcon :icon="ArrowRight" size="sm" />
            </RouterLink>
          </div>
          <p class="adm-note">Only verified, active therapists can access patient records.</p>
          <div class="status-list">
            <StatCard
              v-for="item in statuses"
              :key="item.key"
              class="status-row"
              :label="item.label"
              :value="formatCount(item.count)"
              :to="{ path: '/admin', query: { tab: 'therapists', status: item.key } }"
              :link-text="'View ' + item.label.toLowerCase()"
              icon-bg="transparent"
              :icon-color="item.color"
            >
              <template #icon><AppIcon :icon="item.icon" /></template>
            </StatCard>
          </div>
        </AppCard>
        <AppCard class="panel activity">
          <h2>Patient and session activity</h2>
          <p class="adm-note">Stuck sessions have been in progress for over two hours.</p>
          <div class="measures">
            <div v-for="metric in measures" :key="metric.label">
              <div class="measure-title">
                <span>{{ metric.label }}</span>
                <span
                  ><strong>{{ formatCount(metric.value) }}</strong> of
                  {{ formatCount(metric.total) }}</span
                >
              </div>
              <div class="track" aria-hidden="true">
                <span
                  :style="{
                    width: (metric.total ? (metric.value / metric.total) * 100 : 0) + '%',
                    background: metric.color,
                  }"
                />
              </div>
            </div>
          </div>
          <p class="adm-note">
            No app account yet · {{ formatCount(overview.patients.unclaimed) }}
          </p>
        </AppCard>
      </div>
    </template>

    <!-- Message totals are independent of the overview request. Never request message bodies. -->
    <AppCard v-if="messages || store.messageStatsError" class="panel">
      <div class="panel-heading">
        <h2>Messages</h2>
        <p v-if="messages" class="adm-note">
          {{
            messages.last_sent
              ? 'Last sent ' + formatDateTime(messages.last_sent)
              : 'No messages yet'
          }}
        </p>
      </div>
      <div v-if="store.messageStatsError" class="adm-banner adm-banner--error" role="alert">
        <span
          >{{ messages ? 'Message counts may be out of date.' : 'Message counts are unavailable.' }}
          {{ store.messageStatsError }}</span
        >
      </div>
      <dl v-if="messages" class="message-stats">
        <div>
          <dt>Total messages</dt>
          <dd>{{ formatCount(messages.total) }}</dd>
        </div>
        <div>
          <dt>Unread</dt>
          <dd>{{ formatCount(messages.unread) }}</dd>
        </div>
        <div>
          <dt>Sent in the last 24 hours</dt>
          <dd>{{ formatCount(messages.last_24h) }}</dd>
        </div>
      </dl>
      <p class="adm-note">Administrators can see counts only. Message content stays private.</p>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
import { trackInitialData } from '@/startup/initialData'
import { computed, onMounted } from 'vue'
import {
  ArrowRight,
  Clock,
  CircleSlash,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  TimerReset,
  Users,
  UserRoundSearch,
} from 'lucide-vue-next'
import { useAdminStore } from '@/stores/adminStore'
import AppButton from '@/components/shared/AppButton.vue'
import AppCard from '@/components/shared/AppCard.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import StatCard from '@/components/shared/StatCard.vue'
import { formatCount, formatDateTime } from './format'

const store = useAdminStore()
const overview = computed(() => store.overview)
const messages = computed(() => store.messageStats)
const statuses = computed(() => {
  const counts = overview.value?.therapists
  if (!counts) return []
  return [
    {
      key: 'pending',
      label: 'Pending verification',
      count: counts.pending,
      icon: Clock,
      color: 'var(--status-warning-text)',
    },
    {
      key: 'verified',
      label: 'Verified',
      count: counts.verified,
      icon: ShieldCheck,
      color: 'var(--status-active-text)',
    },
    {
      key: 'rejected',
      label: 'Rejected',
      count: counts.rejected,
      icon: ShieldX,
      color: 'var(--status-danger-text)',
    },
    {
      key: 'deactivated',
      label: 'Deactivated',
      count: counts.inactive,
      icon: CircleSlash,
      color: 'var(--text-muted)',
    },
  ]
})
const measures = computed(() => {
  if (!overview.value) return []
  const { patients, sessions } = overview.value
  return [
    {
      label: 'Assigned patients',
      value: patients.total - patients.unassigned,
      total: patients.total,
      color: 'var(--primary)',
    },
    {
      label: 'Patients with app accounts',
      value: patients.total - patients.unclaimed,
      total: patients.total,
      color: 'var(--teal)',
    },
    {
      label: 'Completed sessions',
      value: sessions.completed,
      total: sessions.total,
      color: 'var(--primary)',
    },
  ]
})
onMounted(() => {
  void trackInitialData(store.loadOverview())
})
</script>

<style scoped>
.overview,
.totals,
.panels {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--spacing-5);
  font-variant-numeric: tabular-nums;
}
.snapshot,
.panel-heading,
.measure-title,
.directory {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.snapshot .app-button,
.directory {
  flex: none;
}
.panel-heading {
  flex-wrap: wrap;
  gap: 6px 12px;
}
h2 {
  font-size: 18px;
  line-height: 1.4;
  font-weight: 700;
}
.directory {
  color: var(--primary-text);
  font-size: 14px;
  font-weight: 600;
  min-height: 44px;
  margin-block: -9px;
}
.directory:hover {
  text-decoration: underline;
}
.panel > .adm-note {
  margin-top: 5px;
}
.totals {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.totals :deep(.stat-card) {
  grid-template-rows: 1fr auto;
}
.totals :deep(.stat-card:not(a):hover) {
  background: var(--bg-card);
  border-color: var(--border);
}
.status-list {
  margin-top: 14px;
}
.status-row.stat-card {
  gap: 10px;
  border: 0;
  border-top: 1px solid var(--border);
  border-radius: 0;
  box-shadow: none;
  min-width: 0;
  padding: 12px 0;
  min-height: 50px;
}
.status-row :deep(.stat-link) {
  display: none;
}
.status-row :deep(.stat-icon) {
  display: flex;
  width: 20px;
  height: 20px;
}
.status-row :deep(.stat-icon svg) {
  width: 18px;
  height: 18px;
}
.status-row :deep(.stat-value) {
  font-size: 16px;
  line-height: 1.4;
}
.status-row::after {
  content: '';
  width: 7px;
  height: 7px;
  border-top: 1.5px solid var(--text-muted);
  border-right: 1.5px solid var(--text-muted);
  transform: rotate(45deg);
  margin: 0 5px 0 8px;
}
.status-row:hover :deep(.stat-label) {
  color: var(--primary-text);
  text-decoration: underline;
}
.activity {
  display: flex;
  flex-direction: column;
}
.measures {
  display: grid;
  align-content: space-evenly;
  gap: 18px;
  flex: 1;
  margin: 20px 0;
}
.measure-title {
  color: var(--text-secondary);
  font-size: 14px;
  gap: 12px;
}
.measure-title span:last-child {
  flex: none;
}
.measure-title strong {
  color: var(--text-primary);
}
.track {
  margin-top: 9px;
  height: 7px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--border) 68%, var(--bg-card));
  overflow: hidden;
}
.track span {
  display: block;
  height: 100%;
  border-radius: inherit;
}
.message-stats {
  margin: 16px 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.message-stats > div {
  border-left: 1px solid var(--border);
  padding-left: 20px;
}
.message-stats > div:first-child {
  border: none;
  padding: 0;
}
dt {
  font-size: 14px;
  color: var(--text-secondary);
}
dd {
  font-size: 23px;
  font-weight: 700;
  margin-top: 4px;
}
@container admin (min-width:760px) {
  .panels {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container admin (min-width:900px) {
  .totals {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
  }
}
@container admin (max-width:560px) {
  .message-stats {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
  .message-stats > div,
  .message-stats > div:first-child {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: none;
    padding: 6px 0;
  }
  dd {
    font-size: 18px;
    margin: 0;
  }
  .totals :deep(.stat-card) {
    padding: 12px;
  }
  .totals :deep(.stat-icon) {
    display: none;
  }
  .totals :deep(.stat-body),
  .totals :deep(.stat-value) {
    grid-column: 1/-1;
  }
}
</style>
