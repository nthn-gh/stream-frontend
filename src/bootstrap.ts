import { createApp, nextTick } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/authStore'
import type { StreamStartup } from './startup/startupLoader'
import { waitForInitialData } from './startup/initialData'
import './main.css'

export async function startPortal(root: HTMLElement, loader: StreamStartup, signal: AbortSignal) {
  const app = createApp(App)
  app.use(createPinia())
  app.use(router)
  await router.isReady()
  if (signal.aborted) return
  if (!router.currentRoute.value.matched.length) throw new Error('Unknown route')

  if (router.currentRoute.value.name === 'login' && !useAuthStore().error) {
    // Keep only public artwork behind the frost until the intro finishes.
    root.setAttribute('data-login-art', '')
    loader.classList.add('is-public')
    await loader.finishLoginIntro()
    if (signal.aborted) return
  }

  root.removeAttribute('data-login-art')
  loader.classList.toggle('is-public', router.currentRoute.value.name === 'login')
  app.mount(root)
  signal.addEventListener('abort', () => app.unmount(), { once: true })
  await waitForInitialData()
  await nextTick()
}
