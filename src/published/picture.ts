import pick from '../../brand/logos/pick-ember.svg?raw'
import type { Song } from '../songs/types'
import type { Artist } from './artist'

// The picture that Facebook, Messenger and others show beside a link to a song.
// The approver's device draws it, as drawing is slow work for a server. It is
// about the song and the artist, with Chordingly small in the corner.

const WIDTH = 1200
const HEIGHT = 630
const EDGE = 80
const PHOTO = 360
/** Enough to look like the song, and no more. */
const MOST_CHORDS = 5

/** Words on as few lines as fit, or undefined when they need more than `most`. */
function breakLines(pen: CanvasRenderingContext2D, text: string, room: number, most: number): string[] | undefined {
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

type About = Pick<Song, 'title' | 'originalArtist' | 'composer' | 'sections'>

/** `photo` is an artist's, for the link to their page. */
export async function drawPicture(song: About, photo?: string): Promise<Blob> {
  // Always Campfire, whatever theme the approver uses.
  const night = document.createElement('div')
  night.dataset.theme = 'dark'
  document.body.append(night)
  const style = getComputedStyle(night)
  const colour = (name: string) => style.getPropertyValue(`--${name}`).trim()
  const [ground, surface, ink, muted, chord] = ['ground', 'surface-raised', 'ink', 'ink-muted', 'chord'].map(colour) as [string, string, string, string, string]
  const [display, text] = [colour('font-display'), colour('font-text')]
  night.remove()
  await Promise.all([document.fonts.load(`700 90px ${display}`), document.fonts.load(`700 40px ${text}`), document.fonts.load(`500 40px ${text}`)])

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const pen = canvas.getContext('2d')!
  pen.fillStyle = ground
  pen.fillRect(0, 0, WIDTH, HEIGHT)
  pen.textBaseline = 'alphabetic'

  // The title is as large as fits on three lines.
  const room = WIDTH - 2 * EDGE - (photo ? PHOTO + 60 : 0)
  let size = 128
  let lines: string[] | undefined
  while (!lines) {
    pen.font = `700 ${size}px ${display}`
    lines = breakLines(pen, song.title, room, 3)
    if (lines && lines.length * size * 1.05 > 290) lines = undefined
    if (!lines && size <= 44) {
      let cut = song.title
      while (pen.measureText(`${cut}…`).width > room) cut = cut.slice(0, -1)
      lines = [`${cut}…`]
    }
    if (!lines) size -= 6
  }
  let y = EDGE + size * 0.8
  pen.fillStyle = ink
  for (const line of lines) {
    pen.fillText(line, EDGE, y)
    y += size * 1.05
  }

  const by = song.originalArtist || song.composer || ''
  let small = 52
  do pen.font = `500 ${small}px ${text}`
  while (pen.measureText(by).width > room && (small -= 2) > 24)
  pen.fillStyle = muted
  // Close below the last line of the title.
  y += 88 - size * 1.05
  pen.fillText(by, EDGE, y)

  // The first chords, as they look in the app.
  const names = [...new Set(song.sections.flatMap((s) => s.lines).flatMap((l) => l.chords.map((c) => c.name)))].slice(0, MOST_CHORDS)
  let x = EDGE
  const top = HEIGHT - EDGE - 72
  pen.font = `800 40px ${text}`
  for (const name of names) {
    const width = pen.measureText(name).width + 48
    pen.fillStyle = surface
    pen.beginPath()
    pen.roundRect(x, top, width, 72, 16)
    pen.fill()
    pen.fillStyle = chord
    pen.fillText(name, x + 24, top + 50)
    x += width + 16
  }

  if (photo) {
    const image = new Image()
    image.src = `data:image/jpeg;base64,${photo}`
    await image.decode()
    pen.save()
    pen.beginPath()
    pen.roundRect(WIDTH - EDGE - PHOTO, EDGE, PHOTO, PHOTO, 28)
    pen.clip()
    pen.drawImage(image, WIDTH - EDGE - PHOTO, EDGE, PHOTO, PHOTO)
    pen.restore()
  }

  const logo = new Image()
  logo.src = `data:image/svg+xml,${encodeURIComponent(pick.replace('<svg ', '<svg width="100" height="100" '))}`
  await logo.decode()
  pen.font = `700 34px ${text}`
  const name = 'chordingly.com'
  const wide = pen.measureText(name).width
  pen.fillStyle = muted
  pen.fillText(name, WIDTH - EDGE - wide, top + 48)
  pen.drawImage(logo, WIDTH - EDGE - wide - 72, top + 8, 56, 56)
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'))
}

/** As text, to send along with a decision. */
export async function pictureText(song: About, photo?: string): Promise<string | undefined> {
  try {
    const bytes = new Uint8Array(await (await drawPicture(song, photo)).arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
    return btoa(binary)
  } catch {
    // A song without a picture is still a song. Links then show our own.
    return undefined
  }
}

export const artistPictureText = ({ name, photo }: Artist) =>
  pictureText({ title: name, originalArtist: 'Chords and lyrics to play along', sections: [] }, photo)
