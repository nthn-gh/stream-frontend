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

## Portal startup

The document owns a single `<stream-startup>` outside the Vue mount point. Vite inlines
`stream-loader.svg` and its reduced-motion alternative `stream-still.svg` from
`src/components/loader/assets`. The introduction runs once. Only the ECG repeats.
The earlier progress-driven component remains available in the separate development preview.

`src/main.ts` starts the loader and imports `src/bootstrap.ts`. The first router guard restores
the session once across redirects. Only public sign-in artwork and the sign-in screen use
translucent frost. Protected views load under an opaque cover with the application inert.

Register critical mount work with `onInitialLoad(async () => { ... })` from
`src/startup/initialData.ts` or pass an existing promise to `trackInitialData`.
Return the request promise and keep ordinary errors in the view's error state.
The first render and its registered requests determine readiness. Later navigation,
background updates and button actions use local feedback.

For sign-in, startup and the SVG introduction run in parallel. The form mounts after the
last ECG point finishes drawing and routing is ready. Vite scales the original 9.55-second
intro to 4.65 seconds, leaving 350 ms for the overlay to fade and release input and scrolling.
Sign-in is usable about five seconds after the animation starts on a ready connection.
If startup takes longer, only the heartbeat repeats at its original 1.56-second pace.
Authenticated routes and session errors skip the animation
wait. Reduced motion shows the static mark and skips the fade. A failed startup or a
30-second stall shows a retry screen.
Run `npm run test:e2e -- e2e/startup-loader.spec.ts` for the mocked startup scenarios.
