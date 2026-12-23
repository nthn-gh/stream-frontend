<template>
  <aside id="app-sidebar" ref="sidebar" class="sidebar" :class="{ 'sidebar--open': drawerOpen }"
    :role="drawerOpen ? 'dialog' : undefined" :aria-modal="drawerOpen ? true : undefined"
    :aria-label="drawerOpen ? 'Navigation menu' : undefined" tabindex="-1" @keydown="handleDrawerKeydown">
    <!-- Logo -->
    <div class="sidebar-logo">
      <img :src="logoMark" alt="" aria-hidden="true" class="logo-mark" />
      <span class="logo-text">STREAM</span>
    </div>

    <!-- Nav -->
    <nav class="sidebar-nav" @click="handleNavClick">
      <!-- Therapist pages: hidden from admins (no therapist profile, so they would be empty) and from
           therapists who are not verified and active (the router sends those to Account status). -->
      <template v-if="showTherapistNav">
        <div class="nav-section-label">Patient care</div>
        <router-link to="/dashboard" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="LayoutDashboard" />
          <span>Dashboard</span>
        </router-link>
        <router-link to="/patients" class="nav-item" :class="{ 'nav-item--active': $route.name === 'patient-profile' }" active-class="nav-item--active">
          <AppIcon :icon="Users" />
          <span>Patients</span>
        </router-link>

        <router-link to="/assign-exercise" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="ClipboardCheck" />
          <span>Assign Exercise</span>
        </router-link>
        <div class="nav-section-label nav-group">Activity</div>
        <router-link to="/alerts" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="Bell" />
          <span>Alerts</span>
          <span v-if="unreadCount > 0" class="nav-badge">{{ unreadCount }}</span>
        </router-link>
        <router-link to="/messages" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="MessageSquare" />
          <span>Messages</span>
          <span v-if="unreadMessageCount > 0" class="nav-badge">{{ unreadMessageCount }}</span>
        </router-link>
        <router-link to="/reports" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="FileText" />
          <span>Reports</span>
        </router-link>
      </template>

      <template v-else-if="isAdmin">
        <div class="nav-section-label">ADMINISTRATION</div>
        <router-link to="/admin" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="ShieldCheck" />
          <span>Administration</span>
        </router-link>
      </template>

      <template v-else>
        <div class="nav-section-label">ACCOUNT</div>
        <router-link to="/account-status" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="ShieldCheck" />
          <span>Account status</span>
        </router-link>
      </template>

      <div class="nav-divider" />
      <router-link to="/settings" class="nav-item" active-class="nav-item--active">
        <AppIcon :icon="Settings" />
        <span>Settings</span>
      </router-link>
    </nav>

    <!-- User -->
    <div class="sidebar-user">
      <div class="user-avatar">{{ initials }}</div>
      <div class="user-info">
        <div class="user-name">{{ therapistProfile?.name || user?.full_name || 'Admin' }}</div>
        <div class="user-role">{{ user?.role === 'admin' ? 'Admin' : 'Therapist' }}</div>
      </div>
      <button class="logout-btn" title="Logout" aria-label="Logout" @click="handleLogout">
        <AppIcon :icon="LogOut" size="lg" />
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useAlertStore } from '@/stores/alertStore'
import { useMessageStore } from '@/stores/messageStore'
import { usePatientStore } from '@/stores/patientStore'
import { storeToRefs } from 'pinia'
import logoMark from '@/assets/brand/stream-mark.png'
import AppIcon from '@/components/shared/AppIcon.vue'
import { Bell, ClipboardCheck, FileText, LayoutDashboard, LogOut, MessageSquare, Settings, ShieldCheck, Users } from 'lucide-vue-next'

const router = useRouter()
const props = defineProps<{ drawerOpen: boolean }>()
const emit = defineEmits<{ close: [] }>()
const sidebar = ref<HTMLElement | null>(null)
const focusable = 'a[href], button:not([disabled]), input:not([disabled])'
defineExpose({ focusFirst: () => sidebar.value?.querySelector<HTMLElement>(focusable)?.focus() })

function handleNavClick(event: MouseEvent) {
  if (props.drawerOpen && (event.target as Element).closest('a[href]')) emit('close')
}

