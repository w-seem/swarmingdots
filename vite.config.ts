import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // dots.wseem.com/donut is served from this branch's build while the rest of the site is served
  // from main's (a routing rule on the Vercel project). Its files need a folder of their own, so
  // that rule can tell them from main's /assets.
  build: { assetsDir: 'donut-assets' },
})
