// Draws the pictures that links to the included songs show, with the same code
// as the app. Run it after adding or renaming one: node scripts/pictures.mjs
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 4199, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto('http://localhost:4199/')
await page.getByRole('searchbox').waitFor()
const drawn = await page.evaluate(async () => {
  const { pictureText } = await import('/src/published/picture.ts')
  const { demoSong, librarySongs } = await import('/src/songs/library.ts')
  const { songSlug } = await import('/src/songs/slug.ts')
  const out = []
  for (const song of [...librarySongs, demoSong]) out.push([`share/${songSlug(song, 'pub')}.png`, await pictureText(song)])
  const chords = ['G', 'C', 'D', 'Em'].map((name) => ({ name, at: 0 }))
  const ours = { title: 'Play chords accordingly', originalArtist: 'Chords and lyrics that scroll at your speed', sections: [{ name: '', lines: [{ lyric: '', chords }] }] }
  const artists = { ...ours, title: 'Let your fans play your songs', originalArtist: 'Publish your first 10 songs free' }
  return [...out, ['share.png', await pictureText(ours)], ['share-artists.png', await pictureText(artists)]]
})
rmSync('public/share', { recursive: true, force: true })
mkdirSync('public/share')
for (const [name, text] of drawn) {
  if (!text) throw new Error(`No picture for ${name}`)
  writeFileSync(`public/${name}`, Buffer.from(text, 'base64'))
}
console.log(`${drawn.length} pictures`)
await browser.close()
await server.close()
