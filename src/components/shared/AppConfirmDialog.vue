<template>
  <AppModal
    :model-value="modelValue"
    :title="title"
    size="sm"
    :closable="!busy"
    :describedby="bodyId"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div :id="bodyId" class="confirm-body t-body">
      <slot />
    </div>

    <div v-if="reasonLabel" class="confirm-reason">
      <label :for="reasonId" class="confirm-reason__label">{{ reasonLabel }}</label>
      <textarea
        :id="reasonId"
        class="sl-textarea confirm-reason__input"
        rows="3"
        maxlength="500"
        :value="reason"
        :disabled="busy"
        :aria-describedby="reasonHint ? hintId : undefined"
        @input="$emit('update:reason', ($event.target as HTMLTextAreaElement).value)"
      />
      <p v-if="reasonHint" :id="hintId" class="confirm-reason__hint">{{ reasonHint }}</p>
    </div>

    <p v-if="error" class="confirm-error" role="alert">{{ error }}</p>

    <template #footer>
      <AppButton variant="secondary" :disabled="busy" @click="$emit('update:modelValue', false)">
        {{ cancelLabel }}
      </AppButton>
      <AppButton
        :variant="destructive ? 'destructive' : 'primary'"
        :class="{ 'confirm-destructive': destructive }"
        :loading="busy"
        @click="$emit('confirm')"
      >
        {{ confirmLabel }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppModal from '@/components/shared/AppModal.vue'

/**
 * Confirmation for an action that changes someone's access or data. Replaces window.confirm().
 * The default slot states exactly what will happen; pass `reasonLabel` to collect an optional reason.
 * The dialog does not close itself on confirm: the caller closes it once the action has succeeded,
 * and sets `error` if it failed so the admin can retry without losing the reason they typed.
 */
withDefaults(
  defineProps<{
    modelValue: boolean
    title: string
    confirmLabel: string
    cancelLabel?: string
    destructive?: boolean
    busy?: boolean
    error?: string
    reasonLabel?: string
    reasonHint?: string
    reason?: string
  }>(),
  {
    cancelLabel: 'Cancel',
    destructive: false,
    busy: false,
    error: '',
    reasonLabel: undefined,
    reasonHint: undefined,
    reason: '',
  },
)

defineEmits<{
  'update:modelValue': [value: boolean]
  'update:reason': [value: string]
  confirm: []
}>()

const bodyId = useId()
const reasonId = useId()
const hintId = useId()
</script>

<style scoped>
.confirm-body {
  color: var(--text-secondary);
}
.confirm-body :deep(strong) {
  color: var(--text-primary);
  font-weight: var(--weight-semibold);
}
.confirm-body :deep(p + p) {
  margin-top: var(--spacing-2);
}

.confirm-reason {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  margin-top: var(--spacing-4);
}
.confirm-reason__label {
  font-size: var(--font-size-sm);
  font-weight: var(--weight-medium);
  color: var(--text-primary);
}
.confirm-reason__input {
  min-height: 88px;
  background: var(--bg-input);
  color: var(--text-primary);
  border-color: var(--border);
}
.confirm-reason__input:focus {
  background: var(--bg-card);
}
.confirm-reason__hint {
  font-size: var(--font-size-xs);
  color: var(--text-muted);
}

.confirm-error {
  margin-top: var(--spacing-4);
  padding: var(--spacing-3) var(--spacing-4);
  border-radius: var(--radius-md);
  background: var(--status-danger-bg);
  color: var(--status-danger-text);
  font-size: var(--font-size-sm);
}

/* AppButton's destructive fill is --color-error (#EF4444): white on it is 3.76:1. A confirm button
   is the one place the label must be unmistakable, so it uses --color-destructive (5.3:1). */
.confirm-destructive.app-button {
  background: var(--color-destructive);
}
.confirm-destructive.app-button:hover:not(:disabled) {
  background: var(--status-danger-text);
}
.dark .confirm-destructive.app-button:hover:not(:disabled) {
  background: var(--color-error-hover);
}
</style>
