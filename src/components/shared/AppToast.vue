<template>
  <Teleport to="body">
    <!-- Always in the DOM so screen readers register the live regions before anything is announced.
         Successes and info are polite; errors interrupt (role="alert"). -->
    <div class="app-toast-region">
      <div class="app-toast-list" role="status" aria-live="polite">
        <div
          v-for="toast in politeToasts"
          :key="toast.id"
          class="app-toast"
          :class="`app-toast--${toast.type}`"
          @mouseenter="pause(toast.id)"
          @mouseleave="resume(toast.id)"
          @focusin="pause(toast.id)"
          @focusout="resume(toast.id)"
        >
          <AppIcon :icon="toast.type === 'success' ? CircleCheck : Info" class="app-toast__icon" />
          <p class="app-toast__message">{{ toast.message }}</p>
          <button type="button" class="app-toast__close" aria-label="Dismiss notification" @click="dismiss(toast.id)">
            <AppIcon :icon="X" size="sm" />
          </button>
        </div>
      </div>

      <div class="app-toast-list" role="alert">
        <div
          v-for="toast in errorToasts"
          :key="toast.id"
          class="app-toast app-toast--error"
          @mouseenter="pause(toast.id)"
          @mouseleave="resume(toast.id)"
          @focusin="pause(toast.id)"
          @focusout="resume(toast.id)"
        >
          <AppIcon :icon="CircleAlert" class="app-toast__icon" />
          <p class="app-toast__message">{{ toast.message }}</p>
          <button type="button" class="app-toast__close" aria-label="Dismiss notification" @click="dismiss(toast.id)">
            <AppIcon :icon="X" size="sm" />
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
import { useToast } from '@/composables/useToast'

const { toasts, dismiss, pause, resume } = useToast()

const politeToasts = computed(() => toasts.value.filter((toast) => toast.type !== 'error'))
const errorToasts = computed(() => toasts.value.filter((toast) => toast.type === 'error'))
</script>

<style scoped>
.app-toast-region {
  position: fixed;
  top: var(--spacing-4);
  right: var(--spacing-4);
  left: var(--spacing-4);
  z-index: 9999;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--spacing-2);
  pointer-events: none;
}

.app-toast-list {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--spacing-2);
  width: 100%;
}

.app-toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-3);
  width: 100%;
  max-width: 400px;
  padding: var(--spacing-3) var(--spacing-3) var(--spacing-3) var(--spacing-4);
  border: 1px solid var(--border);
  border-left-width: 4px;
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  color: var(--text-primary);
  box-shadow: var(--shadow-elevated);
  animation: app-toast-in 0.18s ease-out;
}
.app-toast--success {
  border-left-color: var(--success);
}
.app-toast--success .app-toast__icon {
  color: var(--status-active-text);
}
.app-toast--info {
  border-left-color: var(--info);
}
.app-toast--info .app-toast__icon {
  color: var(--status-info-text);
}
.app-toast--error {
  border-left-color: var(--error);
}
.app-toast--error .app-toast__icon {
  color: var(--status-danger-text);
}
/* The status-*-text tokens are light on dark surfaces in dark mode, so they stay readable on --bg-card. */

.app-toast__icon {
  margin-top: 2px;
}

.app-toast__message {
  flex: 1;
  min-width: 0;
  font-size: var(--font-size-sm);
  line-height: 24px;
  overflow-wrap: anywhere;
}

.app-toast__close {
  flex: none;
  width: 32px;
  height: 32px;
  margin: -4px -4px -4px 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-md);
  color: var(--text-secondary);
  background: transparent;
  cursor: pointer;
}
.app-toast__close:hover {
  background: var(--bg-hover);
}

@keyframes app-toast-in {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-toast {
    animation: none;
  }
}
</style>
