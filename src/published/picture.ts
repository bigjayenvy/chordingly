import type { Song } from '../songs/types'
import type { Artist } from './artist'
import { atMost, drawChords, drawLine, drawPhoto, drawTitle, firstChords, loadImage, loadPick, lookOf, newCanvas, toPng } from './draw'

// The picture that Facebook, Messenger and others show beside a link to a song.
// The approver's device draws it, as drawing is slow work for a server. It is
// about the song and the artist, with Chordingly small in the corner.

const WIDTH = 1200
const HEIGHT = 630
const EDGE = 80
const PHOTO = 360
/** Enough to look like the song, and no more. */
const MOST_CHORDS = 5

type About = Pick<Song, 'title' | 'originalArtist' | 'composer' | 'sections'>

/** `photo` is an artist's, for the link to their page. */
export async function drawPicture(song: About, photo?: string): Promise<Blob> {
  // Always Campfire, whatever theme the approver uses.
  const look = await lookOf('dark')
  const { canvas, pen } = newCanvas(WIDTH, HEIGHT, look.colour('ground'))
  const room = WIDTH - 2 * EDGE - (photo ? PHOTO + 60 : 0)
  pen.fillStyle = look.colour('ink')
  const { bottom } = drawTitle(pen, look, song.title, { x: EDGE, y: EDGE, room, tall: 290, from: 128, to: 44, most: 3 })
  pen.fillStyle = look.colour('ink-muted')
  drawLine(pen, look, song.originalArtist || song.composer || '', { x: EDGE, y: bottom + 88, room, size: 52 })

  const top = HEIGHT - EDGE - 72
  pen.font = `700 34px ${look.text}`
  const name = 'chordingly.com'
  const wide = pen.measureText(name).width
  // The chords end well before the logo.
  const free = WIDTH - 2 * EDGE - wide - 72 - 48
  drawChords(pen, look, firstChords(song, MOST_CHORDS), { x: EDGE, y: top, high: 72, room: free, back: look.colour('surface-raised'), front: look.colour('chord') })
  if (photo) drawPhoto(pen, await loadImage(`data:image/jpeg;base64,${photo}`), WIDTH - EDGE - PHOTO, EDGE, PHOTO, 28)

  pen.font = `700 34px ${look.text}`
  pen.fillStyle = look.colour('ink-muted')
  pen.fillText(name, WIDTH - EDGE - wide, top + 48)
  pen.drawImage(await loadPick(), WIDTH - EDGE - wide - 72, top + 8, 56, 56)
  return toPng(canvas)
}

/** As text, to send along with a decision. */
export async function pictureText(song: About, photo?: string): Promise<string | undefined> {
  try {
    // An approval must not wait for it.
    const drawn = await atMost(4000, drawPicture(song, photo))
    if (!drawn) return undefined
    const bytes = new Uint8Array(await drawn.arrayBuffer())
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
