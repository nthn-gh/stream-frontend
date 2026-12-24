<template>
  <header class="app-header" :class="{ clinical: showPortalHeader }">
    <button
      ref="menuButton"
      class="icon-btn menu-btn"
      type="button"
      aria-label="Open navigation menu"
      aria-controls="app-sidebar"
      :aria-expanded="drawerOpen"
      @click="$emit('toggle-drawer')"
    >
      <AppIcon :icon="Menu" size="lg" />
    </button>
    <button
      v-if="showPortalHeader"
      class="icon-btn collapse-btn"
      type="button"
      aria-controls="app-sidebar"
      :aria-expanded="!collapsed"
      :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
      :title="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
      @click="$emit('toggle-compact')"
    >
      <AppIcon :icon="collapsed ? PanelLeftOpen : PanelLeftClose" />
    </button>
    <span class="mobile-brand"
      ><img v-if="showPortalHeader" :src="logoMark" alt="" width="32" height="32" />STREAM</span
    >
    <div class="header-center">
      <div v-if="isAdmin" class="admin-context">
        <span>Admin Portal</span>
        <AppIcon :icon="ChevronRight" size="sm" />
        <strong>{{ $route.path === '/settings' ? 'Settings' : adminSection }}</strong>
      </div>
      <!-- Patient search and alerts are therapist tools: admins and therapists who are not yet
           verified and active have no patient pages to send them to. -->
      <button
        v-if="showTherapistTools && !mobileSearchOpen"
        class="icon-btn mobile-search-btn"
        type="button"
        aria-label="Search patients"
        @click="openMobileSearch"
      >
        <AppIcon :icon="Search" size="lg" />
      </button>
      <div
        v-if="showTherapistTools"
        class="search-bar"
        :class="{ 'search-bar--open': mobileSearchOpen }"
      >
        <AppIcon :icon="Search" size="sm" class="search-icon" />
        <input
          ref="searchInput"
          v-model="searchQuery"
          type="search"
          placeholder="Search patients..."
          aria-label="Search patients"
          @keyup.enter="handleSearch"
          @keyup.esc="mobileSearchOpen = false"
        />
        <button
          v-if="mobileSearchOpen"
          type="button"
          class="search-close"
          aria-label="Close search"
          @click="mobileSearchOpen = false"
        >
          <AppIcon :icon="X" size="sm" />
        </button>
      </div>
    </div>
    <div class="header-right">
      <div class="header-clock">
        <AppIcon v-if="showPortalHeader" :icon="CalendarDays" size="sm" class="calendar-icon" />
        <div class="header-date">{{ today }}</div>
        <div class="header-time">{{ currentTime }}</div>
      </div>
      <button
        v-if="showTherapistTools"
        class="icon-btn"
        aria-label="Notifications"
        @click="$router.push('/alerts')"
      >
        <AppIcon :icon="Bell" size="lg" />
        <span v-if="unreadCount > 0" class="notification-dot"></span>
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useAlertStore } from '@/stores/alertStore'
import { storeToRefs } from 'pinia'
import logoMark from '@/assets/brand/stream-mark.png'
import { Bell, CalendarDays, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
import { getAdminSection } from '@/components/admin/sections'

const router = useRouter()
const route = useRoute()
const adminSection = computed(() => getAdminSection(route.query.tab).label)
defineProps<{ drawerOpen: boolean; collapsed: boolean }>()
defineEmits<{ 'toggle-drawer': []; 'toggle-compact': [] }>()
const menuButton = ref<HTMLButtonElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)
const mobileSearchOpen = ref(false)
defineExpose({ focusMenu: () => menuButton.value?.focus() })

async function openMobileSearch() {
  mobileSearchOpen.value = true
  await nextTick()
  searchInput.value?.focus()
}
const authStore = useAuthStore()
const alertStore = useAlertStore()
const { isAdmin, therapistAccess } = storeToRefs(authStore)
const showPortalHeader = computed(() => isAdmin.value || therapistAccess.value === 'active')
const showTherapistTools = computed(() => !isAdmin.value && therapistAccess.value === 'active')
const { unreadCount } = storeToRefs(alertStore)

const searchQuery = ref('')
const now = ref(new Date())
let clockTimer: number | null = null

const today = computed(() =>
  now.value.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }),
)

const currentTime = computed(() =>
  now.value.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }),
)

const handleSearch = () => {
  if (searchQuery.value.trim()) {
    router.push({ path: '/patients', query: { search: searchQuery.value } })
    mobileSearchOpen.value = false
  }
}

