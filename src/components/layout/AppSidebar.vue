<template>
  <aside
    id="app-sidebar"
    ref="sidebar"
    class="sidebar"
    :class="{
      'sidebar--open': drawerOpen,
      'sidebar--clinical': showTherapistNav || isAdmin,
      'sidebar--rail': collapsed,
    }"
    :role="drawerOpen ? 'dialog' : undefined"
    :aria-modal="drawerOpen ? true : undefined"
    :aria-label="drawerOpen ? 'Navigation menu' : undefined"
    tabindex="-1"
    @keydown="handleDrawerKeydown"
  >
    <!-- Logo -->
    <div class="sidebar-logo">
      <img :src="logoMark" alt="" aria-hidden="true" class="logo-mark" />
      <div v-if="!collapsed">
        <span class="logo-text">STREAM</span>
        <div v-if="isAdmin" class="brand-role">Admin Portal</div>
        <div v-else-if="showTherapistNav" class="brand-role">Therapist Portal</div>
      </div>
    </div>

    <!-- Nav -->
    <nav class="sidebar-nav" @click="handleNavClick">
      <!-- Therapist pages: hidden from admins (no therapist profile, so they would be empty) and from
           therapists who are not verified and active (the router sends those to Account status). -->
      <template v-if="showTherapistNav">
        <template v-for="group in sections" :key="group.label">
          <div v-if="!collapsed" class="nav-section-label">{{ group.label }}</div>
          <div v-else class="rail-divider" />
          <RouterLink
            v-for="item in group.links"
            :key="item.path"
            :to="item.path"
            class="nav-item"
            active-class="nav-item--active"
            :class="{
              'nav-item--active': item.path === '/patients' && $route.name === 'patient-profile',
            }"
            :title="collapsed ? item.label : undefined"
          >
            <AppIcon :icon="item.icon" />
            <span :class="{ 'sr-only': collapsed }">{{ item.label }}</span>
            <span v-if="item.unread" class="nav-badge">{{ item.unread }}</span>
          </RouterLink>
        </template>
      </template>

      <template v-else-if="isAdmin">
        <div v-if="!collapsed" class="nav-section-label">Workspace</div>
        <router-link to="/admin" :title="collapsed ? 'Administration' : undefined" class="nav-item" active-class="nav-item--active">
          <AppIcon :icon="ShieldCheck" />
          <span :class="{ 'sr-only': collapsed }">Administration</span>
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
      <router-link
        to="/settings"
        :title="collapsed ? 'Settings' : undefined"
        class="nav-item"
        active-class="nav-item--active"
      >
        <AppIcon :icon="Settings" />
        <span :class="{ 'sr-only': collapsed }">Settings</span>
      </router-link>
    </nav>

    <button
      v-if="drawerOpen"
      type="button"
      aria-label="Close navigation menu"
      class="close-menu"
      @click="emit('close')"
    >
      <AppIcon :icon="X" />
    </button>
    <!-- User -->
    <div class="sidebar-user">
      <div class="user-avatar" :title="displayName">{{ initials }}</div>
      <div class="user-info" v-if="!collapsed">
        <div class="user-name" :title="displayName">{{ displayName }}</div>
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
import {
  Bell,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-vue-next'

const router = useRouter()
const props = defineProps<{ drawerOpen: boolean; collapsed: boolean }>()
const emit = defineEmits<{ close: [] }>()
const sidebar = ref<HTMLElement | null>(null)
const focusable = 'a[href], button:not([disabled]), input:not([disabled])'
defineExpose({ focusFirst: () => sidebar.value?.querySelector<HTMLElement>('nav a')?.focus() })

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
  const items = Array.from(sidebar.value.querySelectorAll<HTMLElement>(focusable)).filter(
    (item) => item.getClientRects().length > 0,
  )
  if (!items.length) {
    event.preventDefault()
    sidebar.value.focus()
    return
  }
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

const sections = computed(() => [
  {
    label: 'Patient care',
    links: [
      { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, unread: 0 },
      { path: '/patients', label: 'Patients', icon: Users, unread: 0 },
      { path: '/assign-exercise', label: 'Assign Exercise', icon: ClipboardCheck, unread: 0 },
    ],
  },
  {
    label: 'Activity',
    links: [
      { path: '/alerts', label: 'Alerts', icon: Bell, unread: unreadCount.value },
      {
        path: '/messages',
        label: 'Messages',
        icon: MessageSquare,
        unread: unreadMessageCount.value,
      },
      { path: '/reports', label: 'Reports', icon: FileText, unread: 0 },
    ],
  },
])
const displayName = computed(
  () =>
    therapistProfile.value?.name ||
    user.value?.full_name ||
    (isAdmin.value ? 'Admin' : 'Therapist'),
)
const initials = computed(() => {
  const parts = displayName.value.trim().split(/\s+/)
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
  transition:
    background 0.15s,
    color 0.15s;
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
  content: '';
  position: absolute;
  left: 0;
  height: 24px;
  width: 3px;
  background: var(--teal);
  border-radius: var(--radius-xs);
}

.nav-divider {
  border-top: 1px solid var(--border);
  margin: var(--spacing-4) var(--spacing-3);
}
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
  transition:
    background 0.15s,
    color 0.15s;
}
.logout-btn:hover {
  background: var(--status-danger-bg);
  color: #ef4444;
}
@media (max-width: 1180px) {
  .sidebar {
    width: min(var(--sidebar-width), calc(100vw - var(--spacing-8)));
    visibility: hidden;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }
  .sidebar--open {
    box-shadow: var(--shadow-sidebar);
    visibility: visible;
    transform: translateX(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sidebar {
    transition: none;
  }
}

.close-menu {
  position: absolute;
  top: calc((var(--header-height) - 44px) / 2);
  right: 8px;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  color: var(--text-secondary);
  cursor: pointer;
  border-radius: 10px;
}
.sidebar--clinical {
  --text-primary: #f8fbff;
  --text-secondary: #d5e4f1;
  --text-muted: #adc5d8;
  --border: #ffffff24;
  --bg-hover: #ffffff14;
  --primary-text: #8ae2ff;
  border: none;
  background: #112b43;
}
.sidebar--clinical .sidebar-logo {
  padding-inline: 22px;
  gap: 10px;
}
.sidebar--clinical .logo-mark {
  width: 40px;
  height: 40px;
}
.brand-role {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 500;
}
.sidebar--clinical .sidebar-nav {
  padding: 16px 14px;
  gap: 5px;
}
.sidebar--clinical .nav-section-label {
  padding: 12px 14px 5px;
  letter-spacing: 0.11em;
  font-size: 11px;
  font-weight: 700;
}
.sidebar--clinical .nav-item + .nav-section-label {
  margin-top: 12px;
}
.sidebar--clinical .nav-item {
  min-height: 46px;
  padding: 0 14px;
  border-radius: 11px;
  gap: 14px;
  font-size: 15px;
}
.sidebar--clinical .nav-item--active {
  background: var(--color-primary-solid);
  color: white;
  font-weight: 650;
}
.sidebar--clinical .nav-item--active::before {
  display: none;
}
.sidebar--clinical .nav-item--active .nav-badge {
  background: white;
  color: #103b55;
}
.sidebar--clinical .sidebar-user {
  padding: 18px 14px 18px 20px;
  gap: 10px;
}
.sidebar--clinical .user-avatar {
  width: 38px;
  height: 38px;
  color: #dcfffa;
  background: #155660;
  border: 1px solid #429992;
}
.sidebar--clinical .user-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sidebar--clinical .logout-btn:hover,
.close-menu:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.sidebar--clinical :focus-visible {
  outline: 2px solid #87e9df;
  outline-offset: 1px;
}
.sidebar--clinical .sidebar-nav::after {
  content: '';
  flex: 1 1 130px;
  min-height: 0;
  max-height: 155px;
  margin: auto -14px -16px;
  background:
    url('@/assets/brand/sweep.svg') 75% 55% / 165% auto no-repeat,
    url('@/assets/brand/coast.svg') bottom / 180% 92% no-repeat;
  opacity: 0.18;
  pointer-events: none;
}
.sidebar--clinical .nav-divider,
.rail-divider {
  border-top: 1px solid var(--border);
  margin: 12px;
}
.rail-divider:first-child {
  display: none;
}
.sidebar--rail .sidebar-logo,
.sidebar--rail .nav-item {
  justify-content: center;
  padding-inline: 0;
}
.sidebar--rail .sidebar-user {
  flex-direction: column;
  padding: 14px 0;
}
.sidebar--rail .nav-badge {
  position: absolute;
  top: -3px;
  right: -4px;
  min-width: 18px;
  height: 18px;
  font-size: 11px;
}
@media (max-height: 740px) {
  .sidebar--clinical .sidebar-nav::after {
    display: none;
  }
}
</style>
