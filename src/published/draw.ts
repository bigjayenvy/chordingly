import pick from '../../brand/logos/pick-ember.svg?raw'
import type { Song } from '../songs/types'

// What all pictures to share are drawn with. Every colour and font comes from
// the tokens. Nothing leaves the device while drawing.

/** What was asked for, or nothing when it takes too long. */
export const atMost = <T>(ms: number, work: Promise<T>): Promise<T | undefined> =>
  Promise.race([work, new Promise<undefined>((resolve) => setTimeout(resolve, ms))])

export type Look = { colour: (name: string) => string; display: string; text: string }

/** The tokens of one theme, whatever theme is on screen, with the fonts ready to draw. */
export async function lookOf(theme: 'dark' | 'light'): Promise<Look> {
  const sample = document.createElement('div')
  sample.dataset.theme = theme
  document.body.append(sample)
  const style = getComputedStyle(sample)
  // Read now, as they are gone once the sample is.
  const names = ['ground', 'surface', 'surface-raised', 'ink', 'ink-muted', 'chord', 'pine', 'on-pine', 'glow']
  const colours = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]))
  const [display, text] = [style.getPropertyValue('--font-display').trim(), style.getPropertyValue('--font-text').trim()]
  sample.remove()
  const fonts = [document.fonts.load(`700 90px ${display}`), ...[500, 700, 800].map((weight) => document.fonts.load(`${weight} 40px ${text}`))]
  // The page around it has them already. Never wait for long.
  await atMost(3000, Promise.all(fonts))
  return { colour: (name) => colours[name]!, display, text }
}

export function newCanvas(width: number, height: number, ground: string) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')!
  pen.fillStyle = ground
  pen.fillRect(0, 0, width, height)
  pen.textBaseline = 'alphabetic'
  return { canvas, pen }
}

export const toPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'))

/** Words on as few lines as fit, or undefined when they need more than `most`. */
export function breakLines(pen: CanvasRenderingContext2D, text: string, room: number, most: number): string[] | undefined {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word
    if (pen.measureText(longer).width <= room) line = longer
    else {
      if (line) lines.push(line)
      line = word
      if (pen.measureText(word).width > room) return undefined
    }
  }
  lines.push(line)
  return lines.length <= most ? lines : undefined
}

/** A title as large as fits. Draws it, and gives the last baseline and its size. */
export function drawTitle(pen: CanvasRenderingContext2D, look: Look, title: string, at: { x: number; y: number; room: number; tall: number; from: number; to: number; most: number }) {
  let size = at.from
  let lines: string[] | undefined
  while (!lines) {
    pen.font = `700 ${size}px ${look.display}`
    lines = breakLines(pen, title, at.room, at.most)
    if (lines && lines.length * size * 1.05 > at.tall) lines = undefined
    if (!lines && size <= at.to) {
      let cut = title
      while (pen.measureText(`${cut}…`).width > at.room) cut = cut.slice(0, -1)
      lines = [`${cut}…`]
    }
    if (!lines) size -= 6
  }
  const first = at.y + size * 0.8
  lines.forEach((line, i) => pen.fillText(line, at.x, first + i * size * 1.05))
  return { bottom: first + (lines.length - 1) * size * 1.05, size }
}

/** One line, smaller if it has to be. */
export function drawLine(pen: CanvasRenderingContext2D, look: Look, line: string, at: { x: number; y: number; room: number; size: number; weight?: number }) {
  let { size } = at
  do pen.font = `${at.weight ?? 500} ${size}px ${look.text}`
  while (pen.measureText(line).width > at.room && (size -= 2) > at.size / 2)
  pen.fillText(line, at.x, at.y, at.room)
}

/** The first chords, as they look in the app. */
export const firstChords = ({ sections }: Pick<Song, 'sections'>, most: number) =>
  [...new Set(sections.flatMap((s) => s.lines).flatMap((l) => l.chords.map((c) => c.name)))].slice(0, most)

export function drawChords(pen: CanvasRenderingContext2D, look: Look, names: string[], at: { x: number; y: number; high: number; room?: number; back: string; front: string }) {
  const scale = at.high / 72
  let { x } = at
  pen.font = `800 ${40 * scale}px ${look.text}`
  for (const name of names) {
    const width = pen.measureText(name).width + 48 * scale
    if (at.room && x + width > at.x + at.room) return
    pen.fillStyle = at.back
    pen.beginPath()
    pen.roundRect(x, at.y, width, at.high, 16 * scale)
    pen.fill()
    pen.fillStyle = at.front
    pen.fillText(name, x + 24 * scale, at.y + 50 * scale)
    x += width + 16 * scale
  }
}

/** Not with decode(), which now and then never answers. */
export const loadImage = (source: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('No image'))
    image.src = source
  })

export function drawPhoto(pen: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, side: number, corner: number) {
  pen.save()
  pen.beginPath()
  pen.roundRect(x, y, side, side, corner)
  pen.clip()
  // The middle of it.
  const part = Math.min(image.naturalWidth, image.naturalHeight)
  pen.drawImage(image, (image.naturalWidth - part) / 2, (image.naturalHeight - part) / 2, part, part, x, y, side, side)
  pen.restore()
}

export const loadPick = () => loadImage(`data:image/svg+xml,${encodeURIComponent(pick.replace('<svg ', '<svg width="400" height="400" '))}`)

/** Dark on light with an empty border, as scanners need. */
export async function drawCode(pen: CanvasRenderingContext2D, link: string, x: number, y: number, side: number, back: string, front: string) {
  const { default: qrcode } = await import('qrcode-generator')
  const code = qrcode(0, 'M')
  code.addData(link)
  code.make()
  const count = code.getModuleCount()
  // Whole pixels, so no light shows between two dark ones.
  const dot = Math.floor(side / (count + 8))
  const start = Math.floor((side - dot * count) / 2)
  pen.fillStyle = back
  pen.beginPath()
  pen.roundRect(x, y, side, side, side / 20)
  pen.fill()
  pen.fillStyle = front
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) if (code.isDark(row, col)) pen.fillRect(x + start + col * dot, y + start + row * dot, dot, dot)
}
