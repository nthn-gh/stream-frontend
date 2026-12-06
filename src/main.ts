import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/authStore'
import { mountStartupLoader, type StartupLoader } from './startup/startupLoader'
import { onStartupProgress, reportStartupProgress } from './startup/startupProgress'
import './main.css'

const app = createApp(App)

app.use(createPinia())

/**
 * Loads the code of the screen the app is about to show, so it appears the moment the loader finishes
 * instead of after a blank gap. Part of the real startup work.
 */
async function preloadInitialRoute(signedIn: boolean) {
  const path = window.location.hash.replace(/^#/, '').split('?')[0] || '/'
  const resolved = router.resolve(path === '/' ? (signedIn ? '/dashboard' : '/login') : path)
  const needsSignIn = resolved.meta.requiresAuth !== false
  const target = needsSignIn && !signedIn ? router.resolve('/login') : resolved
  await Promise.all(
    target.matched.map(async (record) => {
      const component = record.components?.default
      if (typeof component === 'function') await (component as () => Promise<unknown>)()
    }),
  )
}

async function start() {
  let loader: StartupLoader | null = null
  try {
    loader = mountStartupLoader()
    const stopProgress = onStartupProgress(loader.setProgress)

    // The startup work: restore the saved sign-in. authStore reports each step as it lands.
    reportStartupProgress(10)
    const auth = useAuthStore()
    const restored = await auth.checkAuth()

    // A failed route chunk must not block startup: the router will retry it when navigating.
    await preloadInitialRoute(restored).catch(() => {})
    reportStartupProgress(96)
    stopProgress()

    if (!restored && auth.error) {
      // The restore itself failed (not "nobody is signed in"): show the error state, then carry on to sign-in.
      await loader.fail()
    } else {
      await loader.complete()
    }
  } catch (err) {
    console.error('Startup failed', err)
  }

  // Navigate into the app only now that the loader has played its completion (or error) animation.
  app.use(router)
  await router.isReady()
  app.mount('#app')
  await loader?.dispose().catch(() => {})
}

void start()
