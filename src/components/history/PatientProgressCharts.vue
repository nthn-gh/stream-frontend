<template>
  <section class="progress" aria-labelledby="progress-heading">
    <div class="progress-head">
      <h2 id="progress-heading" class="h4">Progress over time</h2>
      <p class="progress-copy">Each point represents one completed session. Sessions are evenly spaced, from oldest to newest.</p>
    </div>

    <div v-if="!options.length" class="progress-empty" data-testid="progress-empty">
      No completed sessions yet. Charts appear after the patient finishes a session.
    </div>

    <template v-else>
      <div class="filters">
        <div class="filter">
          <label class="filter-label" :for="exerciseId">Exercise</label>
          <select :id="exerciseId" v-model="selectedKey" class="sl-select" data-testid="progress-exercise">
            <option v-for="option in options" :key="option.key" :value="option.key">
              {{ option.name }} ({{ option.sessions }} {{ option.sessions === 1 ? 'session' : 'sessions' }})
            </option>
          </select>
        </div>
        <div class="filter">
          <label class="filter-label" :for="rangeId">Period</label>
          <select :id="rangeId" v-model="range" class="sl-select" data-testid="progress-range">
            <option v-for="option in RANGE_OPTIONS" :key="option.key" :value="option.key">{{ option.label }}</option>
          </select>
        </div>
      </div>

      <p v-if="!inRange.length" class="progress-empty" data-testid="progress-none-in-range">
        No completed {{ selected?.name }} sessions in this period. Choose a longer period.
      </p>

      <template v-else>
        <div class="charts">
          <figure class="chart-figure" data-testid="accuracy-figure">
            <figcaption class="chart-title">
              <span class="chart-name">Accuracy</span>
              <span class="chart-unit">Higher percentages are closer to the target range.</span>
            </figcaption>
            <div v-if="accuracy.length" class="chart-wrap">
              <Line :data="accuracyData" :options="accuracyOptions" :aria-label="accuracyLabel" />
            </div>
            <p v-else class="chart-empty" data-testid="accuracy-empty">
              No accuracy to chart for this period.
              <template v-if="exclusionSentence">{{ exclusionSentence }}.</template>
            </p>
            <p v-if="accuracy.length === 1" class="chart-single" data-testid="accuracy-single">
              Only one session with an accuracy so far: {{ accuracy[0]!.value }}% on {{ dateText(accuracy[0]!.row.date) }}.
              A trend needs at least two.
            </p>
          </figure>

          <figure class="chart-figure" data-testid="rom-figure">
            <figcaption class="chart-title">
              <span class="chart-name">Range of motion</span>
              <span class="chart-unit">Largest single movement per session, in degrees.</span>
            </figcaption>
            <div v-if="rom.length" class="chart-wrap">
              <Line :data="romData" :options="romOptions" :aria-label="romLabel" />
            </div>
            <p v-else class="chart-empty" data-testid="rom-empty">No range of motion was recorded in this period.</p>
            <p v-if="rom.length === 1" class="chart-single" data-testid="rom-single">
              Only one session with a range of motion so far: {{ romText(rom[0]!.value) }} on {{ dateText(rom[0]!.row.date) }}.
              A trend needs at least two.
            </p>
          </figure>
        </div>

        <AppTable
          class="records chart-table"
          :caption="`Sessions behind the charts: ${selected?.name}, oldest first`"
          :columns="tableColumns"
        >
          <tr v-for="row in inRange" :key="row.id" data-testid="progress-row">
            <th scope="row" class="cell-date">{{ dateTimeText(row.date) }}</th>
            <td data-label="Reps done / prescribed">{{ repsText(row) }}</td>
            <td data-label="Accuracy">
              <span>{{ accuracyText(row.accuracy) }}</span>
              <span v-if="accuracyNote(row.accuracy)" class="cell-note">{{ accuracyNote(row.accuracy) }}</span>
            </td>
            <td data-label="ROM">{{ romText(row.rom) }}</td>
          </tr>
        </AppTable>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { usePortalDates } from '@/composables/usePortalDates'
