import { mountLogoLoader } from '@/components/loader/logo-loader'

/** How long the error state stays up before the app carries on to sign-in. */
const ERROR_HOLD_MS = 1600
/** A stuck completion animation must never keep the app from opening. */
const COMPLETE_MAX_WAIT_MS = 8000
const FADE_OUT_MS = 200
/**
 * Real startup is often quick, so the visible animation catches up faster than the standalone
 * default (1). The sequence and its proportions are unchanged.
 */
const STARTUP_SPEED = 1.8

const THEME_STORAGE_KEY = 'stream-theme'

export interface StartupLoader {
  /** Real progress (0-99); 100 only comes from {@link complete}. */
  setProgress(progress: number): void
  /** Shows the error state and holds it briefly. */
  fail(): Promise<void>
  /** Sets progress to 100 and resolves once the completion animation has played, once. */
  complete(): Promise<void>
  /** Fades out and removes the loader. */
  dispose(): Promise<void>
}

function prefersDark() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark') return true
    if (saved === 'light') return false
  } catch {
    // storage blocked: fall through to the system preference
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/**
 * Shows the STREAM logo loader full-screen while the app starts and returns a handle that drives it.
 * The loader sits on the app background (`--bg-app`) so it matches the theme the app is about to show.
 */
export function mountStartupLoader(): StartupLoader {
  const overlay = document.createElement('div')
  overlay.className = 'startup-loader-overlay'
  overlay.setAttribute('role', 'status')
  overlay.setAttribute('aria-live', 'polite')
  overlay.setAttribute('aria-label', 'Loading')
  if (prefersDark()) overlay.classList.add('dark')
  document.body.appendChild(overlay)

  const loader = mountLogoLoader(overlay, { speed: STARTUP_SPEED })
  loader.element.querySelector('svg')?.setAttribute('aria-hidden', 'true')

  return {
    setProgress(progress) {
      loader.setProgress(progress)
    },
    async fail() {
      loader.setStatus('error')
      await new Promise((resolve) => window.setTimeout(resolve, ERROR_HOLD_MS))
    },
    async complete() {
      loader.setProgress(100)
      await Promise.race([
        loader.whenComplete(),
        new Promise((resolve) => window.setTimeout(resolve, COMPLETE_MAX_WAIT_MS)),
      ])
    },
    async dispose() {
      overlay.style.opacity = '0'
      overlay.style.pointerEvents = 'none'
      await new Promise((resolve) => window.setTimeout(resolve, FADE_OUT_MS))
      loader.destroy()
      overlay.remove()
    },
  }
}
