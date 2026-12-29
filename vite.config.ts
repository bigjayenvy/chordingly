import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Writes sw.js with the list of every file the app needs offline. */
function offline(): Plugin {
  return {
    name: 'chordingly-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const hash = createHash('sha256')
        const files = ['/']
        for (const [name, file] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
          hash.update(name).update(file.type === 'chunk' ? file.code : file.source)
          if (name !== 'index.html') files.push(`/${name}`)
        }
        for (const name of readdirSync('public').sort()) {
          hash.update(name).update(readFileSync(`public/${name}`))
          files.push(`/${name}`)
        }
        const worker = readFileSync('src/sw.js', 'utf8')
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: worker
            .replace('__VERSION__', hash.update(worker).digest('hex').slice(0, 12))
            .replace('__FILES__', JSON.stringify(files)),
        })
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), offline()],
  // Vercel says which of its builds is for the live site.
  define: { 'import.meta.env.VITE_LIVE_SITE': JSON.stringify(process.env.VERCEL_ENV === 'production' ? 'yes' : '') },
  test: { include: ['tests/**/*.test.ts'] },
})
