<template>
  <section class="report-table">
    <h3>{{ table.title }}</h3>
    <p>{{ table.description }}</p>
    <table v-if="table.rows.length" :aria-label="table.title">
      <thead>
        <tr>
          <th
            v-for="(name, i) in table.columns"
            :key="name"
            scope="col"
            :style="{ width: table.widths[i] + '%' }"
          >
            {{ name }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, rowIndex) in table.rows" :key="rowIndex">
          <th scope="row" :data-label="table.columns[0]">{{ row[0] }}</th>
          <td v-for="(value, i) in row.slice(1)" :key="i" :data-label="table.columns[i + 1]">
            {{ value }}
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="empty">{{ table.empty }}</p>
  </section>
</template>

<script setup lang="ts">
import type { Table } from './model'
defineProps<{ table: Table }>()
</script>

<style scoped>
.report-table {
  min-width: 0;
}
h3 {
  font-size: 18px;
  font-weight: 700;
}
p {
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 14px;
  max-width: 88ch;
}
table,
.empty {
  margin-top: 16px;
  border-top: 1px solid var(--border);
}
.empty {
  padding-top: 14px;
  color: var(--text-muted);
}
table {
  width: 100%;
  table-layout: fixed;
  font-size: 14px;
  text-align: left;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: 14px 10px;
  vertical-align: top;
  white-space: pre-wrap;
  font-weight: 400;
}
th {
  font-weight: 600;
}
thead th {
  color: var(--text-secondary);
  background: var(--bg-input);
}
tbody tr {
  border-top: 1px solid var(--border);
}
@container report (max-width: 850px) {
  thead {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  table,
  tbody {
    display: block;
  }
  tbody tr {
    display: grid;
    gap: 14px;
    padding-block: 16px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  tbody tr:first-child {
    border: 0;
  }
  th,
  td {
    padding: 0;
  }
  th,
  td[data-label='Note'],
  td[data-label='Message'],
  td[data-label='Instructions'],
  td[data-label='Recorded checks'] {
    grid-column: 1 / -1;
  }
  [data-label]::before {
    content: attr(data-label);
    display: block;
    color: var(--text-muted);
    font-size: 13px;
    font-weight: 500;
    margin-bottom: 4px;
  }
}
</style>
