import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'
// One self-contained page, so it opens anywhere without a server.
export default defineConfig({ base: './', plugins: [react(), viteSingleFile()], test: { testTimeout: 30000 }, build: { assetsInlineLimit: 1e8 } })