function handleDrawerKeydown(event: KeyboardEvent) {
  if (!props.drawerOpen) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
  if (event.key !== 'Tab' || !sidebar.value) return
  const items = Array.from(sidebar.value.querySelectorAll<HTMLElement>(focusable))
    .filter((item) => item.getClientRects().length > 0)
  if (!items.length) { event.preventDefault(); sidebar.value.focus(); return }
  if (event.shiftKey && document.activeElement === items[0]) {
    event.preventDefault()
    items[items.length - 1]?.focus()
  } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
    event.preventDefault()
    items[0]?.focus()
  }
}
const authStore = useAuthStore()
const alertStore = useAlertStore()
const messageStore = useMessageStore()
const patientStore = usePatientStore()
const { therapistProfile, user, isAdmin, therapistAccess } = storeToRefs(authStore)
const showTherapistNav = computed(() => !isAdmin.value && therapistAccess.value === 'active')
const { unreadCount } = storeToRefs(alertStore)
const { patients } = storeToRefs(patientStore)

// Populated once DashboardView (the post-login landing route) has
// fetched message threads -- same singleton-store pattern unreadCount
// above relies on for the Alerts badge.
const unreadMessageCount = computed(() =>
  patients.value.reduce((sum, patient) => {
    if (!patient.user_id) return sum
    return sum + messageStore.unreadCountFor(patient.user_id)
  }, 0),
)

const initials = computed(() => {
  const name = therapistProfile.value?.name || user.value?.full_name
  if (!name) return 'AD'
  const parts = name.split(' ')
  return parts
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
})

const handleLogout = async () => {
  await authStore.logout()
  router.push('/login')
}
</script>

<style scoped>
.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  width: var(--sidebar-width);
  height: 100vh;
  background: var(--bg-sidebar);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  z-index: 200;
  height: 100dvh;
}
.sidebar-logo {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
  padding: 0 var(--spacing-5);
  height: var(--header-height);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.logo-mark {
  width: 36px;
  height: 36px;
  object-fit: contain;
  flex-shrink: 0;
}
.logo-text {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--text-primary);
}
.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacing-4) var(--spacing-3);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nav-section-label {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  padding: var(--spacing-3) var(--spacing-3) var(--spacing-1);
  text-transform: uppercase;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
  min-height: 46px;
  padding: 0 var(--spacing-3);
  border-radius: var(--radius-md);
  text-decoration: none;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
  transition: background 0.15s, color 0.15s;
  position: relative;
}
.nav-item:hover {
  background: var(--bg-hover);
  color: var(--primary-text);
}
.nav-item--active {
  background: var(--primary-light);
  color: var(--primary-text);
  font-weight: 700;
}
.nav-item--active::before {
  content: "";
  position: absolute;
  left: 0;
  height: 24px;
  width: 3px;
  background: var(--teal);
  border-radius: var(--radius-xs);
}
.nav-group { margin-top: var(--spacing-4); }
.nav-divider { border-top: 1px solid var(--border); margin: var(--spacing-4) var(--spacing-3); }
.nav-badge {
  margin-left: auto;
  background: var(--color-destructive);
  color: white;
  font-size: 12px;
  font-weight: 600;
  min-width: 20px;
  height: 20px;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
}
.sidebar-user {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  padding: var(--spacing-4);
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}
.user-avatar {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-full);
  background: var(--color-primary-solid);
  color: white;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.user-name {
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}
.user-role {
  font-size: 12px;
  color: var(--text-muted);
}
.user-info {
  flex: 1;
  min-width: 0;
}
.logout-btn {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  padding: var(--spacing-2);
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 44px;
  transition: background 0.15s, color 0.15s;
}
.logout-btn:hover {
  background: var(--status-danger-bg);
  color: #EF4444;
}
@media (max-width: 1180px) {
  .sidebar {
    width: min(var(--sidebar-width), calc(100vw - var(--spacing-8)));
    visibility: hidden;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }
  .sidebar--open { box-shadow: var(--shadow-sidebar); visibility: visible; transform: translateX(0); }
}
@media (prefers-reduced-motion: reduce) {
  .sidebar { transition: none; }
}
</style>
