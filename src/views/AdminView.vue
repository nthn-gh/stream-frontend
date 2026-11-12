<template>
  <div class="page">
    <PageHeader title="Administration" subtitle="Therapist accounts, patient assignment and platform activity" />

    <AppTabs v-model="activeTab" :tabs="TABS" label="Administration sections">
      <template #overview>
        <AdminOverviewTab v-if="visited.has('overview')" />
      </template>
      <template #therapists>
        <AdminTherapistsTab v-if="visited.has('therapists')" />
      </template>
    </AppTabs>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAdminStore } from '@/stores/adminStore'
import AppTabs from '@/components/shared/AppTabs.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import AdminOverviewTab from '@/components/admin/AdminOverviewTab.vue'
import AdminTherapistsTab from '@/components/admin/AdminTherapistsTab.vue'
import '@/components/admin/admin-shared.css'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'therapists', label: 'Therapists' },
]

const route = useRoute()
const router = useRouter()
const adminStore = useAdminStore()

// The open tab lives in the URL (?tab=...), so Overview tiles can link straight to a filtered tab
// and a reload keeps the admin where they were.
const activeTab = computed<string>({
  get() {
    const tab = route.query.tab
    return typeof tab === 'string' && TABS.some((item) => item.value === tab) ? tab : 'overview'
  },
  set(tab) {
    void router.replace({ path: '/admin', query: tab === 'overview' ? {} : { tab } })
  },
})

// A tab's content is created the first time it is opened, then kept, so its filters survive tab switches.
const visited = reactive(new Set<string>())
watch(activeTab, (tab) => visited.add(tab), { immediate: true })

// Admin data is not kept in memory after leaving the module.
onBeforeUnmount(() => adminStore.clear())
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  /* published so PageHeader can subtract the flex gap from its 32px bottom margin */
  --page-gap: var(--spacing-6);
  gap: var(--page-gap);
}
</style>
