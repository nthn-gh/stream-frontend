import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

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
        return html.replace('<!-- stream-intro -->', () => readFileSync(artwork, 'utf8'))
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
