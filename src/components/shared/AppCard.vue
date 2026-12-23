<template>
  <div :class="cardClasses">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  padding?: 'small' | 'medium' | 'large'
  hoverable?: boolean
  clickable?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  padding: 'medium',
  hoverable: false,
  clickable: false
})

const cardClasses = computed(() => {
  const base = 'app-card border rounded-lg transition-colors'
  const hover = props.hoverable ? 'hover:border-slate-300' : ''
  const click = props.clickable ? 'cursor-pointer' : ''
  
  const paddings = {
    small: 'p-4',
    medium: 'p-4 md:p-5',
    large: 'p-8'
  }
  
  return `${base} ${paddings[props.padding]} ${hover} ${click}`
})
</script>

<style scoped>
.app-card {
  min-width: 0;
  border-color: var(--border);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}
</style>
