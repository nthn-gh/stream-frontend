<template>
  <section class="directory" aria-labelledby="directory-title">
    <div class="directory-toolbar">
      <div class="list-heading">
        <h2 id="directory-title">{{ compact ? 'My patients' : 'Patient List' }}</h2>
        <span v-if="!loading && !failed" class="list-count" aria-live="polite"
          >{{ filtered.length
          }}<span v-if="filtered.length !== patients.length"> of {{ patients.length }}</span
          ><span class="sr-only"> patients</span></span
        >
      </div>
      <div class="filters">
        <label class="filter-search">
          <AppIcon :icon="Search" size="sm" />
          <input
            v-model="search"
            type="search"
            aria-label="Filter patient list"
            placeholder="Name, email or condition"
          />
        </label>
        <select v-model="status" class="sl-select sl-select-sm" aria-label="Patient status">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="needs_attention">Needs Attention</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
    </div>
    <p v-if="loading" class="notice" role="status">Loading patients…</p>
    <p v-else-if="failed" class="notice" role="alert">
      Unable to load patients. Refresh the page to try again.
    </p>
    <div v-else-if="!filtered.length" class="notice" role="status">
      <p>
        {{
          search || status !== 'all'
            ? 'No patients match these filters.'
            : 'No patients assigned yet.'
        }}
      </p>
      <button v-if="search || status !== 'all'" class="action" @click="clearFilters">
        Clear filters
      </button>
    </div>
    <table v-else aria-labelledby="directory-title">
      <thead>
        <tr>
          <th scope="col">Patient</th>
          <th scope="col">Condition</th>
          <th scope="col">Last session</th>
          <th scope="col">Status</th>
          <th scope="col"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="patient in visible" :key="patient.id" @click="open(patient.id)">
          <td>
            <div class="person">
              <AppAvatar
                :name="patient.name"
                :src="patient.avatar_url"
                size="sm"
                color="var(--primary-light)"
                aria-hidden="true"
              />
              <div>
                <strong :id="'person-' + patient.id">{{ patient.name }}</strong>
                <div class="email">{{ patient.email }}</div>
              </div>
            </div>
          </td>
          <td data-label="Condition">{{ patient.condition || 'Not recorded' }}</td>
          <td data-label="Last session">{{ formatDate(patient.last_session) }}</td>
          <td>
            <AppBadge
              :variant="
                patient.status === 'active'
                  ? 'success'
                  : patient.status === 'needs_attention'
                    ? 'warning'
                    : 'neutral'
              "
            >
              {{ (patient.status || 'unknown').replaceAll('_', ' ') }}
            </AppBadge>
          </td>
          <td>
            <button
              class="action"
              :aria-describedby="'person-' + patient.id"
              @click.stop="open(patient.id)"
            >
              View <AppIcon :icon="ChevronRight" size="sm" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <footer v-if="!loading && !failed && (pages > 1 || compact)">
      <RouterLink v-if="compact" class="action" to="/patients">View all patients</RouterLink>
      <div v-if="pages > 1" class="pagination">
        <span aria-live="polite"
          >{{ start + 1 }}–{{ start + visible.length }} of {{ filtered.length }}</span
        >
        <AppButton variant="secondary" size="small" :disabled="page === 1" @click="page--"
          >Previous</AppButton
        >
        <AppButton variant="secondary" size="small" :disabled="page === pages" @click="page++"
          >Next</AppButton
        >
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { usePortalDates } from '@/composables/usePortalDates'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronRight, Search } from 'lucide-vue-next'
import type { Patient } from '@/types'
import AppAvatar from './AppAvatar.vue'
import AppBadge from './AppBadge.vue'
import AppButton from './AppButton.vue'
import AppIcon from './AppIcon.vue'

const { dateText } = usePortalDates()

const props = defineProps<{
  patients: Patient[]
  loading: boolean
  failed: boolean
  compact?: boolean
  initialSearch?: string
  initialStatus?: string
}>()
const router = useRouter()
const search = ref(props.initialSearch || '')
const status = ref(props.initialStatus || 'all')
const page = ref(1)
const pageSize = computed(() => (props.compact ? 8 : 10))
const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return props.patients.filter(
    (patient) =>
      (status.value === 'all' || patient.status === status.value) &&
      (!query ||
        [patient.name, patient.email, patient.condition].some((field) =>
          field?.toLowerCase().includes(query),
        )),
  )
})
const pages = computed(() => Math.ceil(filtered.value.length / pageSize.value))
const start = computed(() => (page.value - 1) * pageSize.value)
const visible = computed(() => filtered.value.slice(start.value, start.value + pageSize.value))
function firstPage() {
  page.value = 1
}
defineExpose({ firstPage })
watch([search, status], firstPage)
watch(pages, (count) => {
  page.value = Math.min(page.value, Math.max(1, count))
})

