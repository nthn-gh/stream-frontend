<template>
  <div class="sl-table-wrap app-table">
    <!-- Focusable so keyboard users can scroll a table that is wider than its container. -->
    <div class="sl-table-scroll" :tabindex="caption ? 0 : undefined" :role="caption ? 'region' : undefined" :aria-label="caption">
      <table class="sl-data-table">
        <caption v-if="caption" class="sr-only">
          {{ caption }}
        </caption>
        <thead>
          <tr>
            <th
              v-for="col in columns"
              :key="col.key"
              scope="col"
              :style="col.width ? { width: col.width } : undefined"
            >
              <span v-if="col.hideLabel" class="sr-only">{{ col.label }}</span>
              <template v-else>{{ col.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <slot />
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Column {
  key: string
  label: string
  width?: string
  /** Keep the header for screen readers but do not show it (for example an actions column). */
  hideLabel?: boolean
}

defineProps<{
  columns: Column[]
  /** Names the table for assistive technology (rendered as a visually hidden <caption>). */
  caption?: string
}>()
</script>

<style scoped>
/* The .sl-* table classes (stream-locked.css) are light-only. These overrides put the table on the
   themed tokens so it follows dark mode, and style a row-header cell (<th scope="row">) like a cell. */
.app-table {
  background: var(--bg-card);
  border-color: var(--border);
  min-width: 0;
  max-width: 100%;
}
.app-table :deep(thead th) {
  background: var(--bg-input);
  color: var(--text-secondary);
  border-bottom-color: var(--border);
  padding: 0 var(--spacing-4);
  white-space: nowrap;
}
.app-table :deep(tbody td),
.app-table :deep(tbody th) {
  height: 64px;
  padding: var(--spacing-2) var(--spacing-4);
  border-bottom: 1px solid var(--border);
  font-size: 14px;
  color: var(--text-primary);
  text-align: left;
  font-weight: var(--weight-normal);
  vertical-align: middle;
}
.app-table :deep(tbody tr:last-child td),
.app-table :deep(tbody tr:last-child th) {
  border-bottom: none;
}
/* Positioned so visually hidden (absolutely positioned) labels inside cells are clipped by the
   scroll container instead of stretching the page sideways. */
.sl-table-scroll {
  position: relative;
  width: 100%;
}
.sl-table-scroll:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: -2px;
}
</style>
