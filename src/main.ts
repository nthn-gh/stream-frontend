import { StreamStartup } from './startup/startupLoader'

customElements.define('stream-startup', StreamStartup)
const loader = document.querySelector<StreamStartup>('stream-startup')!
const root = document.getElementById('app')!

// Optional fonts must not block first paint or fail Vite's critical CSS preload.
const fonts = document.createElement('link')
fonts.rel = 'stylesheet'
fonts.href =
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap'
document.head.appendChild(fonts)

void loader.run(root, async (signal) => {
  const { startPortal } = await import('./bootstrap')
  if (!signal.aborted) await startPortal(root, loader, signal)
})