onMounted(() => {
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
})

onBeforeUnmount(() => {
  if (clockTimer !== null) {
    window.clearInterval(clockTimer)
  }
})
</script>

<style scoped>
.app-header {
  position: fixed;
  top: 0;
  left: var(--sidebar-width);
  right: 0;
  height: var(--header-height);
  background: var(--bg-header);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: var(--spacing-6);
  padding: 0
    calc(var(--padding-page) + max(0px, (100% - var(--sidebar-width) - var(--portal-width)) / 2));
  z-index: 100;
}
.menu-btn,
.mobile-search-btn {
  display: none !important;
}
.header-center {
  flex: 1;
  max-width: 360px;
  /* The page title moved out of the app header (PageHeader owns it), so the search
     bar now sits at the start of the bar, like the spec's .topbar. */
  margin: 0;
}
.search-bar {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  height: 40px;
  padding: 0 var(--spacing-4);
}
.search-bar input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  font: inherit;
  font-size: 14px;
  color: var(--text-primary);
  outline: none;
}
@media (max-width: 1180px) {
  .app-header {
    left: 0;
    gap: var(--spacing-4);
  }
  .menu-btn {
    display: flex !important;
    flex: none;
  }
  .search-bar {
    min-height: 44px;
  }
}
@media (max-width: 767px) {
  .app-header {
    padding: 0 var(--spacing-4);
    gap: var(--spacing-2);
  }
  .header-center {
    flex: 0;
  }
  .mobile-search-btn {
    display: flex !important;
  }
  .search-bar {
    display: none;
  }
  .search-bar--open {
    display: flex;
    position: absolute;
    left: calc(var(--spacing-4) + 52px);
    right: var(--spacing-4);
    top: var(--spacing-3);
    z-index: 1;
    background: var(--bg-card);
  }
}
.search-bar input::placeholder {
  color: var(--text-muted);
}
.search-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}
.search-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  flex: none;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}
.header-right {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
  margin-left: auto;
}
.header-clock {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
  white-space: nowrap;
}

.header-date {
  font-size: 14px;
  color: var(--text-muted);
}

.header-time {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: var(--text-primary);
}
.icon-btn {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-secondary);
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s;
  position: relative;
}
.icon-btn:hover {
  background: var(--bg-hover);
  color: var(--primary);
}
.notification-dot {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 8px;
  height: 8px;
  background: #ef4444;
  border-radius: 50%;
  border: 2px solid var(--bg-header);
}
.mobile-brand {
  display: none;
}
.search-bar:focus-within {
  border-color: var(--border-focus);
  box-shadow: 0 0 0 3px var(--primary-light);
}
@media (max-width: 767px) {
  .mobile-brand {
    display: block;
    font-weight: 700;
    letter-spacing: 0.1em;
    margin-right: auto;
  }
  .header-right {
    margin-left: 0;
  }
  .header-clock {
    display: none;
  }
}

.admin-context {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}
.admin-context strong { font-weight: 600; color: var(--text-primary); }
@media (max-width: 767px) {
  .admin-context { display: none; }
}
.clinical {
  gap: 14px;
  background: color-mix(in srgb, var(--bg-card) 93%, transparent);
  backdrop-filter: blur(14px);
}
.clinical .header-center {
  max-width: 430px;
}
.clinical .search-bar {
  height: 44px;
  border-radius: 12px;
  gap: 10px;
}
.clinical .icon-btn {
  border: 1px solid var(--border);
  background: var(--bg-card);
  border-radius: 12px;
}
.clinical .icon-btn:hover {
  background: var(--bg-hover);
  color: var(--primary-text);
}
.calendar-icon {
  color: var(--text-muted);
}
.clinical .header-date {
  color: var(--text-secondary);
}
.clinical .header-time {
  padding-left: 14px;
  border-left: 1px solid var(--border);
}
@media (max-width: 1180px) {
  .collapse-btn {
    display: none;
  }
}
@media (max-width: 767px) {
  .clinical {
    gap: 8px;
  }
  .clinical .mobile-brand {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 15px;
  }
  .clinical .icon-btn {
    background: transparent;
    border: 0;
  }
  .clinical .search-bar--open {
    top: 10px;
    right: 12px;
    padding-right: 0;
  }
  .clinical .search-bar--open input {
    font-size: 16px;
  }
}
@media (max-width: 350px) {
  .mobile-brand img {
    display: none;
  }
}
</style>
