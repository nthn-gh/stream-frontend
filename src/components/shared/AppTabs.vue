<template>
  <div>
    <div class="sl-tabs app-tabs" role="tablist" :aria-label="label" @keydown="handleKeydown">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        :ref="(el) => setTabRef(tab.value, el)"
        class="sl-tab"
        role="tab"
        :aria-selected="tab.value === modelValue"
        :tabindex="tab.value === modelValue ? 0 : -1"
        :id="`tab-${tab.value}`"
        :aria-controls="`tabpanel-${tab.value}`"
        type="button"
        @click="$emit('update:modelValue', tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>
    <div
      v-for="tab in tabs"
      :key="tab.value"
      :id="`tabpanel-${tab.value}`"
      role="tabpanel"
      :aria-labelledby="`tab-${tab.value}`"
      :hidden="tab.value !== modelValue"
      style="margin-top: var(--spacing-6)"
    >
      <slot :name="tab.value" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'

interface Tab {
  value: string
  label: string
}

const props = defineProps<{
  tabs: Tab[]
  modelValue: string
  /** Accessible name of the tab list. */
  label?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const tabRefs = new Map<string, HTMLElement>()

function setTabRef(value: string, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLElement) tabRefs.set(value, el)
  else tabRefs.delete(value)
}

// WAI-ARIA tabs: one tab stop; Left/Right (and Home/End) move between tabs and select.
function handleKeydown(event: KeyboardEvent) {
  const index = props.tabs.findIndex((tab) => tab.value === props.modelValue)
  if (index === -1) return

  let next = index
  if (event.key === 'ArrowRight') next = (index + 1) % props.tabs.length
  else if (event.key === 'ArrowLeft') next = (index - 1 + props.tabs.length) % props.tabs.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = props.tabs.length - 1
  else return

  event.preventDefault()
  const target = props.tabs[next]
  if (!target) return
  emit('update:modelValue', target.value)
  tabRefs.get(target.value)?.focus()
}
</script>

<style scoped>
/* .sl-tab (stream-locked.css) is light-only and its selected colour, --color-primary on white, is
   2.77:1. These overrides use the themed tokens: the selected label is --color-primary-solid
   (4.83:1 on the light page) and --text-link in dark mode. */
/* The baseline is an inset shadow, not a border: the tab list scrolls sideways on narrow screens,
   and the spec's -1px tab overlap on a real border made it scroll vertically as well. */
.app-tabs {
  border-bottom: none;
  box-shadow: inset 0 -1px 0 var(--border);
  overflow-x: auto;
  overflow-y: hidden;
}
.app-tabs .sl-tab {
  color: var(--text-secondary);
  white-space: nowrap;
  flex: none;
  margin-bottom: 0;
}
.app-tabs .sl-tab:hover {
  background: var(--bg-hover);
}
.app-tabs .sl-tab[aria-selected='true'] {
  background: var(--bg-card);
  color: var(--color-primary-solid);
  border-bottom-color: var(--color-primary-solid);
}
.dark .app-tabs .sl-tab[aria-selected='true'] {
  color: var(--text-link);
  border-bottom-color: var(--text-link);
}
@media (max-width: 900px) {
  .app-tabs {
    scrollbar-width: thin;
  }
  .app-tabs .sl-tab {
    padding: var(--spacing-3) var(--spacing-4);
  }
}
.app-tabs .sl-tab:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: -2px;
}
</style>
