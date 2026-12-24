<template>
  <div class="admin-page">
    <PageHeader title="Administration" :subtitle="section.subtitle">
      <template #actions>
        <AppButton variant="primary" @click="showInvite = true">
          <AppIcon :icon="UserPlus" />
          <span>Invite therapist</span>
        </AppButton>
      </template>
    </PageHeader>

    <AppTabs v-model="activeTab" :tabs="adminSections" label="Administration sections">
      <template #overview>
        <AdminOverviewTab v-if="visited.has('overview')" />
      </template>
      <template #therapists>
        <AdminTherapistsTab v-if="visited.has('therapists')" />
      </template>
      <template #patients>
        <AdminPatientsTab v-if="visited.has('patients')" />
      </template>
      <template #audit>
        <AdminAuditTab v-if="visited.has('audit')" :active="activeTab === 'audit'" :invites="invites" />
      </template>
    </AppTabs>

    <InviteTherapistModal v-model="showInvite" @invited="handleInvited" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UserPlus } from 'lucide-vue-next'
import { useAdminStore } from '@/stores/adminStore'
import AppButton from '@/components/shared/AppButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import { adminSections, getAdminSection } from '@/components/admin/sections'
import AppTabs from '@/components/shared/AppTabs.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import AdminAuditTab from '@/components/admin/AdminAuditTab.vue'
import AdminOverviewTab from '@/components/admin/AdminOverviewTab.vue'
import AdminPatientsTab from '@/components/admin/AdminPatientsTab.vue'
import AdminTherapistsTab from '@/components/admin/AdminTherapistsTab.vue'
import InviteTherapistModal from '@/components/admin/InviteTherapistModal.vue'
import '@/components/admin/admin-shared.css'

const route = useRoute()
const router = useRouter()
const adminStore = useAdminStore()

// The open tab lives in the URL (?tab=...), so Overview tiles can link straight to a filtered tab
// and a reload keeps the admin where they were.
const section = computed(() => getAdminSection(route.query.tab))
const activeTab = computed<string>({
  get() {
    return section.value.value
  },
  set(tab) {
    void router.replace({ path: '/admin', query: tab === 'overview' ? {} : { tab } })
  },
})

// A tab's content is created the first time it is opened, then kept, so its filters survive tab switches.
const visited = reactive(new Set<string>())
watch(activeTab, (tab) => visited.add(tab), { immediate: true })

const showInvite = ref(false)
const invites = ref(0)

// The new therapist exists as soon as the invite succeeds, while the dialog is still showing the
// one-time password, so refresh whatever is already on screen.
function handleInvited() {
  invites.value++
  if (adminStore.usersLoaded) void adminStore.loadUsers()
  if (adminStore.overview) void adminStore.loadOverview()
}

// Admin data is not kept in memory after leaving the module.
onBeforeUnmount(() => adminStore.clear())
</script>

<style scoped>
.admin-page {
  container: admin / inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  --page-gap: var(--spacing-5);
  gap: var(--page-gap);
  color: var(--text-primary);
  overflow-wrap: anywhere;
}
.admin-page :deep(.app-tabs) {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 5px;
  box-shadow: var(--shadow-card);
  gap: 4px;
}
.admin-page :deep(.app-tabs .sl-tab) {
  min-height: 44px;
  height: auto;
  padding: 8px 18px;
  border: 0;
  border-radius: 10px;
  font-weight: 600;
}
.admin-page :deep(.app-tabs .sl-tab[aria-selected='true']) {
  background: var(--primary-light);
  color: var(--primary-text);
}
@container admin (max-width: 510px) {
  /* Keep the tab controls in place when switching between one- and two-line descriptions. */
  .admin-page :deep(.page-header__subtitle) {
    min-height: 2lh;
    text-wrap: balance;
  }
  .admin-page :deep(.app-tabs) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .admin-page :deep(.app-tabs .sl-tab) {
    padding-inline: 4px;
    justify-content: center;
  }
}
</style>
