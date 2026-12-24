<template>
  <div class="reports">
    <PageHeader
      title="Reports"
      subtitle="Review a patient’s progress and download a report for their record."
    />

    <AppCard>
      <form class="filters" @submit.prevent="generate">
        <div class="field">
          <label for="rp-patient">Patient</label>
          <select id="rp-patient" v-model="patientId" class="sl-select" :disabled="busy" required>
            <option value="" disabled>Select a patient…</option>
            <option v-for="patient in patients" :key="patient.id" :value="patient.id">
              {{ patient.name }}
            </option>
          </select>
        </div>
        <div class="field">
          <label for="rp-range">Date range</label>
          <select id="rp-range" v-model="range" class="sl-select" :disabled="busy">
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="quarter">This quarter</option>
            <option value="custom">Custom dates</option>
          </select>
        </div>
        <div v-if="range === 'custom'" class="custom">
          <div class="field">
            <label for="rp-start">Start date</label>
            <input
              id="rp-start"
              v-model="start"
              class="sl-input"
              type="date"
              :max="end || today"
              required
              :disabled="busy"
            />
          </div>
          <div class="field">
            <label for="rp-end">End date</label>
            <input
              id="rp-end"
              v-model="end"
              class="sl-input"
              type="date"
              :min="start"
              :max="today"
              required
              :disabled="busy"
            />
          </div>
        </div>
        <AppButton type="submit" :disabled="!patientId || busy" :loading="store.isGenerating">
          Generate report
        </AppButton>
      </form>
      <p v-if="patientStore.error || store.error" class="error" role="alert">
        {{ patientStore.error ? 'Unable to load patients. Please refresh the page.' : store.error }}
      </p>
      <p v-else-if="!patientStore.isLoading && !patients.length" class="copy">
        No assigned patients available.
      </p>
    </AppCard>

    <p v-if="store.isGenerating" class="copy" role="status">Preparing patient report…</p>
    <article v-else-if="report" id="report-detail" class="report-grid">
      <AppCard class="summary">
        <div class="summary-header">
          <div>
            <div class="eyebrow">Patient progress report · Draft</div>
            <h2>{{ report.patient.name }}</h2>
            <p class="copy">{{ report.period }} · {{ report.zone }}</p>
          </div>
          <AppButton :loading="store.isExporting" @click="store.exportPDF">
            <AppIcon v-if="!store.isExporting" :icon="Download" size="sm" /> Download PDF
          </AppButton>
        </div>
        <dl class="fields">
          <div v-for="field in report.fields" :key="field.label">
            <dt>{{ field.label }}</dt>
            <dd>{{ field.value }}</dd>
          </div>
        </dl>
        <dl class="metrics">
          <div v-for="metric in report.metrics" :key="metric.label">
            <dt>{{ metric.label }}</dt>
            <dd>
              {{ metric.value }}<span>{{ metric.note }}</span>
            </dd>
          </div>
        </dl>
      </AppCard>

      <div class="charts">
        <ReportChart v-for="chart in report.charts" :key="chart.title" :series="chart" />
      </div>

      <AppCard v-for="table in report.tables" :key="table.title">
        <ReportTable :table="table" />
      </AppCard>

      <AppCard class="plans">
        <h3>Exercise plans</h3>
        <p class="copy">{{ report.planInfo }}</p>
        <ReportTable v-for="(plan, i) in report.plans" :key="i" :table="plan" />
        <p v-if="!report.plans.length" class="copy">No plans recorded for this period.</p>
      </AppCard>
      <p class="copy">Confidential · Report {{ report.reference }} · For therapist review</p>
    </article>
  </div>
</template>

<script setup lang="ts">
import { onInitialLoad } from '@/startup/initialData'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Download } from 'lucide-vue-next'
import { usePatientStore } from '@/stores/patientStore'
import { useReportStore } from '@/stores/reportStore'
import { useAuthStore } from '@/stores/authStore'
import { localDayKey } from '@/composables/sessionRules'
import AppButton from '@/components/shared/AppButton.vue'
import AppCard from '@/components/shared/AppCard.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import ReportChart from '@/reports/ReportChart.vue'
import ReportTable from '@/reports/ReportTable.vue'

