/**
 * Real startup progress (0-100) for the startup loader. Startup work reports the milestone it has
 * actually reached; the loader listens. Progress only moves forward, and 100 is never reported from
 * here: main.ts hands that to the loader once the whole startup finishes.
 */
type ProgressListener = (progress: number) => void

const MAX_REPORTED = 99

let current = 0
const listeners = new Set<ProgressListener>()

export function reportStartupProgress(progress: number) {
  const next = Math.min(MAX_REPORTED, Math.max(0, Math.round(progress)))
  if (next <= current) return
  current = next
  listeners.forEach((listener) => listener(current))
}

export function onStartupProgress(listener: ProgressListener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
