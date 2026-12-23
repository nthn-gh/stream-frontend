<template>
  <div class="page-header">
    <div class="page-header__main">
      <RouterLink
        v-if="backTo"
        :to="backTo"
        class="sl-btn sl-btn-icon page-header__back"
        aria-label="Back"
      >
        <AppIcon :icon="ArrowLeft" size="lg" />
      </RouterLink>

      <div class="page-header__text">
        <h1 class="t-h1">
          <slot name="title">{{ title }}</slot>
        </h1>
        <p v-if="$slots.subtitle || subtitle" class="page-header__subtitle t-body">
          <slot name="subtitle">{{ subtitle }}</slot>
        </p>
      </div>
    </div>

    <div v-if="$slots.actions" class="page-header__actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'

defineProps<{
  /** Page title; used unless the #title slot is provided. */
  title: string
  subtitle?: string
  /** When set, renders a back control that navigates here. */
  backTo?: RouteLocationRaw
}>()
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--spacing-4);
  margin-bottom: max(0px, calc(var(--spacing-6) - var(--page-gap, 0px)));
}
.page-header__main {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-3);
  min-width: 0;
}
.page-header__back {
  flex: none;
  width: 44px;
  height: 44px;
  background: var(--bg-card);
  color: var(--text-secondary);
}
.page-header__text {
  min-width: 0;
}
.page-header__subtitle {
  margin-top: 4px;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
.page-header__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--spacing-2);
  max-width: 100%;
}
.page-header h1 {
  font-size: clamp(24px, 2vw, 30px);
  line-height: 1.35;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}
@media (max-width: 600px) {
  .page-header__actions { width: 100%; }
  .page-header__actions :deep(.app-button) {
    flex: 1 1 auto;
    padding-inline: var(--spacing-3);
  }
}
</style>
