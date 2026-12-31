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
          // The pages about Chordingly are read online. Only the app is kept.
          if (!name.endsWith('.html')) files.push(`/${name}`)
        }
        for (const name of readdirSync('public').sort()) {
          // For the host, such as _headers. It can't be fetched, and one
          // missing file would stop the whole app from being kept.
          // Nor may the page that gets rid of a stuck version be kept itself.
          if (name.startsWith('_') || name === 'update.html' || /\.(txt|xml)$/.test(name) || name.startsWith('share') || name === 'pictures') continue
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

// Each host says in its own way which build is for the live site.
const isLive = process.env.VERCEL_ENV === 'production' || process.env.WORKERS_CI_BRANCH === 'main'

export default defineConfig({
  plugins: [react(), offline()],
  define: { 'import.meta.env.VITE_LIVE_SITE': JSON.stringify(isLive ? 'yes' : '') },
  build: { rollupOptions: { input: ['index.html', 'about.html', 'artists.html', 'faq.html'] } },
  test: { include: ['tests/**/*.test.ts'] },
})
