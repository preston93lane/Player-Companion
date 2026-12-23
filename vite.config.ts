import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'
// One self-contained page, so it opens anywhere without a server.
export default defineConfig({ base: './', resolve: { alias: Object.fromEntries(['html2canvas', 'canvg', 'dompurify'].map(m => [m, new URL('./src/ui/print/none.ts', import.meta.url).pathname])) }, plugins: [react(), viteSingleFile()], test: { testTimeout: 30000 }, build: { assetsInlineLimit: 1e8 } })