function clearFilters() {
  search.value = ''
  status.value = 'all'
}
function open(id: string) {
  router.push('/patients/' + id)
}
function formatDate(date?: string | null) {
  if (!date) return 'No sessions'
  return dateText(date)
}
</script>

<style scoped>
.directory {
  container-type: inline-size;
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
  font-size: var(--font-size-sm);
}
.directory-toolbar,
footer,
.pagination,
.filters,
.person,
.filter-search,
.action {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}
.directory-toolbar,
footer {
  justify-content: space-between;
  flex-wrap: wrap;
  padding: var(--spacing-4) var(--spacing-5);
  gap: var(--spacing-3);
}
h2 {
  font-weight: 600;
  font-size: var(--font-size-lg);
}
.filters {
  flex-wrap: wrap;
  max-width: 100%;
}
.filter-search {
  flex: 1 1 250px;
  width: 250px;
  min-width: 0;
  padding-inline: var(--spacing-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-input);
  color: var(--text-muted);
}
.filter-search:focus-within {
  border-color: var(--border-focus);
  box-shadow: 0 0 0 3px var(--primary-light);
}
.filter-search input {
  outline: none;
  width: 100%;
  min-width: 0;
  height: 38px;
  color: var(--text-primary);
}
.filter-search input::placeholder {
  color: var(--text-muted);
}
select {
  min-height: 40px;
}
table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  color: var(--text-secondary);
}
th,
td {
  border-top: 1px solid var(--border);
  padding: 9px 12px;
}
th {
  font-size: 13px;
  background: color-mix(in srgb, var(--bg-input) 85%, var(--primary-light));
  font-weight: 600;
}
th:first-child,
td:first-child {
  padding-left: var(--spacing-5);
}
td:last-child {
  padding-right: var(--spacing-5);
}
td {
  overflow-wrap: anywhere;
}
td:first-child {
  width: 34%;
}
td:nth-child(2) {
  width: 22%;
}
td:nth-child(4) {
  text-transform: capitalize;
}
td:nth-child(3),
td:nth-child(4) {
  white-space: nowrap;
}
tbody tr {
  cursor: pointer;
}
tbody tr:hover,
tbody tr:focus-within {
  background: var(--bg-table-row-hover);
}
.person {
  gap: var(--spacing-3);
}
.list-heading {
  display: flex;
  align-items: center;
  gap: 10px;
}
.list-count {
  font-size: 13px;
  color: var(--primary-text);
  background: var(--primary-light);
  border-radius: 18px;
  padding: 2px 9px;
  font-weight: 650;
}
.person :deep(.sl-avatar) {
  color: var(--primary-text);
  font-weight: 700;
}
.person strong {
  font-weight: 600;
  color: var(--text-primary);
}
.email,
footer {
  font-size: 13px;
  color: var(--text-muted);
}
.action {
  justify-content: center;
  gap: 2px;
  margin-left: auto;
  min-width: 44px;
  min-height: 44px;
  font-size: 14px;
  color: var(--primary-text);
  font-weight: 600;
  cursor: pointer;
}
.action:hover {
  text-decoration: underline;
}
.notice {
  text-align: center;
  color: var(--text-muted);
  padding: var(--spacing-8);
}
.notice .action {
  margin-inline: auto;
}
footer {
  padding-block: var(--spacing-2);
  border-top: 1px solid var(--border);
}
footer .action {
  margin-left: 0;
}
.pagination {
  flex-wrap: wrap;
  margin-left: auto;
}
@media (max-width: 1180px) {
  .filter-search input {
    height: 44px;
  }
  select {
    min-height: 46px;
  }
}
@container (max-width: 720px) {
  .directory-toolbar,
  footer {
    padding-inline: var(--spacing-4);
  }
  .filters {
    width: 100%;
  }
  .filter-search,
  .filters select {
    width: 100%;
    flex: 1 1 200px;
  }
  table,
  tbody {
    display: block;
  }
  thead {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  tbody tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px;
    padding: var(--spacing-4);
    border-top: 1px solid var(--border);
  }
  tbody tr td {
    display: block;
    padding: 0;
    border: none;
  }
  td:first-child,
  td:nth-child(2) {
    width: auto;
    padding: 0;
  }
  td:last-child {
    grid-area: 1 / 2;
    padding-right: 0;
  }
  td:nth-child(4) {
    grid-area: 2 / 1;
  }
  td[data-label] {
    grid-column: 1 / -1;
    white-space: normal;
  }
  td[data-label]::before {
    content: attr(data-label) '  ';
    color: var(--text-muted);
    display: inline-block;
    width: 106px;
  }
}
</style>
