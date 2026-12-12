<template>
  <Teleport to="body">
    <Transition name="modal-overlay">
      <div
        v-if="modelValue"
        v-bind="$attrs"
        class="app-modal__overlay fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
        @mousedown.self="handleClose"
      >
        <div
          ref="panelEl"
          class="app-modal__panel rounded-2xl shadow-2xl w-full max-h-[90vh] flex flex-col"
          :class="size === 'sm' ? 'max-w-lg' : 'max-w-2xl'"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title ? titleId : undefined"
          :aria-describedby="describedby"
          tabindex="-1"
          @keydown="handleKeydown"
        >
          <div v-if="title" class="app-modal__header px-6 py-4 flex items-center justify-between">
            <h2 :id="titleId" class="app-modal__title text-xl font-bold">{{ title }}</h2>
            <button
              v-if="closable"
              type="button"
              aria-label="Close"
              class="app-modal__close w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-lg transition-colors"
              @click="handleClose"
            >
              <AppIcon :icon="X" size="lg" />
            </button>
          </div>

          <div class="app-modal__body px-6 py-6 overflow-y-auto flex-1">
            <slot />
          </div>

          <div v-if="$slots.footer" class="app-modal__footer px-6 py-4 flex flex-wrap justify-end gap-3">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'

/*
 * Dialog behaviour (WAI-ARIA dialog pattern):
 *   - on open, focus moves into the dialog: to the element marked `data-autofocus`, else the first
 *     field or button in the body, else the dialog itself;
 *   - Tab and Shift+Tab stay inside the dialog;
 *   - Esc and a click on the backdrop close it, unless `closable` is false (for example while saving);
 *   - on close, focus returns to the element that opened it.
 * Colours come from the themed tokens, so the dialog follows light and dark mode.
 */
defineOptions({ inheritAttrs: false })

interface Props {
  modelValue: boolean
  title?: string
  closable?: boolean
  size?: 'sm' | 'md'
  /** id of the element that describes the dialog, for aria-describedby. */
  describedby?: string
}

const props = withDefaults(defineProps<Props>(), {
  title: undefined,
  closable: true,
  size: 'md',
  describedby: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

// Unique per component instance (Vue 3.5+), so multiple AppModal
// instances mounted at once never collide on this id.
const titleId = useId()
const panelEl = ref<HTMLElement | null>(null)
let returnFocusTo: HTMLElement | null = null

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusableElements(): HTMLElement[] {
  if (!panelEl.value) return []
  return Array.from(panelEl.value.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0,
  )
}

function focusInitial() {
  const panel = panelEl.value
  if (!panel) return
  const preferred =
    panel.querySelector<HTMLElement>('[data-autofocus]') ??
    // skip the header's Close button so the first thing focused is the content
    focusableElements().find((el) => !el.classList.contains('app-modal__close'))
  ;(preferred ?? panel).focus()
}

function restoreFocus() {
  const target = returnFocusTo
  returnFocusTo = null
  if (target && document.contains(target)) target.focus()
}

const handleClose = () => {
  if (props.closable) {
    emit('update:modelValue', false)
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    handleClose()
    return
  }
  if (event.key !== 'Tab') return

  const items = focusableElements()
  if (items.length === 0) {
    event.preventDefault()
    panelEl.value?.focus()
    return
  }
  const first = items[0]!
  const last = items[items.length - 1]!
  const active = document.activeElement
  if (event.shiftKey && (active === first || active === panelEl.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      focusInitial()
    } else {
      restoreFocus()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (props.modelValue) restoreFocus()
})

defineExpose({ focusInitial })
</script>

<style scoped>
.app-modal__panel {
  background: var(--bg-card);
  color: var(--text-primary);
}
.app-modal__panel:focus {
  outline: none;
}
.app-modal__header {
  border-bottom: 1px solid var(--border);
}
.app-modal__footer {
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}
.app-modal__body { min-height: 0; }
.app-modal__title {
  color: var(--text-primary);
}
.app-modal__close {
  color: var(--text-secondary);
}
.app-modal__close:hover {
  background: var(--bg-hover);
}

.modal-overlay-enter-active,
.modal-overlay-leave-active {
  transition: opacity 0.2s ease;
}
.modal-overlay-enter-active .app-modal__panel {
  transition: transform 0.2s ease-out;
}
.modal-overlay-enter-from,
.modal-overlay-leave-to {
  opacity: 0;
}
.modal-overlay-enter-from .app-modal__panel {
  transform: scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .modal-overlay-enter-active,
  .modal-overlay-leave-active,
  .modal-overlay-enter-active .app-modal__panel {
    transition: none;
  }
}
@media (max-width: 767px) {
  .app-modal__overlay { padding: var(--spacing-4); }
  .app-modal__panel {
    width: 100%;
    max-width: none;
    height: calc(100dvh - var(--spacing-8));
    max-height: none;
  }
  .app-modal__header,.app-modal__footer { padding: var(--spacing-4); }
  .app-modal__body { padding: var(--spacing-4); }
}
</style>
