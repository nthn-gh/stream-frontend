<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import AppHeader from './components/layout/AppHeader.vue'
import AppToast from './components/shared/AppToast.vue'
import { useAuthStore } from './stores/authStore'
import { useTheme } from './composables/useTheme'

const route = useRoute()
const auth = useAuthStore()
const portal = computed(() => auth.isAdmin || auth.therapistAccess === 'active')
const compact = ref(false)
const { initTheme } = useTheme()
const drawerOpen = ref(false)
const header = ref<InstanceType<typeof AppHeader> | null>(null)
const sidebar = ref<InstanceType<typeof AppSidebar> | null>(null)
const mobileLayout = ref(false)
const collapsed = computed(() => portal.value && compact.value && !mobileLayout.value)
let layoutQuery: MediaQueryList | null = null

function syncLayout() {
  mobileLayout.value = layoutQuery?.matches ?? false
  if (!mobileLayout.value) drawerOpen.value = false
}

watch(
  () => route.fullPath,
  () => {
    drawerOpen.value = false
  },
)
watch(drawerOpen, async (open, wasOpen) => {
  document.body.style.overflow = open && mobileLayout.value ? 'hidden' : ''
  if (open) {
    await nextTick()
    sidebar.value?.focusFirst()
  }
  if (!open && wasOpen && mobileLayout.value) {
    await nextTick()
    header.value?.focusMenu()
  }
})

const showLayout = computed(() => {
  return (
    route.path !== '/login' &&
    route.path !== '/register' &&
    route.path !== '/signup' &&
    route.path !== '/confirm-email'
  )
})

const defaultTitle = document.title
watch(
  () => showLayout.value && auth.isAuthenticated ? auth.user?.role : null,
  (role) => {
    document.title = role === 'admin' ? 'STREAM Admin Portal'
      : role === 'therapist' ? 'STREAM Therapist Portal' : defaultTitle
  },
  { immediate: true },
)

// Initialize theme on app mount
onMounted(() => {
  initTheme()
  layoutQuery = window.matchMedia('(max-width: 1180px)')
  syncLayout()
  layoutQuery.addEventListener('change', syncLayout)
})
onBeforeUnmount(() => {
  layoutQuery?.removeEventListener('change', syncLayout)
  document.body.style.overflow = ''
})
</script>

<template>
  <div
    v-if="showLayout"
    class="app-shell"
    :class="{ 'portal-shell': portal, 'is-compact': collapsed }"
  >
    <div
      v-if="drawerOpen && mobileLayout"
      class="drawer-scrim"
      aria-hidden="true"
      @click="drawerOpen = false"
    />
    <AppSidebar
      ref="sidebar"
      :collapsed="collapsed"
      :drawer-open="drawerOpen"
      @close="drawerOpen = false"
    />
    <div class="app-main" :inert="drawerOpen && mobileLayout">
      <AppHeader
        ref="header"
        :collapsed="collapsed"
        @toggle-compact="compact = !compact"
        :drawer-open="drawerOpen"
        @toggle-drawer="drawerOpen = !drawerOpen"
      />
      <main class="app-content">
        <!-- Patient records own their dialogs, drafts and media state. -->
        <RouterView :key="route.name === 'patient-profile' ? route.path : undefined" />
      </main>
    </div>
  </div>
  <RouterView v-else />
  <!-- App-wide toast region (see composables/useToast.ts). -->
  <AppToast />
</template>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
  background: var(--bg-app);
}
.portal-shell {
  --sidebar-width: 254px;
  --header-height: 72px;
  --portal-width: 1540px;
  --padding-page: clamp(20px, 2.1vw, 36px);
  --shadow-card: 0 2px 5px rgb(14 56 82 / 4%);
  --radius-lg: 15px;
}
.portal-shell.is-compact {
  --sidebar-width: 80px;
}
.portal-shell .app-main {
  background:
    linear-gradient(to bottom, transparent 0, var(--bg-app) 100%) top / 100% 260px no-repeat,
    linear-gradient(
        105deg,
        color-mix(in srgb, var(--primary) 10%, transparent),
        color-mix(in srgb, var(--teal) 8%, transparent)
      )
      top / 100% 260px no-repeat;
}
.portal-shell .app-content :deep(.app-card) {
  border-radius: var(--radius-lg);
}
.portal-shell .app-content :deep(.page-header) {
  align-items: center;
}
.portal-shell .app-content :deep(.page-header__actions .app-button) {
  border-radius: 11px;
}
.portal-shell .app-content :deep(.portal-tabs) {
  gap: 4px;
  padding: 5px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  flex-wrap: wrap;
}
.portal-shell .app-content :deep(.portal-tabs button) {
  padding: 0 var(--spacing-4);
  border: 0;
  border-radius: 10px;
}
.portal-shell .app-content :deep(.portal-tabs button[aria-pressed='true']) {
  background: var(--primary-light);
}
@media (max-width: 767px) {
  .portal-shell {
    --header-height: 64px;
  }
  .portal-shell .app-content :deep(.portal-tabs button) {
    flex: auto;
    padding-inline: 8px;
  }
}
.app-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin-left: var(--sidebar-width);
}
.app-content {
  flex: 1;
  width: 100%;
  max-width: var(--portal-width);
  padding: var(--padding-page);
  margin: var(--header-height) auto 0;
  min-height: calc(100vh - var(--header-height));
}
@media (max-width: 1180px) {
  .app-main {
    margin-left: 0;
  }
  .app-content {
    min-width: 0;
  }
  .drawer-scrim {
    position: fixed;
    inset: 0;
    z-index: 190;
    background: rgba(15, 23, 42, 0.5);
  }
}
@media (max-width: 767px) {
  .app-content {
    padding: var(--spacing-4);
  }
}
</style>
