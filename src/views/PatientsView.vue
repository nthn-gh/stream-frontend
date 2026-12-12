<template>
  <div class="page">
    <!-- Add Patient Modal -->
    <AddPatientModal 
      :isOpen="showAddPatientModal" 
      :therapistId="authStore.therapistProfile?.id || ''" 
      @close="showAddPatientModal = false" 
      @patientAdded="handlePatientAdded" 
    />

    <PageHeader title="Patients" subtitle="Manage and monitor all your patients">
      <template #actions>
        <AppButton variant="secondary" class="btn-secondary btn-icon-gap" @click="showAddPatientModal = true">
          <AppIcon :icon="UserPlus" />
          <span>Add Patient</span>
        </AppButton>
        <AppButton variant="primary" class="btn-icon-gap" @click="router.push('/assign-exercise')">
          <AppIcon :icon="Plus" />
          <span>Assign Exercise</span>
        </AppButton>
      </template>
    </PageHeader>

    <!-- Content -->
    <AppCard class="dash-card">
      <!-- Toolbar -->
      <div class="table-header">
        <h3 class="h4">Patient List</h3>
        <div class="table-controls">
          <div class="search-input">
            <AppIcon :icon="Search" size="sm" class="search-icon" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Search by name or email..."
              @input="filterPatients"
            />
          </div>
          <select
            v-model="statusFilter"
            class="sl-select sl-select-sm"
            @change="filterPatients"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="needs_attention">Needs Attention</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      <!-- Loading -->
      <div v-if="isLoading" class="loading-state">
        <div class="spinner"></div>
      </div>

      <!-- Empty State -->
      <div v-else-if="filteredPatients.length === 0" class="empty-state-inline">
        <Users :size="48" aria-hidden="true" style="color: var(--text-muted);" />
        <p style="color: var(--text-secondary); margin-top: var(--spacing-2);">No patients found</p>
      </div>

      <!-- Table -->
      <div v-else class="patient-table-section">
        <div class="patient-table-scroll" role="region" aria-label="Patient list" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>PATIENT</th>
              <th>CONDITION</th>
              <th>LAST SESSION</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="patient in paginatedPatients" :key="patient.id" @click="viewPatient(patient.id)">
              <td>
                <div class="patient-cell">
                  <div v-if="patient.avatar_url" class="patient-avatar-img">
                    <img :src="patient.avatar_url" :alt="patient.name" />
                  </div>
                  <div v-else class="patient-avatar">{{ getInitials(patient.name) }}</div>
                  <div>
                    <div class="patient-name">{{ patient.name }}</div>
                    <div class="patient-email">{{ patient.email }}</div>
                  </div>
                </div>
              </td>
              <td>{{ patient.condition }}</td>
              <td style="color: var(--text-muted)">{{ formatDate(patient.last_session) }}</td>
              <td><AppBadge :variant="getStatusVariant(patient.status)">{{ formatStatus(patient.status) }}</AppBadge></td>
              <td>
                <AppButton variant="secondary" class="btn-ghost btn-sm" @click.stop="viewPatient(patient.id)">View</AppButton>
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        <!-- Pagination -->
        <div v-if="totalPages > 1" class="table-footer">
          <span class="caption" style="color: var(--text-secondary);">
            Showing {{ ((currentPage - 1) * perPage) + 1 }} to {{ Math.min(currentPage * perPage, filteredPatients.length) }} of {{ filteredPatients.length }} patients
          </span>
          <div class="pagination">
            <AppButton
              variant="secondary"
              class="btn-ghost btn-sm"
              :disabled="currentPage === 1"
              @click="currentPage--"
            >
              Previous
            </AppButton>
            <AppButton
              variant="secondary"
              class="btn-ghost btn-sm"
              :disabled="currentPage >= totalPages"
              @click="currentPage++"
            >
              Next
            </AppButton>
          </div>
        </div>
      </div>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Search, Users, Plus, UserPlus } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
import { usePatientStore } from '@/stores/patientStore'
import { useAuthStore } from '@/stores/authStore'
import { storeToRefs } from 'pinia'
import AppCard from '@/components/shared/AppCard.vue'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppButton from '@/components/shared/AppButton.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import AddPatientModal from '@/components/modals/AddPatientModal.vue'

const router = useRouter()
const route = useRoute()
const patientStore = usePatientStore()
const authStore = useAuthStore()

const { patients, isLoading } = storeToRefs(patientStore)

const showAddPatientModal = ref(false)
const searchQuery = ref((route.query.search as string) || '')
const statusFilter = ref((route.query.status as string) || 'all')
const currentPage = ref(1)
const perPage = 10

const filteredPatients = computed(() => {
  let result = patients.value

  if (statusFilter.value !== 'all') {
    result = result.filter((p) => p.status === statusFilter.value)
  }

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    result = result.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.email.toLowerCase().includes(query) ||
        (p.condition ?? '').toLowerCase().includes(query),
    )
  }

  return result
})

const totalPages = computed(() => Math.ceil(filteredPatients.value.length / perPage))

