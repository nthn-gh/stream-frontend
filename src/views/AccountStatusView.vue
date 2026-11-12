<template>
  <div class="page">
    <PageHeader title="Account status" subtitle="Why patient data is not available on this account" />

    <section class="status-card" :aria-labelledby="headingId">
      <div class="status-icon" :class="`status-icon--${state.tone}`" aria-hidden="true">
        <AppIcon :icon="state.icon" size="lg" />
      </div>

      <div class="status-body">
        <AppBadge :variant="state.badge">{{ state.label }}</AppBadge>
        <h2 :id="headingId" class="t-h3 status-title">{{ state.title }}</h2>
        <p class="t-body status-text">{{ state.body }}</p>
        <p class="t-body status-text">
          Until an administrator changes this, patients, sessions, exercise plans and messages are not
          shown on this account. You can still open Settings, for example to change your password.
        </p>

        <div class="status-actions">
          <AppButton variant="primary" :loading="isChecking" @click="checkAgain">Check again</AppButton>
          <AppButton variant="secondary" :disabled="isChecking" @click="signOut">Sign out</AppButton>
        </div>

        <!-- Announced when "Check again" finishes without a change, or fails. -->
        <p class="t-body-sm status-result" role="status" aria-live="polite">{{ resultMessage }}</p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { CircleSlash, Clock, ShieldCheck, ShieldX } from 'lucide-vue-next'
import type { LucideIcon } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/authStore'
import type { TherapistAccess } from '@/stores/authStore'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import PageHeader from '@/components/shared/PageHeader.vue'

interface StateCopy {
  label: string
  title: string
  body: string
  badge: 'success' | 'warning' | 'error' | 'neutral'
  tone: 'warning' | 'danger' | 'neutral' | 'success'
  icon: LucideIcon
}

// Driven only by the therapist's own therapist_profiles row (verification_status, is_active).
const COPY: Record<TherapistAccess, StateCopy> = {
  pending: {
    label: 'Awaiting verification',
    title: 'Your account is awaiting verification by an administrator.',
    body: 'Your account has been created, but an administrator has not verified it yet.',
    badge: 'warning',
    tone: 'warning',
    icon: Clock,
  },
  rejected: {
    label: 'Not verified',
    title: 'Your account was not verified.',
    body: 'An administrator reviewed this account and did not verify it. Contact your clinic administrator if you think this is a mistake.',
    badge: 'error',
    tone: 'danger',
    icon: ShieldX,
  },
  deactivated: {
    label: 'Deactivated',
    title: 'Your account has been deactivated.',
    body: 'An administrator has deactivated this account. Contact your clinic administrator to have it reactivated.',
    badge: 'neutral',
    tone: 'neutral',
    icon: CircleSlash,
  },
  active: {
    label: 'Active',
    title: 'Your account is verified and active.',
    body: 'You have full access.',
    badge: 'success',
    tone: 'success',
    icon: ShieldCheck,
  },
}

const router = useRouter()
const authStore = useAuthStore()
const { therapistAccess } = storeToRefs(authStore)

const headingId = useId()
const isChecking = ref(false)
const resultMessage = ref('')

const state = computed(() => COPY[therapistAccess.value])

async function checkAgain() {
  isChecking.value = true
  resultMessage.value = ''

  try {
    const profile = await authStore.fetchProfile()
    if (!profile) {
      resultMessage.value = 'Could not check your account status. Check your connection and try again.'
      return
    }
    if (therapistAccess.value === 'active') {
      await router.replace('/dashboard')
      return
    }
    resultMessage.value = `Checked at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: no change yet.`
  } finally {
    isChecking.value = false
  }
}

async function signOut() {
  await authStore.logout()
  await router.push('/login')
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  /* published so PageHeader can subtract the flex gap from its 32px bottom margin */
  --page-gap: var(--spacing-6);
  gap: var(--page-gap);
}

.status-card {
  display: flex;
  gap: var(--spacing-6);
  align-items: flex-start;
  max-width: 720px;
  padding: var(--spacing-8);
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-2xl);
  box-shadow: var(--shadow-card);
}

.status-icon {
  flex: none;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-lg);
  display: flex;
  align-items: center;
  justify-content: center;
}
.status-icon--warning {
  background: var(--status-warning-bg);
  color: var(--status-warning-text);
}
.status-icon--danger {
  background: var(--status-danger-bg);
  color: var(--status-danger-text);
}
.status-icon--neutral {
  background: var(--status-neutral-bg);
  color: var(--status-neutral-text);
}
.status-icon--success {
  background: var(--status-active-bg);
  color: var(--status-active-text);
}

.status-body {
  min-width: 0;
}

.status-title {
  margin-top: var(--spacing-3);
  color: var(--text-primary);
}

.status-text {
  margin-top: var(--spacing-2);
  color: var(--text-secondary);
}

.status-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-3);
  margin-top: var(--spacing-6);
}

.status-result {
  min-height: 24px;
  margin-top: var(--spacing-3);
  color: var(--text-secondary);
}

@media (max-width: 600px) {
  .status-card {
    flex-direction: column;
    padding: var(--spacing-6);
  }
}
</style>
