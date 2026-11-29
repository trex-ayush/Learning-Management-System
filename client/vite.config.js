import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// https://vite.dev/config/
export default defineConfig({
  // Node polyfills for GramJS (Telegram client used by the lecture player)
  plugins: [react(), nodePolyfills()],
  // `@/` = src, used by the Video.js skin source in src/components/videojs
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})