const patientStore = usePatientStore()
const auth = useAuthStore()
const store = useReportStore()
const patients = computed(() =>
  patientStore.patients.filter(
    (patient) =>
      auth.therapistAccess === 'active' && patient.therapist_id === auth.therapistProfile?.id,
  ),
)
const patientId = ref('')
const range = ref('30')
const today = localDayKey(new Date())
const start = ref('')
const end = ref(today)
const busy = computed(() => store.isGenerating || store.isExporting)
const report = computed(() =>
  store.data?.patient.id === patientId.value &&
  patients.value.some((p) => p.id === patientId.value) &&
  !patientStore.error
    ? store.data
    : null,
)

function generate() {
  if (busy.value || !patientId.value) return
  const last = new Date()
  const first = new Date(last)
  if (range.value === 'quarter') first.setMonth(Math.floor(last.getMonth() / 3) * 3, 1)
  else if (range.value !== 'custom') first.setDate(last.getDate() - Number(range.value) + 1)
  const custom = range.value === 'custom'
  void store.generateReport(
    patientId.value,
    custom ? start.value : localDayKey(first),
    custom ? end.value : localDayKey(last),
  )
}

watch([patientId, range, start, end], () => store.clearReport(), { flush: 'sync' })
onInitialLoad(() => patientStore.fetchPatients())
onBeforeUnmount(() => store.clearReport())
</script>

<style scoped>
.reports {
  container: report / inline-size;
  --page-gap: var(--spacing-5);
  color: var(--text-primary);
  overflow-wrap: anywhere;
}
.reports,
.report-grid,
.charts {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--page-gap);
}
.filters,
.custom,
.fields,
.metrics {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.filters {
  align-items: end;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) auto;
}
.filters .field {
  font-size: 14px;
  color: var(--text-secondary);
  font-weight: 600;
  min-width: 0;
}
.filters :is(input, select) {
  display: block;
  min-width: 0;
  margin-top: 8px;
  padding-block: 0;
  height: 44px;
  color: var(--text-primary);
  background-color: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 11px;
  font-weight: 400;
  text-overflow: ellipsis;
}
.filters :is(input, select):focus {
  border-color: var(--border-focus);
}
.custom {
  grid-column: 1 / 3;
}
.error {
  margin-top: 14px;
  color: var(--status-danger-text);
}
.summary-header {
  display: flex;
  gap: 16px;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
}
.eyebrow {
  font-size: 14px;
  color: var(--primary-text);
  font-weight: 600;
}
h2 {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  margin-top: 4px;
}
h3 {
  font-size: 18px;
  font-weight: 700;
}
.copy,
dt,
.metrics span {
  font-size: 14px;
  font-weight: 400;
  color: var(--text-secondary);
}
.copy {
  margin-top: 4px;
}
.fields,
.metrics {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-top: 20px;
  gap: 18px;
}
.fields {
  padding-top: 20px;
  border-top: 1px solid var(--border);
}
dd {
  margin-top: 4px;
  font-size: 15px;
  font-weight: 600;
}
.metrics {
  gap: 12px;
}
.metrics > div {
  padding: 16px;
  background: var(--bg-input);
  border-radius: 12px;
}
.metrics dd {
  font-weight: 700;
  font-size: 23px;
  font-variant-numeric: tabular-nums;
}
.metrics span {
  display: block;
  margin-top: 4px;
}
.plans .report-table {
  border-top: 1px solid var(--border);
  padding-top: 18px;
  margin-top: 18px;
}
@container report (min-width: 780px) {
  .charts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container report (max-width: 900px) {
  .fields,
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container report (max-width: 660px) {
  .filters {
    grid-template-columns: minmax(0, 1fr);
  }
  .custom {
    grid-column: auto;
  }
  .summary-header .app-button {
    width: 100%;
  }
  .metrics > div {
    padding: 12px;
  }
  .metrics dd {
    font-size: 20px;
  }
}
@container report (max-width: 490px) {
  .custom {
    grid-template-columns: minmax(0, 1fr);
  }
  .fields > div:nth-child(7),
  .fields > div:nth-child(8) {
    grid-column: 1 / -1;
  }
}
@container report (max-width: 340px) {
  .metrics,
  .fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
