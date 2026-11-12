import { readonly, ref } from 'vue'

// Minimal app-wide toasts, rendered once by <AppToast /> in App.vue.
// Use for the result of an action the user just took. Not for anything they must keep:
// a toast disappears (success and info after 5s, errors after 10s unless `sticky`).

export type ToastType = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  type: ToastType
  message: string
  /** Milliseconds before it dismisses itself; 0 = stays until dismissed. */
  duration: number
}

interface ToastOptions {
  /** Keep the toast until the user dismisses it. */
  sticky?: boolean
}

const DURATIONS: Record<ToastType, number> = { success: 5000, info: 5000, error: 10000 }
const MAX_VISIBLE = 4

const toasts = ref<Toast[]>([])
const timers = new Map<number, number>()
let nextId = 1

function clearTimer(id: number) {
  const timer = timers.get(id)
  if (timer !== undefined) {
    window.clearTimeout(timer)
    timers.delete(id)
  }
}

function dismiss(id: number) {
  clearTimer(id)
  toasts.value = toasts.value.filter((toast) => toast.id !== id)
}

function startTimer(toast: Toast) {
  clearTimer(toast.id)
  if (toast.duration > 0) {
    timers.set(
      toast.id,
      window.setTimeout(() => dismiss(toast.id), toast.duration),
    )
  }
}

/** Stops the countdown while the pointer or keyboard focus is on the toast. */
function pause(id: number) {
  clearTimer(id)
}

function resume(id: number) {
  const toast = toasts.value.find((item) => item.id === id)
  if (toast) startTimer(toast)
}

function show(type: ToastType, message: string, options: ToastOptions = {}) {
  const toast: Toast = { id: nextId++, type, message, duration: options.sticky ? 0 : DURATIONS[type] }
  toasts.value = [...toasts.value, toast]
  while (toasts.value.length > MAX_VISIBLE) dismiss(toasts.value[0]!.id)
  startTimer(toast)
  return toast.id
}

export function useToast() {
  return {
    toasts: readonly(toasts),
    success: (message: string, options?: ToastOptions) => show('success', message, options),
    error: (message: string, options?: ToastOptions) => show('error', message, options),
    info: (message: string, options?: ToastOptions) => show('info', message, options),
    dismiss,
    pause,
    resume,
  }
}
