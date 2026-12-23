<template>
  <div class="page">
    <PageHeader title="Reports">
      <template #subtitle
        >{{ patients.length }} {{ patients.length === 1 ? 'patient' : 'patients' }} ·
        {{ activePatients }} active</template
      >
    </PageHeader>

    <p v-if="patientStore.error" class="report-error" role="alert">
      Unable to load patients. Refresh the page to try again.
    </p>
    <section v-else class="sl-card" aria-labelledby="progress-title">
      <div class="report-intro">
        <div class="report-mark"><AppIcon :icon="ChartNoAxesCombined" size="lg" /></div>
        <div>
          <h2 id="progress-title" class="t-h4">Patient progress</h2>
          <p class="report-copy">
            Review completed sessions, average score and range of motion before exporting a PDF.
          </p>
        </div>
      </div>
      <form class="report-filters" @submit.prevent="applyFilters">
        <div class="sl-field">
          <label for="rp-patient">Patient</label>
          <select
            id="rp-patient"
            v-model="selectedPatientId"
            class="sl-select"
            :disabled="isGenerating"
          >
            <option :value="null">Select a patient…</option>
            <option v-for="patient in patients" :key="patient.id" :value="patient.id">
              {{ patient.name }}
            </option>
          </select>
        </div>
        <div class="sl-field">
          <label for="rp-range">Date range</label>
          <select id="rp-range" v-model="rangeKey" class="sl-select" :disabled="isGenerating">
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="quarter">This quarter</option>
          </select>
        </div>
        <AppButton
          type="submit"
          :disabled="!selectedPatientId || isGenerating"
          :loading="isGenerating"
        >
          Generate report
        </AppButton>
        <AppButton
          v-if="reportData"
          variant="secondary"
          :disabled="isGenerating"
          @click="downloadReport"
        >
          <AppIcon :icon="Download" size="sm" /> Download PDF
        </AppButton>
      </form>
      <p v-if="reportError" role="alert" class="report-error">{{ reportError }}</p>
    </section>

    <div v-if="reportData" id="report-detail" class="sl-card">
      <div>
        <h2 class="t-h4">{{ reportData.patient.name }}</h2>
        <p class="report-copy">
          {{ reportStore.config.start_date }} – {{ reportStore.config.end_date }}
        </p>
        <div class="sl-grid sl-cols-3">
          <div>
            <div class="t-label text-secondary">Completed sessions</div>
            <div class="t-body-md">{{ reportData.metrics.total_sessions }}</div>
          </div>
          <div>
            <div class="t-label text-secondary">Avg. score</div>
            <div class="t-body-md">{{ percentText(reportData.metrics.avg_score) }}</div>
          </div>
          <div>
            <div class="t-label text-secondary">ROM change</div>
            <div class="t-body-md">{{ romChangeText }}</div>
          </div>
        </div>
      </div>

      <div v-if="romChartData.labels.length">
        <h3 class="t-label text-secondary" style="margin-bottom: var(--spacing-3)">
          Range of motion over time
        </h3>
        <div style="height: 220px">
          <Line :data="romChartData" :options="chartOptions" />
        </div>
      </div>

      <div v-if="reportData.exercise_breakdown.length">
        <h3 class="t-label text-secondary" style="margin-bottom: var(--spacing-3)">
          Exercise breakdown
        </h3>
        <AppTable
          :columns="[
            { key: 'exercise', label: 'Exercise' },
            { key: 'sessions', label: 'Sessions' },
            { key: 'score', label: 'Avg. score' },
          ]"
        >
          <tr v-for="row in reportData.exercise_breakdown" :key="row.exercise_name">
            <td class="t-body-md">{{ row.exercise_name }}</td>
            <td>{{ row.sessions_count }}</td>
            <td>{{ percentText(row.avg_score) }}</td>
          </tr>
        </AppTable>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from 'chart.js'
import { Download, ChartNoAxesCombined } from 'lucide-vue-next'
import { usePatientStore } from '@/stores/patientStore'
import { useReportStore } from '@/stores/reportStore'
import { storeToRefs } from 'pinia'
import { percentText } from '@/composables/patientStats'
import { formatMetric } from '@/composables/formatMetric'
import { localDayKey } from '@/composables/sessionRules'
import AppButton from '@/components/shared/AppButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppTable from '@/components/shared/AppTable.vue'
import PageHeader from '@/components/shared/PageHeader.vue'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend)