const paginatedPatients = computed(() => {
  const start = (currentPage.value - 1) * perPage
  return filteredPatients.value.slice(start, start + perPage)
})

const filterPatients = () => {
  currentPage.value = 1
}

const getInitials = (name: string) => {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

const formatDate = (date?: string | null) => {
  if (!date) return 'No sessions'
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

const formatStatus = (status: string | null) => {
  return (status ?? 'unknown').split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

const getStatusVariant = (status: string | null): 'success' | 'warning' | 'error' | 'info' | 'neutral' => {
  if (status === 'active') return 'success'
  if (status === 'needs_attention') return 'warning'
  return 'neutral'
}

const viewPatient = (id: string) => {
  router.push(`/patients/${id}`)
}

const handlePatientAdded = async () => {
  // Refresh the patient list after adding a new patient
  await patientStore.fetchPatients()
  currentPage.value = 1 // Reset to first page
}

onMounted(async () => {
  await patientStore.fetchPatients()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  /* published so PageHeader can subtract the flex gap from its 32px bottom margin */
  --page-gap: var(--spacing-6);
  gap: var(--page-gap);
}

/* .dash-card: AppCard hardcodes bg-white/border-slate-200/shadow-md
   with no dark-mode handling (same gap fixed in DashboardView.vue). */
.dash-card {
  background: var(--bg-card);
  border-color: var(--border);
  box-shadow: var(--shadow-card);
}

.btn-icon-gap {
  gap: var(--spacing-2);
}

/* .btn-primary removed: the header's "Assign Exercise" button now
   renders through AppButton's own native primary variant. .btn-secondary
   is kept -- it's a primary-outline look (white bg, primary-colored
   border/text), not the neutral bordered-card look AppButton's native
   secondary variant provides, so no clean native match exists. */
.btn-secondary {
  background: var(--bg-card);
  color: var(--primary-text);
  border: 1px solid var(--primary);
  cursor: pointer;
  height: 40px;
  padding: 0 var(--spacing-5);
  border-radius: var(--radius-md);
  font: inherit;
  font-size: var(--font-size-sm);
  font-weight: 600;
  transition: all 0.15s;
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}

.btn-secondary:hover {
  background: var(--primary-light);
}

.table-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--spacing-4);
}

.table-controls {
  display: flex;
  gap: var(--spacing-2);
}

.search-input {
  position: relative;
  width: 240px;
}

.search-icon {
  position: absolute;
  left: var(--spacing-3);
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.search-input input {
  width: 100%;
  height: 36px;
  padding: 0 var(--spacing-3) 0 calc(var(--spacing-3) * 2 + 16px);
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  outline: none;
}

.search-input input:focus {
  border-color: var(--border-focus);
}

.loading-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.empty-state-inline {
  text-align: center;
  padding: var(--spacing-12) var(--spacing-4);
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 640px;
}
.patient-table-section { min-width: 0; }
.patient-table-scroll { width: 100%; overflow-x: auto; }
.patient-table-scroll:focus-visible { outline: 2px solid var(--border-focus); outline-offset: -2px; }

.data-table th {
  text-align: left;
  font-size: var(--font-size-xs);
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-muted);
  padding: var(--spacing-2) var(--spacing-4);
  background: var(--bg-hover);
  border-bottom: 1px solid var(--border);
}

.data-table td {
  padding: var(--spacing-3) var(--spacing-4);
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.data-table tbody tr {
  transition: background 0.12s;
  cursor: pointer;
}

.data-table tbody tr:hover {
  background: var(--bg-table-row-hover);
}

.data-table tbody tr:last-child td {
  border-bottom: none;
}

.patient-cell {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
}

.patient-avatar {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-full);
  background: var(--color-primary-solid);
  color: white;
  font-size: var(--font-size-xs);
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.patient-avatar-img {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-full);
  overflow: hidden;
  flex-shrink: 0;
}

.patient-avatar-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.patient-name {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--text-primary);
}

.patient-email {
  font-size: var(--font-size-xs);
  color: var(--text-muted);
}

.btn-ghost {
  background: none;
  border: 1px solid var(--border);
  cursor: pointer;
  padding: 0 var(--spacing-4);
  border-radius: var(--radius-md);
  font: inherit;
  font-size: var(--font-size-sm);
  color: var(--primary-text);
  font-weight: 600;
  transition: background 0.15s, border-color 0.15s;
}

.btn-ghost:hover {
  background: var(--primary-light);
  border-color: var(--primary);
}

.btn-sm {
  height: 32px;
}

.btn-ghost:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.table-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: var(--spacing-4);
  margin-top: var(--spacing-4);
  border-top: 1px solid var(--border);
}

.pagination {
  display: flex;
  gap: var(--spacing-2);
}
@media (max-width: 1180px) {
  .btn-secondary,.btn-sm { min-height: 44px; }
}
@media (max-width: 767px) {
  .table-header,.table-controls,.table-footer { flex-wrap: wrap; gap: var(--spacing-3); }
  .table-controls,.search-input { width: 100%; }
  .table-controls > select { flex: 1; }
  .patient-email { overflow-wrap: anywhere; }
}
</style>
