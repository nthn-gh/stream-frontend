<template>
  <div :aria-busy="store.overviewLoading">
    <div class="adm-toolbar">
      <p class="adm-note" role="status" aria-live="polite">
        <template v-if="store.overviewLoading && !overview">Loading platform figures…</template>
        <template v-else-if="overview">Figures as of {{ formatDateTime(overview.generated_at) }}</template>
      </p>
      <AppButton variant="secondary" size="small" :loading="store.overviewLoading" @click="store.loadOverview()">
        Refresh
      </AppButton>
    </div>

    <div v-if="store.overviewError" class="adm-banner adm-banner--error" role="alert">
      <span>
        {{ overview ? 'These figures could not be refreshed and may be out of date.' : 'The platform figures could not be loaded.' }}
        {{ store.overviewError }}
      </span>
      <AppButton variant="secondary" size="small" :disabled="store.overviewLoading" @click="store.loadOverview()">
        Try again
      </AppButton>
    </div>

    <!-- First load -->
    <div v-if="!overview && store.overviewLoading" class="adm-tiles" aria-hidden="true">
      <div v-for="n in 6" :key="n" class="adm-loading overview-skeleton">
        <AppSkeleton variant="text" width="60%" />
        <AppSkeleton variant="text" width="30%" height="32px" />
      </div>
    </div>

    <template v-else-if="overview">
      <div v-if="isEmpty" class="adm-banner adm-banner--info">
        <span>No therapists or patients yet. Invite a therapist to get started.</span>
      </div>

      <section class="adm-section" aria-labelledby="overview-therapists">
        <div class="adm-section__head">
          <h2 id="overview-therapists" class="adm-section__title">Therapists</h2>
          <p class="adm-note">Only verified, active therapists can see patient data.</p>
        </div>
        <div class="adm-tiles">
          <StatCard
            label="Pending verification"
            :value="formatCount(overview.therapists.pending)"
            :to="{ path: '/admin', query: { tab: 'therapists', status: 'pending' } }"
            link-text="Review pending"
            :icon-bg="overview.therapists.pending > 0 ? 'var(--status-warning-bg)' : undefined"
            :icon-color="overview.therapists.pending > 0 ? 'var(--status-warning-text)' : undefined"
          >
            <template #icon><AppIcon :icon="Clock" /></template>
          </StatCard>
          <StatCard
            label="Verified"
            :value="formatCount(overview.therapists.verified)"
            :to="{ path: '/admin', query: { tab: 'therapists', status: 'verified' } }"
            link-text="View verified"
          >
            <template #icon><AppIcon :icon="ShieldCheck" /></template>
          </StatCard>
          <StatCard
            label="Deactivated"
            :value="formatCount(overview.therapists.inactive)"
            :to="{ path: '/admin', query: { tab: 'therapists', status: 'deactivated' } }"
            link-text="View deactivated"
            icon-bg="var(--status-neutral-bg)"
            icon-color="var(--status-neutral-text)"
          >
            <template #icon><AppIcon :icon="CircleSlash" /></template>
          </StatCard>
          <StatCard
            label="Rejected"
            :value="formatCount(overview.therapists.rejected)"
            :to="{ path: '/admin', query: { tab: 'therapists', status: 'rejected' } }"
            link-text="View rejected"
            icon-bg="var(--status-neutral-bg)"
            icon-color="var(--status-neutral-text)"
          >
            <template #icon><AppIcon :icon="ShieldX" /></template>
          </StatCard>
        </div>
      </section>

      <section class="adm-section" aria-labelledby="overview-patients">
        <div class="adm-section__head">
          <h2 id="overview-patients" class="adm-section__title">Patients</h2>
          <p class="adm-note">An unassigned patient is not visible to any therapist.</p>
        </div>
        <div class="adm-tiles">
          <StatCard
            label="Total patients"
            :value="formatCount(overview.patients.total)"
            :to="{ path: '/admin', query: { tab: 'patients' } }"
            link-text="View patients"
          >
            <template #icon><AppIcon :icon="Users" /></template>
          </StatCard>
          <StatCard
            label="Unassigned"
            :value="formatCount(overview.patients.unassigned)"
            :to="{ path: '/admin', query: { tab: 'patients', unassigned: '1' } }"
            link-text="Assign therapists"
            :icon-bg="overview.patients.unassigned > 0 ? 'var(--status-warning-bg)' : undefined"
            :icon-color="overview.patients.unassigned > 0 ? 'var(--status-warning-text)' : undefined"
          >
            <template #icon><AppIcon :icon="UserX" /></template>
          </StatCard>
          <StatCard label="No app account yet" :value="formatCount(overview.patients.unclaimed)">
            <template #icon><AppIcon :icon="Smartphone" /></template>
          </StatCard>
        </div>
      </section>

      <section class="adm-section" aria-labelledby="overview-sessions">
        <div class="adm-section__head">
          <h2 id="overview-sessions" class="adm-section__title">Sessions</h2>
          <p class="adm-note">A stuck session has been in progress for more than 2 hours. Sessions have no “failed” status.</p>
        </div>
        <div class="adm-tiles">
          <StatCard
            label="Stuck sessions"
            :value="formatCount(overview.sessions.stuck)"
            :icon-bg="overview.sessions.stuck > 0 ? 'var(--status-danger-bg)' : undefined"
            :icon-color="overview.sessions.stuck > 0 ? 'var(--status-danger-text)' : undefined"
          >
            <template #icon><AppIcon :icon="TriangleAlert" /></template>
          </StatCard>
          <StatCard label="Completed sessions" :value="formatCount(overview.sessions.completed)">
            <template #icon><AppIcon :icon="CircleCheck" /></template>
          </StatCard>
          <StatCard label="All sessions" :value="formatCount(overview.sessions.total)">
            <template #icon><AppIcon :icon="Activity" /></template>
          </StatCard>
        </div>
      </section>
    </template>

    <!-- Messages come from a separate function, so they load and fail on their own. -->
    <section v-if="overview || messages || store.messageStatsError" class="adm-section" aria-labelledby="overview-messages">
      <div class="adm-section__head">
        <h2 id="overview-messages" class="adm-section__title">Messages</h2>
        <p class="adm-note">Counts only. Administrators cannot read message content.</p>
      </div>

      <div v-if="store.messageStatsError" class="adm-banner adm-banner--error" role="alert">
        <span>
          {{ messages ? 'Message figures could not be refreshed and may be out of date.' : 'Message figures could not be loaded.' }}
          {{ store.messageStatsError }}
        </span>
      </div>

      <template v-if="messages">
        <div class="adm-tiles">
          <StatCard label="Total messages" :value="formatCount(messages.total)">
            <template #icon><AppIcon :icon="MessageSquare" /></template>
          </StatCard>
          <StatCard label="Unread" :value="formatCount(messages.unread)">
            <template #icon><AppIcon :icon="MailOpen" /></template>
          </StatCard>
          <StatCard label="Sent in the last 24 hours" :value="formatCount(messages.last_24h)">
            <template #icon><AppIcon :icon="Send" /></template>
          </StatCard>
        </div>
        <p class="adm-note overview-last-sent">
          Last message sent:
          <strong>{{ messages.last_sent ? formatDateTime(messages.last_sent) : 'none yet' }}</strong>
        </p>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import {
  Activity,
  CircleCheck,
  CircleSlash,
  Clock,
  MailOpen,
  MessageSquare,
  Send,
  ShieldCheck,
  ShieldX,
  Smartphone,
  TriangleAlert,
  Users,
  UserX,
} from 'lucide-vue-next'
import { useAdminStore } from '@/stores/adminStore'
import AppButton from '@/components/shared/AppButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import StatCard from '@/components/shared/StatCard.vue'
import { formatCount, formatDateTime } from './format'

const store = useAdminStore()

const overview = computed(() => store.overview)
const messages = computed(() => store.messageStats)

const isEmpty = computed(
  () =>
    overview.value !== null &&
    overview.value.users_by_role.therapist === 0 &&
    overview.value.patients.total === 0,
)

onMounted(() => {
  void store.loadOverview()
})
</script>

<style scoped>
.overview-skeleton {
  min-height: 96px;
  justify-content: center;
}
.overview-last-sent {
  margin-top: var(--spacing-4);
}
.overview-last-sent strong {
  color: var(--text-primary);
  font-weight: var(--weight-semibold);
}
</style>
