<template>
  <AppCard class="report-chart">
    <h3>{{ series.title }}</h3>
    <p>{{ series.description }}</p>
    <div v-if="series.points.length" class="plot">
      <Chart
        :type="series.unit ? 'line' : 'bar'"
        :data="chartData"
        :options="options"
        :aria-label="series.title + '. ' + series.description + ' Values listed below.'"
      />
    </div>
    <p v-else class="empty">{{ series.empty }}</p>
    <details v-if="series.points.length">
      <summary>View chart data</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{{ series.unit ? 'Completed' : 'Week starting' }}</th>
            <th scope="col">{{ series.unit ? 'ROM' : 'Sessions' }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(point, index) in series.points" :key="index">
            <th scope="row">{{ dates[index] }}</th>
            <td>{{ point.value }}{{ series.unit }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </AppCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Chart } from 'vue-chartjs'
import {
  Chart as ChartJS,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { useRecordChartColors } from '@/components/history/useRecordChartColors'
import AppCard from '@/components/shared/AppCard.vue'
import { chartLabels, type Series } from './model'

ChartJS.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
)
const props = defineProps<{ series: Series }>()
const colors = useRecordChartColors()
const dates = computed(() =>
  props.series.points.map(({ date }) =>
    props.series.unit
      ? new Date(date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
      : date,
  ),
)
const chartData = computed(() => {
  const color = props.series.unit ? colors.value.blue : colors.value.teal
  return {
    labels: chartLabels(props.series),
    datasets: [
      {
        label: props.series.title,
        data: props.series.points.map((p) => p.value),
        backgroundColor: color,
        borderColor: color,
        borderRadius: 5,
        maxBarThickness: 40,
        pointRadius: props.series.points.length > 45 ? 2 : 4,
        borderWidth: 2,
      },
    ],
  }
})
const options = computed(() => {
  const { text, grid } = colors.value
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false as const,
    layout: { padding: 6 },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items: { dataIndex: number }[]) => dates.value[items[0]!.dataIndex] ?? '',
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: text, maxTicksLimit: 6, maxRotation: 0 } },
      y: {
        beginAtZero: true,
        grid: { color: grid },
        ticks: {
          color: text,
          precision: 0,
          maxTicksLimit: 6,
          callback: (value: number | string) => value + props.series.unit,
        },
      },
    },
  }
})
</script>

<style scoped>
.report-chart {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
h3 {
  color: var(--text-primary);
  font-weight: 700;
  font-size: 18px;
}
p,
details {
  color: var(--text-secondary);
  font-size: 14px;
}
.plot,
.empty {
  position: relative;
  height: clamp(220px, 25cqi, 300px);
  margin: auto 0 0;
  padding-top: 12px;
}
.empty {
  display: grid;
  place-items: center;
  text-align: center;
}
summary {
  color: var(--primary-text);
  font-weight: 600;
  line-height: 44px;
  cursor: pointer;
}
table {
  width: 100%;
  text-align: left;
}
th,
td {
  border-top: 1px solid var(--border);
  padding-block: 8px;
}
tbody th {
  font-weight: 400;
}
@container report (min-width: 780px) {
  .report-chart {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-row: span 4;
    grid-template-rows: subgrid;
  }
}
</style>
