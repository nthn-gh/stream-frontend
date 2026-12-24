import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// Fit the supplied SVG's entire introduction into 4.65 s before the 350 ms fade.
// Retime at build time so even the first frame uses the new clock. Scale the
// heartbeat's start delay, but preserve the duration of each repeating pulse.
function retimeIntro(svg: string) {
  const scale = 4650 / 9550
  return svg.replace(/(stThrob\s+|stTravel\s+)?(\d+)ms\b/g, (token, pulse, ms) =>
    pulse ? token : Math.round(Number(ms) * scale) + 'ms',
  )
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/stream-frontend/' : '/',
  plugins: [
    vue(),
    vueDevTools(),
    {
      name: 'stream-startup-svg',
      // Keep the original artwork in the first paint. An <img> hides its animation
      // timeline from the page, so inline the trusted local SVG at build time.
      transformIndexHtml(html) {
        const artwork = new URL('./src/components/loader/assets/stream-loader.svg', import.meta.url)
        return html.replace('<!-- stream-intro -->', () =>
          retimeIntro(readFileSync(artwork, 'utf8')),
        )
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