import { computed, ref, useId } from 'vue'
import { Line } from 'vue-chartjs'
import {
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
  type TooltipItem,
} from 'chart.js'
import AppTable from '@/components/shared/AppTable.vue'
import {
  accuracyNote,
  accuracyText,
  repsText,
  romText,
  type HistoryRow,
} from '@/composables/sessionHistory'
import {
  accuracyExclusions,
  accuracyPoints,
  exclusionText,
  exerciseOptions,
  RANGE_OPTIONS,
  romPoints,
  sessionsInRange,
  type RangeKey,
  type SeriesPoint,
} from '@/composables/progressSeries'
import { useRecordChartColors } from '@/components/history/useRecordChartColors'

const { dateText, shortDateText, dateTimeText } = usePortalDates('Asia/Manila')

const chartColors = useRecordChartColors()

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Legend, Tooltip)

const props = defineProps<{
  rows: HistoryRow[]
  /** The moment "last 30 days" counts back from; passed in so tests are exact. */
  now?: Date
}>()

const exerciseId = useId()
const rangeId = useId()

const options = computed(() => exerciseOptions(props.rows))
const chosenKey = ref<string | null>(null)
const range = ref<RangeKey>('all')

// The chosen exercise, or the first (most drawable) one when nothing is chosen or it is no longer in the list.
const selected = computed(() => options.value.find((option) => option.key === chosenKey.value) ?? options.value[0] ?? null)
// What the select shows: the effective exercise, so it never sits blank before the first choice
const selectedKey = computed({
  get: () => selected.value?.key ?? '',
  set: (key: string) => {
    chosenKey.value = key
  },
})

const inRange = computed(() =>
  selected.value ? sessionsInRange(props.rows, selected.value.key, range.value, props.now ?? new Date()) : [],
)
const accuracy = computed(() => accuracyPoints(inRange.value))
const rom = computed(() => romPoints(inRange.value))
const exclusionSentence = computed(() => exclusionText(accuracyExclusions(inRange.value)))

const tableColumns = [
  { key: 'date', label: 'Date' },
  { key: 'reps', label: 'Reps done / prescribed' },
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'rom', label: 'ROM' },
]

// ---------------------------------------------------------------- chart text for assistive technology

function describe(name: string, points: SeriesPoint[], format: (value: number) => string) {
  if (!points.length) return `${name}: no data for this period.`
  const first = points[0]!
  const last = points[points.length - 1]!
  const values = points.map((point) => point.value)
  return (
    `${name}, ${points.length} ${points.length === 1 ? 'session' : 'sessions'}: ` +
    `first ${format(first.value)} on ${dateText(first.row.date)}, latest ${format(last.value)} on ${dateText(last.row.date)}, ` +
    `lowest ${format(Math.min(...values))}, highest ${format(Math.max(...values))}. The table below lists every session.`
  )
}
const accuracyLabel = computed(() => describe('Accuracy line chart', accuracy.value, (value) => `${value}%`))
const romLabel = computed(() => describe('Range of motion line chart', rom.value, (value) => `${value.toFixed(1)} degrees`))

// ---------------------------------------------------------------- Chart.js data

const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function dataset(points: SeriesPoint[], label: string, colour: string, pointStyle: 'circle' | 'triangle') {
  return {
    labels: points.map((point) => shortDateText(point.row.date)),
    datasets: [
      {
        label,
        data: points.map((point) => point.value),
        borderColor: colour,
        backgroundColor: colour,
        borderWidth: 2,
        tension: 0, // straight lines: nothing is drawn between sessions that was not measured
        fill: false,
        pointStyle,
        pointRadius: 5,
        pointHoverRadius: 7,
      },
    ],
  }
}

const accuracyData = computed(() =>
  dataset(accuracy.value, 'Accuracy (%)', chartColors.value.blue, 'circle'),
)
const romData = computed(() => dataset(rom.value, 'Range of motion (degrees)', chartColors.value.teal, 'triangle'))

