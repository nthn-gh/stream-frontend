import { onMounted } from 'vue'

// Only promises explicitly registered by the first route participate. Ordinary
// navigation and later refreshes keep their local loading and error states.
let initialTasks: Promise<unknown>[] | null = []

export function trackInitialData<T>(task: Promise<T>): Promise<T> {
  initialTasks?.push(task)
  return task
}

export function onInitialLoad(load: () => Promise<unknown>) {
  onMounted(() => trackInitialData(load()))
}

export async function waitForInitialData() {
  // A request may start another one after it resolves (e.g. dashboard alerts).
  while (initialTasks?.length) {
    await Promise.allSettled(initialTasks.splice(0))
  }
  initialTasks = null
}
