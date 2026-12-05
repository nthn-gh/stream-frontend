<script lang="ts">
export const strokeTypeLabels = {
  ischemic: 'Ischemic stroke',
  hemorrhagic_intracerebral: 'Hemorrhagic stroke – intracerebral',
  hemorrhagic_subarachnoid: 'Hemorrhagic stroke – subarachnoid',
  tia: 'Transient ischemic attack (TIA)',
  unknown: 'Unknown / not yet determined',
  other: 'Other (specify)',
} as const

export type StrokeTypeCode = keyof typeof strokeTypeLabels
export type StrokeTypeSelection = StrokeTypeCode | ''

export function isStrokeTypeCode(value: string | null): value is StrokeTypeCode {
  return value !== null && Object.hasOwn(strokeTypeLabels, value)
}

export function getStrokeTypeErrors(code: StrokeTypeSelection, other: string) {
  return {
    code: code ? '' : 'Select a stroke type.',
    other: code === 'other' && !other.trim() ? 'Enter the other stroke type.' : '',
  }
}
</script>

<script setup lang="ts">
import { nextTick, useId, useTemplateRef } from 'vue'

const props = defineProps<{ codeError: string; otherError: string; disabled?: boolean }>()
const code = defineModel<StrokeTypeSelection>('code', { required: true })
const other = defineModel<string>('other', { required: true })

const codeId = useId()
const otherId = useId()
const codeInput = useTemplateRef<HTMLSelectElement>('codeInput')
const otherInput = useTemplateRef<HTMLInputElement>('otherInput')

async function focusInvalid() {
  await nextTick()
  if (props.codeError) codeInput.value?.focus()
  else if (props.otherError) otherInput.value?.focus()
}

defineExpose({ focusInvalid })
</script>

<template>
  <div class="stroke-type-fields">
    <div class="stroke-type-field">
      <label :for="codeId">Stroke type <span aria-hidden="true">*</span></label>
      <select
        :id="codeId"
        ref="codeInput"
        v-model="code"
        class="sl-select"
        data-autofocus
        aria-required="true"
        :aria-invalid="Boolean(codeError)"
        :aria-describedby="codeError ? `${codeId}-error` : undefined"
        :disabled="disabled"
      >
        <option value="" disabled>Select a stroke type</option>
        <option v-for="(label, value) in strokeTypeLabels" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
      <p v-if="codeError" :id="`${codeId}-error`" class="stroke-type-error" role="alert">
        {{ codeError }}
      </p>
    </div>

    <div v-if="code === 'other'" class="stroke-type-field">
      <label :for="otherId">Specify stroke type <span aria-hidden="true">*</span></label>
      <input
        :id="otherId"
        ref="otherInput"
        v-model="other"
        type="text"
        class="sl-input"
        aria-required="true"
        :aria-invalid="Boolean(otherError)"
        :aria-describedby="otherError ? `${otherId}-error` : undefined"
        :disabled="disabled"
      />
      <p v-if="otherError" :id="`${otherId}-error`" class="stroke-type-error" role="alert">
        {{ otherError }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.stroke-type-fields,
.stroke-type-field {
  display: grid;
  gap: var(--spacing-4);
  min-width: 0;
}

.stroke-type-field {
  gap: var(--spacing-2);
}

.stroke-type-field label {
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  font-weight: var(--weight-medium);
}

.stroke-type-field label span {
  color: var(--error);
}

.stroke-type-field .sl-input,
.stroke-type-field .sl-select {
  color: var(--text-primary);
  background-color: var(--bg-input);
  min-width: 0;
}

.stroke-type-field [aria-invalid='true'] {
  border-color: var(--error);
}

.stroke-type-error {
  color: var(--status-danger-text);
  font-size: var(--font-size-xs);
}
</style>
