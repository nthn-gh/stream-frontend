<template>
  <div class="page">
    <PageHeader
      title="Reports"
      subtitle="Generate and export clinical reports for patients, clinics, or funders."
    />

    <div class="sl-grid sl-cols-4" style="margin-bottom: var(--spacing-6)">
      <StatCard label="Total patients" :value="String(patients.length)" icon-bg="var(--accent-blue-soft)" icon-color="var(--color-primary)">
        <template #icon><AppIcon :icon="Users" /></template>
      </StatCard>
      <!-- "Sessions this month" (it summed an all-time column) and "Avg. adherence rate" (no target to measure
           against) are hidden: the stored statistics are stale. See composables/patientStats.ts. -->
      <StatCard label="Active patients" :value="String(activePatients)" icon-bg="var(--accent-purple-bg)" icon-color="var(--accent-purple)">
        <template #icon><AppIcon :icon="CheckSquare" /></template>
      </StatCard>
    </div>

    <div class="sl-card" style="display: flex; gap: var(--spacing-4); flex-wrap: wrap; align-items: flex-end">
      <div class="sl-field" style="width: 200px">
        <label for="rp-range">Date range</label>
        <select id="rp-range" v-model="rangeKey" class="sl-select">
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="quarter">This quarter</option>
        </select>
      </div>
      <div class="sl-field" style="width: 220px">
        <label for="rp-patient">Patient</label>
        <select id="rp-patient" v-model="selectedPatientId" class="sl-select">
          <option :value="null">Select a patient…</option>
          <option v-for="patient in patients" :key="patient.id" :value="patient.id">{{ patient.name }}</option>
        </select>
      </div>
      <AppButton :disabled="!selectedPatientId || isGenerating" :loading="isGenerating" @click="applyFilters">
        Apply filters
      </AppButton>
    </div>

    <p v-if="reportError" class="t-body-sm" style="color: var(--color-error-text); margin-top: var(--spacing-3)">{{ reportError }}</p>
    <p v-else-if="!selectedPatientId" class="t-body-sm text-secondary" style="margin-top: var(--spacing-3)">
      Select a patient and apply filters to enable the reports below.
    </p>

    <div class="sl-grid sl-cols-2" style="margin-top: var(--spacing-6)">
      <button
        v-for="type in availableReportTypes"
        :key="type.key"
        type="button"
        class="sl-card report-card"
        :disabled="!reportData || isGenerating"
        @click="downloadReport()"
      >
        <div style="display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-3)">
          <div style="display: flex; align-items: center; gap: 12px">
            <div class="report-card__icon" :style="{ background: type.iconBg }">
              <AppIcon :icon="type.icon" :style="{ color: type.iconColor }" />
            </div>
            <h2 class="t-h4">{{ type.title }}</h2>
          </div>
          <span class="sl-btn-icon" aria-hidden="true"><AppIcon :icon="Download" /></span>
        </div>
        <p class="t-body-sm text-secondary" style="margin-top: var(--spacing-3); text-align: left">{{ type.description }}</p>
      </button>
    </div>

    <div v-if="reportData" id="report-detail" class="sl-card" style="margin-top: var(--spacing-6); display: flex; flex-direction: column; gap: var(--spacing-6)">
      <div>
        <h2 class="t-h4" style="margin-bottom: var(--spacing-4)">{{ reportData.patient.name }} — report summary</h2>
        <div class="sl-grid sl-cols-4">
          <div><div class="t-label text-secondary">Completed sessions</div><div class="t-body-md">{{ reportData.metrics.total_sessions }}</div></div>
          <div><div class="t-label text-secondary">Avg. score</div><div class="t-body-md">{{ percentText(reportData.metrics.avg_score) }}</div></div>
          <div><div class="t-label text-secondary">ROM change</div><div class="t-body-md">{{ romChangeText }}</div></div>
        </div>
      </div>

      <div v-if="romChartData.labels.length">
        <h3 class="t-label text-secondary" style="margin-bottom: var(--spacing-3)">Range of motion over time</h3>
        <div style="height: 220px">
          <Line :data="romChartData" :options="chartOptions" />
        </div>
      </div>

      <div v-if="reportData.exercise_breakdown.length">
        <h3 class="t-label text-secondary" style="margin-bottom: var(--spacing-3)">Exercise breakdown</h3>
        <AppTable :columns="[{ key: 'exercise', label: 'Exercise' }, { key: 'sessions', label: 'Sessions' }, { key: 'score', label: 'Avg. score' }]">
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
import {
  Users,
  Calendar,
  TrendingUp,
  CheckSquare,
  Download,
  Award,
  Clipboard,
} from 'lucide-vue-next'
import { usePatientStore } from '@/stores/patientStore'
import { useReportStore } from '@/stores/reportStore'
import { storeToRefs } from 'pinia'
import { percentText } from '@/composables/patientStats'
import { formatMetric } from '@/composables/formatMetric'
import { localDayKey } from '@/composables/sessionRules'
import AppButton from '@/components/shared/AppButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppTable from '@/components/shared/AppTable.vue'
import StatCard from '@/components/shared/StatCard.vue'
import PageHeader from '@/components/shared/PageHeader.vue'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend)

const patientStore = usePatientStore()
const reportStore = useReportStore()
const { patients } = storeToRefs(patientStore)
const { data: reportData, isGenerating, error: reportError } = storeToRefs(reportStore)

const selectedPatientId = ref<string | null>(null)
const rangeKey = ref<'30' | '90' | 'quarter'>('30')

// Every card downloads the same PDF (the summary below), so only the card whose description matches that PDF
// is offered. The others stay defined here, switched off, until their own report exists.
const reportTypes = [
  {
    key: 'progress',
    available: true,
    title: 'Monthly progress summary',
    description: 'Completed sessions, average score, and ROM change for the selected patient over the chosen date range.',
    icon: TrendingUp,
    iconBg: 'var(--accent-blue-soft)',
    iconColor: 'var(--color-primary)',
  },
  {
    key: 'sessions',
    available: false,
    title: 'Sessions report',
    description: 'Completed sessions per week for the selected patient.',
    icon: CheckSquare,
    iconBg: 'var(--accent-teal-bg)',
    iconColor: 'var(--color-teal)',
  },
  {
    key: 'completion-log',
    available: false,
    title: 'Exercise completion log',
    description: 'Full session-by-session log with sets, reps, and accuracy for audit or insurance.',
    icon: Clipboard,
    iconBg: 'var(--accent-purple-bg)',
    iconColor: 'var(--accent-purple)',
  },
  {
    key: 'outcomes',
    available: false,
    title: 'Clinical outcomes report',
    description: 'ROM, strength, and balance score trends for referring physicians.',
    icon: Award,
    iconBg: 'var(--accent-orange-bg)',
    iconColor: 'var(--accent-orange)',
  },
] as const
const availableReportTypes = reportTypes.filter((type) => type.available)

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
  if (!selectedPatientId.value) return
  const { start, end } = dateRange()
  reportStore.updateConfig({
    type: 'progress',
    patient_id: selectedPatientId.value,
    start_date: start,
    end_date: end,
  })
  await reportStore.generateReport()
}

async function downloadReport() {
  if (!reportData.value) {
    await applyFilters()
  }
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
.report-card {
  text-align: left;
  cursor: pointer;
  border: 1px solid var(--color-slate-200);
  font-family: inherit;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
}
.report-card:hover:not(:disabled) {
  border-color: var(--color-slate-300);
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
.report-card:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.report-card__icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-lg);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
</style>
