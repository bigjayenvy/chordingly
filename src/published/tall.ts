import type { Song } from '../songs/types'
import { breakLines, drawChords, drawCode, drawLine, drawPhoto, drawTitle, firstChords, loadImage, loadPick, lookOf, newCanvas, toPng } from './draw'

// The pictures that people save themselves: one for a story, and a poster for a gig.

const plainLink = (link: string) => link.replace(/^https?:\/\//, '')

type Story = { title: string; by: string; sections: Song['sections']; link: string; photo?: string }

/**
 * For Instagram and Facebook stories. They lay their own buttons over the top
 * and the bottom, so nothing that matters goes there.
 */
export async function drawStory({ title, by, sections, link, photo }: Story): Promise<Blob> {
  const look = await lookOf('dark')
  const [WIDTH, HEIGHT, EDGE] = [1080, 1920, 90]
  const room = WIDTH - 2 * EDGE
  const ink = look.colour('on-pine')
  const { canvas, pen } = newCanvas(WIDTH, HEIGHT, look.colour('pine'))
  // The title, the name and the chords end above the code, however long they are.
  let top = 260
  if (photo) {
    drawPhoto(pen, await loadImage(photo), EDGE, top, 470, 36)
    top += 470 + 70
  } else {
    // The song-line pattern: chords over lines, and one of them lit.
    const rows = [[0, 0.55, 0.8], [0.1, 0.45, 0.62], [0, 0.35, 0.9]]
    rows.forEach(([first, second, long], i) => {
      const y = top + i * 150
      pen.fillStyle = i === 1 ? look.colour('glow') : look.colour('ground')
      for (const at of [first!, second!]) {
        pen.beginPath()
        pen.arc(EDGE + 22 + at * room, y + 22, 22, 0, 2 * Math.PI)
        pen.fill()
      }
      pen.beginPath()
      pen.roundRect(EDGE, y + 62, long! * room, 44, 22)
      pen.fill()
    })
    top += 3 * 150 + 90
  }
  pen.fillStyle = ink
  const { bottom } = drawTitle(pen, look, title, { x: EDGE, y: top, room, tall: 240, from: 140, to: 56, most: 3 })
  drawLine(pen, look, by, { x: EDGE, y: bottom + 92, room, size: 56 })
  drawChords(pen, look, firstChords({ sections }, 6), { x: EDGE, y: bottom + 142, high: 88, room, back: look.colour('ground'), front: look.colour('chord') })

  const [side, low] = [270, 1300]
  await drawCode(pen, link, EDGE, low, side, ink, look.colour('ground'))
  const beside = EDGE + side + 48
  pen.fillStyle = ink
  drawLine(pen, look, 'Play along', { x: beside, y: low + 84, room: WIDTH - EDGE - beside, size: 60, weight: 700 })
  drawLine(pen, look, 'Chords that scroll as you play', { x: beside, y: low + 146, room: WIDTH - EDGE - beside, size: 40 })
  pen.drawImage(await loadPick(), beside, low + 190, 60, 60)
  drawLine(pen, look, 'chordingly.com', { x: beside + 78, y: low + 234, room: WIDTH - EDGE - beside - 78, size: 42, weight: 700 })
  return toPng(canvas)
}

type Poster = { name: string; link: string; photo?: string; when: string }

/** An A4 page for the wall or the merch table. Light, so it doesn't drink the printer's ink. */
export async function drawPoster({ name, link, photo, when }: Poster): Promise<Blob> {
  const look = await lookOf('light')
  const [WIDTH, HEIGHT, EDGE] = [2480, 3508, 200]
  const room = WIDTH - 2 * EDGE
  const [ink, muted] = [look.colour('ink'), look.colour('ink-muted')]
  const { canvas, pen } = newCanvas(WIDTH, HEIGHT, look.colour('surface'))
  const beside = photo ? 760 : 0
  if (photo) drawPhoto(pen, await loadImage(photo), WIDTH - EDGE - 680, EDGE, 680, 60)
  pen.fillStyle = look.colour('pine')
  drawLine(pen, look, 'Play along with', { x: EDGE, y: EDGE + 90, room: room - beside, size: 110, weight: 700 })
  pen.fillStyle = ink
  const { bottom } = drawTitle(pen, look, name, { x: EDGE, y: EDGE + 170, room: room - beside, tall: photo ? 480 : 620, from: photo ? 260 : 380, to: 90, most: 3 })
  pen.fillStyle = muted
  if (when) drawLine(pen, look, when, { x: EDGE, y: bottom + 170, room: room - beside, size: 100 })

  const side = 1360
  const top = 1240
  await drawCode(pen, link, (WIDTH - side) / 2, top, side, look.colour('ground'), ink)
  pen.textAlign = 'center'
  const middle = WIDTH / 2
  pen.fillStyle = ink
  pen.font = `700 150px ${look.display}`
  pen.fillText('Scan me with your phone', middle, top + side + 230, room)
  pen.fillStyle = muted
  pen.font = `500 84px ${look.text}`
  const how = breakLines(pen, 'When we play, tap Join. The chords and lyrics move on your phone, line by line with us.', 1800, 3) ?? []
  how.forEach((line, i) => pen.fillText(line, middle, top + side + 370 + i * 112))
  pen.font = `700 72px ${look.text}`
  const text = plainLink(link)
  const wide = Math.min(pen.measureText(text).width, room - 130)
  pen.drawImage(await loadPick(), middle - wide / 2 - 65, HEIGHT - EDGE - 88, 100, 100)
  pen.fillStyle = ink
  pen.fillText(text, middle + 65, HEIGHT - EDGE - 12, wide)
  return toPng(canvas)
}
