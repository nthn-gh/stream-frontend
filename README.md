# stream-frontend

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```

## Startup loader (STREAM logo)

While the portal starts, the STREAM logo itself is the loading indicator: neural nodes light up in network
order, signals travel along the real connections, energy crosses to the heartbeat, the ECG draws left to right,
the brain lights, and a final heartbeat plays at 100%. It is plain SVG, CSS and TypeScript (no animation
library, no Rive, no Lottie, no video). The artwork is the approved logo, geometry unchanged.

```text
src/components/loader/
├── assets/logo.svg            approved source artwork (original, never edited)
├── assets/logo-animated.svg   same geometry and ids, sized by CSS; this is what the loader mounts
├── logo-loader.ts             the loader: mountLogoLoader() / createLogoLoader()
├── logo-loader.css            layout and responsive sizing (transparent background)
├── LogoLoader.vue             Vue wrapper (props: progress, status, speed; event: complete)
├── MOTION_SPEC.md             approved timing, sequence, easing, ranges and colours (for the Android port)
└── dev/preview.ts             test bench, dev only
src/startup/
├── startupProgress.ts         milestone reporting from startup work
└── startupLoader.ts           the full-screen loader shown by main.ts
loader-preview.html            dev preview page (not part of the production build)
```

### Preview

```sh
npm run dev
```

Open <http://localhost:5173/loader-preview.html>. It has 0/10/25/50/70/90/99/100% buttons, a progress slider,
Play Demo, Reset, Loading, Error, Complete, a reduced-motion switch and a dark / light / transparent background
switch. `loader-preview.html` is not listed in `vite.config.ts`, so `npm run build` leaves it out of `dist/`.
To remove it entirely, delete `loader-preview.html` and `src/components/loader/dev/`.

### Using the loader

```ts
import { mountLogoLoader } from '@/components/loader/logo-loader'

const loader = mountLogoLoader(document.getElementById('host')!) // transparent; the host sets the background

loader.setProgress(25)      // real progress, 0-100; the animation glides there and never moves backwards
loader.setProgress(71)      // jumps are fine
loader.setStatus('error')   // restrained error state (slows, one connection flickers, amber ring)
loader.setStatus('loading') // recover from error (loader.recover() does the same)
loader.setProgress(100)     // plays the completion animation exactly once
await loader.whenComplete() // resolves when it has finished (or listen for 'startuploader:complete')
loader.resetLoader()        // start a new loading cycle at 0
loader.destroy()            // stop the loop and remove the DOM
```

`setStatus('complete')` is the same as `setProgress(100)`. Nothing completes before the real value reaches 100,
and idle motion (faint node pulses, an occasional heartbeat) never changes the visible progress.

In a Vue template:

```vue
<LogoLoader :progress="progress" :status="status" @complete="goToApp" />
```

### How the portal drives it

`src/main.ts` shows the loader, restores the saved sign-in, and reports milestones as each step really finishes:

| Progress | Real step |
| --- | --- |
| 10 | Startup begins |
| 35 | Saved session read (`authStore.checkAuth`) |
| 65 | User record loaded |
| 90 | Therapist profile loaded |
| 96 | Code for the first screen loaded |
| 100 | Startup finished: completion animation, then the router starts and the app mounts |

If restoring the session itself fails (as opposed to nobody being signed in), the loader shows its error state
for 1.6 s and the app continues to the sign-in page. If the loader cannot start, the app still mounts. Add new
startup work by calling `reportStartupProgress(n)` from `src/startup/startupProgress.ts` when it completes.

### Android

The same loader is implemented natively in the STREAM Android app (Jetpack Compose, no Rive), from the same
`logo.svg` geometry and the constants in `MOTION_SPEC.md`. See `STREAM/docs/startup-loader.md`. If you change
the motion here (timing, easing, ranges, colours), update `MOTION_SPEC.md` and port the change to
`LogoLoaderEngine.kt` there.