function chartOptions(points: () => SeriesPoint[], yTitle: string, valueText: (value: number) => string, yAxis: object) {
  return computed<ChartOptions<'line'>>(() => {
    const { text, grid } = chartColors.value
    return {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 6 } },
      animation: reducedMotion ? false : undefined,
      plugins: {
        legend: { display: false }, // one dataset per chart; the figure caption names it
        tooltip: {
          callbacks: {
            title: (items: TooltipItem<'line'>[]) => dateTimeText(points()[items[0]!.dataIndex]?.row.date ?? null),
            label: (item: TooltipItem<'line'>) => `${yTitle}: ${valueText(item.parsed.y ?? 0)}`,
            afterLabel: (item: TooltipItem<'line'>) => {
              const row = points()[item.dataIndex]?.row
              return row ? repsText(row) : ''
            },
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: 'Session date', color: text },
          ticks: { color: text, maxTicksLimit: 6, maxRotation: 0 },
          grid: { color: grid },
        },
        y: {
          title: { display: true, text: yTitle, color: text },
          ticks: { color: text, maxTicksLimit: 6, maxRotation: 0 },
          grid: { color: grid },
          ...yAxis,
        },
      },
    }
  })
}

const accuracyOptions = chartOptions(() => accuracy.value, 'Accuracy (%)', (value) => `${value}%`, { min: 0, max: 100 })
const romOptions = chartOptions(() => rom.value, 'Range of motion (degrees)', (value) => `${value.toFixed(1)} deg`, {
  beginAtZero: true,
})
</script>

<style scoped src="./recordTables.css"></style>
<style scoped>
.progress { container: progress / inline-size; }

.progress-head {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
  margin-bottom: var(--spacing-4);
}

.progress-copy,
.chart-unit,
.chart-empty,
.chart-single,
.cell-note {
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

.progress-empty {
  padding: var(--spacing-4);
  border: 1px dashed var(--border);
  border-radius: 16px;
  text-align: center;
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

.filters {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: var(--spacing-4);
  margin-bottom: var(--spacing-4);
}

.filter {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
  min-width: 0;
}

.filter select {
  width: 100%;
  min-width: 0;
  text-overflow: ellipsis;
}

.filter-label {
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.charts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--spacing-6);
  padding-top: var(--spacing-5);
  border-top: 1px solid var(--border);
}

.chart-figure {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  min-width: 0;
}

.chart-title {
  display: flex;
  flex-direction: column;
}

.chart-name {
  color: var(--text-primary);
  font-size: var(--font-size-base);
  font-weight: 700;
}

.chart-wrap {
  position: relative;
  min-width: 0;
  height: clamp(240px, 26cqi, 300px);
}

.chart-empty,
.chart-single {
  margin: 0;
}

.chart-table {
  margin-top: var(--spacing-6);
}

.cell-note {
  display: block;
  font-size: var(--font-size-xs);
}

@container progress (min-width: 780px) {
  .chart-figure {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-row: span 3;
    grid-template-rows: subgrid;
    align-items: start;
  }
}
@container progress (width < 780px) {
  .charts { grid-template-columns: minmax(0, 1fr); }
}
@container progress (width < 580px) {
  .chart-table :deep(.sl-data-table thead) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .chart-table :deep(table.sl-data-table), .chart-table :deep(.sl-data-table tbody),
  .chart-table :deep(td[data-label]::before) { display: block; }
  .chart-table :deep(.sl-data-table tbody tr) { display: grid; }
  .chart-table :deep(.sl-data-table tbody tr + tr) { border-top: 1px solid var(--border); }
  .chart-table :deep(.sl-data-table tbody tr > *) { min-width: 0; height: auto; border: 0; padding: 0; }
  .filters { grid-template-columns: minmax(0, 1fr); }
  .chart-table :deep(tbody tr) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cell-date { grid-column: 1 / -1; }
  .chart-table :deep(td[data-label="Reps done / prescribed"]) { grid-column: 1 / -1; }
}
</style>
