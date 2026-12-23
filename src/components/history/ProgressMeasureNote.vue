<template>
  <details class="measure" data-testid="measure-note">
    <summary class="measure-summary">{{ PROGRESS_MEASUREMENT.title }}</summary>
    <div class="measure-body">
      <p class="measure-text">{{ PROGRESS_MEASUREMENT.intro }}</p>
      <dl class="measure-list">
        <div v-for="item in PROGRESS_MEASUREMENT.items" :key="item.term" class="measure-item">
          <dt class="measure-term">{{ item.term }}</dt>
          <dd class="measure-text">{{ item.text }}</dd>
        </div>
      </dl>
      <p class="measure-text">{{ PROGRESS_MEASUREMENT.footnote }}</p>
    </div>
  </details>
</template>

<script setup lang="ts">
import { PROGRESS_MEASUREMENT } from '@/content/progressMeasurement'
</script>

<style scoped>
.measure {
  margin-top: var(--spacing-6);
  padding: var(--spacing-3) var(--spacing-4);
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--bg-input);
}

.measure-summary {
  min-height: 44px;
  display: flex;
  align-items: center;
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  font-weight: 700;
  cursor: pointer;
}

.measure-summary::after {
  content: '';
  width: 9px;
  height: 9px;
  flex: none;
  margin-inline: auto 4px;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.measure[open] .measure-summary::after { transform: rotate(225deg); }

.measure-summary:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 2px;
}

.measure-body {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3);
  padding-bottom: var(--spacing-2);
}

.measure-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3);
  margin: 0;
}

.measure-term {
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  font-weight: 700;
}

.measure-text {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  line-height: 1.5;
  max-width: 72ch;
}
</style>
