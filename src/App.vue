<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import AppHeader from './components/layout/AppHeader.vue'
import AppToast from './components/shared/AppToast.vue'
import { useTheme } from './composables/useTheme'

const route = useRoute()
const { initTheme } = useTheme()
const drawerOpen = ref(false)
const header = ref<InstanceType<typeof AppHeader> | null>(null)
const sidebar = ref<InstanceType<typeof AppSidebar> | null>(null)
const mobileLayout = ref(false)
let layoutQuery: MediaQueryList | null = null

function syncLayout() {
  mobileLayout.value = layoutQuery?.matches ?? false
  if (!mobileLayout.value) drawerOpen.value = false
}

watch(() => route.fullPath, () => { drawerOpen.value = false })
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
  <div v-if="showLayout" class="app-shell">
    <div v-if="drawerOpen && mobileLayout" class="drawer-scrim" aria-hidden="true" @click="drawerOpen = false" />
    <AppSidebar ref="sidebar" :drawer-open="drawerOpen" @close="drawerOpen = false" />
    <div class="app-main" :inert="drawerOpen && mobileLayout">
      <AppHeader ref="header" :drawer-open="drawerOpen" @toggle-drawer="drawerOpen = !drawerOpen" />
      <main class="app-content">
        <RouterView />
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
.app-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin-left: var(--sidebar-width);
}
.app-content {
  flex: 1;
  /* Spec content column (design/stream-portal.html .page): max-width 1160px
     INCLUDING the 32px page padding (= 1096px inner), centered. border-box comes
     from Tailwind preflight. Every authenticated route renders through here. */
  width: 100%;
  max-width: 1160px;
  padding: var(--padding-page);
  margin: var(--header-height) auto 0;
  min-height: calc(100vh - var(--header-height));
}
@media (max-width: 1180px) {
  .app-main { margin-left: 0; }
  .app-content { min-width: 0; }
  .drawer-scrim {
    position: fixed;
    inset: 0;
    z-index: 190;
    background: rgba(15, 23, 42, 0.5);
  }
}
@media (max-width: 767px) {
  .app-content { padding: var(--spacing-4); }
}
</style>
