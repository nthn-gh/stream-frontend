const STARTUP_LIMIT_MS = 30_000

/** One instance per document, outside the subtree Vue replaces on mount. */
export class StreamStartup extends HTMLElement {
  private started = false

  async run(root: HTMLElement, initialize: (signal: AbortSignal) => Promise<void>) {
    if (this.started) return
    this.started = true
    // Only public artwork is present before the application mounts.
    if (/^(?:#\/(?:login|register)?(?:[?#].*)?)?$/.test(location.hash)) {
      root.setAttribute('data-login-art', '')
      this.classList.add('is-public')
    }

    // Once static, keep this instance static even if the OS preference changes again.
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const still = this.querySelector('source')!
    const useStill = () => {
      if (motion.matches) still.media = 'all'
    }
    useStill()
    motion.addEventListener('change', useStill)
    const controller = new AbortController()
    let timer: number | undefined
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('Startup timed out')), STARTUP_LIMIT_MS)
      })
      await Promise.race([initialize(controller.signal), deadline])
    } catch {
      // A failed chunk or stalled request must never leave a covered or partial record.
      controller.abort()
      this.classList.remove('is-public')
      const fallback = document.querySelector<HTMLTemplateElement>('#startup-error')!
      root.replaceChildren(fallback.content.cloneNode(true))
      root.querySelector('button')?.addEventListener('click', () => location.reload())
    } finally {
      clearTimeout(timer)
      motion.removeEventListener('change', useStill)
      this.dismiss(root)
    }
  }

  private dismiss(root: HTMLElement) {
    const remove = () => {
      clearTimeout(fallback)
      this.remove()
      this.replaceChildren()
      document.documentElement.classList.remove('stream-starting')
      root.removeAttribute('inert')
      root.removeAttribute('aria-busy')
    }
    // transitionend can be skipped if first paint hasn't happened or the tab is hidden.
    const fallback = window.setTimeout(remove, 400)
    this.addEventListener('transitionend', remove, { once: true })
    this.classList.add('is-exiting')
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) remove()
  }
}
