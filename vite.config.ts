import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** Runs the real database code in memory for `npm run dev`, so nothing you try touches the live campaign. */
const practiceTable = (): Plugin => ({
  name: 'practice-table', async configureServer(server) {
    const { localDb } = await import('./dev/localdb.ts'), t = await localDb()
    server.config.logger.info(`\n  Practice table. DM code: ${t.dm}\n`)
    server.middlewares.use('/rest/v1/rpc/', (req, res) => {
      let body = ''; req.on('data', d => { body += d }); req.on('end', async () => {
        res.setHeader('Content-Type', 'application/json')
        try { res.end(JSON.stringify(await t.call(req.url!.slice(1) as 'dnd_state', JSON.parse(body)))) } catch (e) { const x = e as { code?: string; message: string; hint?: string }; res.statusCode = 400; res.end(JSON.stringify({ code: x.code, message: x.message, hint: x.hint })) }
      })
    })
  } })
// `build` makes the hosted app. `build:preview` makes the character builder alone as one self-contained page.
export default defineConfig(({ mode, command }) => ({
  base: './', resolve: { alias: Object.fromEntries(['html2canvas', 'canvg', 'dompurify'].map(m => [m, new URL('./src/ui/print/none.ts', import.meta.url).pathname])) },
  plugins: [react(), ...(mode === 'preview' ? [viteSingleFile()] : []), ...(command === 'serve' && mode === 'development' ? [practiceTable()] : [])],
  define: command === 'serve' && mode === 'development' ? { 'import.meta.env.VITE_LOCAL': '"1"' } : {},
  test: { testTimeout: 30000 }, build: mode === 'preview' ? { assetsInlineLimit: 1e8, outDir: 'dist-preview' } : { chunkSizeWarningLimit: 1500 }
}))