const patientStore = usePatientStore()
const reportStore = useReportStore()
const { patients } = storeToRefs(patientStore)
const { data, isGenerating, error: reportError } = storeToRefs(reportStore)

const selectedPatientId = ref<string | null>(null)
const rangeKey = ref<'30' | '90' | 'quarter'>('30')

// Only a successful generation in this view may enable a download.
const generatedRange = ref<string | null>(null)
const reportData = computed(() =>
  generatedRange.value === rangeKey.value && selectedPatientId.value === data.value?.patient.id
    ? data.value
    : null,
)

const activePatients = computed(() => patients.value.filter((p) => p.status === 'active').length)

function dateRange() {
  const end = new Date()
  const start = new Date()
  if (rangeKey.value === '30') start.setDate(end.getDate() - 30)
  else if (rangeKey.value === '90') start.setDate(end.getDate() - 90)
  else start.setMonth(Math.floor(end.getMonth() / 3) * 3, 1)
  // local calendar days (the UTC date can be the day before or after)
  return { start: localDayKey(start), end: localDayKey(end) }
}

async function applyFilters() {
  if (!selectedPatientId.value || isGenerating.value) return
  generatedRange.value = null
  const { start, end } = dateRange()
  reportStore.updateConfig({
    type: 'progress',
    patient_id: selectedPatientId.value,
    start_date: start,
    end_date: end,
  })
  const result = await reportStore.generateReport()
  if (result.success) generatedRange.value = rangeKey.value
}

async function downloadReport() {
  if (!reportData.value) return
  await reportStore.exportPDF('report-detail')
}

// A real change shows its sign; no change, or too few readings to compare, never shows "+0°"
const romChangeText = computed(() => {
  const change = reportData.value?.metrics.rom_improvement
  if (change == null) return formatMetric(null)
  return `${change > 0 ? '+' : ''}${formatMetric(change, '°')}`
})

const romChartData = computed(() => ({
  labels: (reportData.value?.chart_data.rom_progress ?? []).map((p) =>
    new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  ),
  datasets: [
    {
      label: 'ROM (degrees)',
      data: (reportData.value?.chart_data.rom_progress ?? []).map((p) => p.value),
      borderColor: '#0EA5E9',
      backgroundColor: 'rgba(14,165,233,0.12)',
      tension: 0.3,
      fill: true,
    },
  ],
}))

// Readings of different exercises share the line, so the tooltip names the exercise.
const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        afterLabel: (item: { dataIndex: number }) =>
          reportData.value?.chart_data.rom_progress[item.dataIndex]?.exercise ?? '',
      },
    },
  },
}

onMounted(async () => {
  await patientStore.fetchPatients()
})
</script>

<style scoped>
.report-copy {
  color: var(--text-secondary);
  font-size: 14px;
  margin: 4px 0 20px;
}
.report-filters {
  display: grid;
  align-items: end;
  grid-template-columns: minmax(0, 2fr) minmax(180px, 1fr) auto auto;
  gap: var(--spacing-4);
}
.report-filters select {
  height: 44px;
  padding-block: 0;
}
.report-filters > * {
  min-width: 0;
}
.report-error {
  margin-top: var(--spacing-4);
  color: var(--status-danger-text);
}
#report-detail {
  display: grid;
  gap: var(--spacing-6);
  margin-top: var(--spacing-5);
}
#report-detail > div {
  min-width: 0;
  overflow-wrap: anywhere;
}
#report-detail .text-secondary,
.report-filters label {
  color: var(--text-secondary);
}
@media (max-width: 940px) {
  .report-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 600px) {
  .report-filters {
    grid-template-columns: minmax(0, 1fr);
  }
  .sl-card {
    padding: var(--spacing-4);
  }
}

.report-intro {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 20px;
}
.report-intro .report-copy {
  margin-bottom: 0;
}
.report-mark {
  flex: none;
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  background: var(--primary-light);
  color: var(--primary-text);
  border-radius: 14px;
}
#report-detail .sl-grid > div {
  background: var(--bg-input);
  padding: 16px;
  border-radius: 12px;
}
#report-detail .sl-grid .t-body-md {
  font-size: 24px;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  margin-top: 6px;
}
@media (max-width: 480px) {
  .report-mark {
    display: none;
  }
}
</style>
