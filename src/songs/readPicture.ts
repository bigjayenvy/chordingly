import { LONGEST, LONGEST_PHOTO } from './picture'

/** How wide and high a song's picture is kept, in pixels. */
const SIDE = 480

/** Drawn again on this device, which also leaves out where and when it was taken. */
async function redraw(file: Blob, size: (width: number, height: number) => { width: number; height: number }, longest: number) {
  const picture = await createImageBitmap(file)
  const { width, height } = size(picture.width, picture.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  // The middle of it, as large as fills the canvas.
  const scale = Math.max(width / picture.width, height / picture.height)
  const [w, h] = [picture.width * scale, picture.height * scale]
  canvas.getContext('2d')!.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h)
  picture.close()
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const text = canvas.toDataURL('image/jpeg', quality).split(',')[1]!
    if (text.length < longest) return text
  }
  throw new Error('Too large')
}

/** Square, for a song. */
export const readSongPicture = (file: Blob) => redraw(file, () => ({ width: SIDE, height: SIDE }), LONGEST)

const LONG_SIDE = 1280
/** For an artist's page: as it is, but no wider or higher than it has to be. */
export const readArtistPhoto = (file: Blob) =>
  redraw(
    file,
    (width, height) => {
      const scale = Math.min(1, LONG_SIDE / Math.max(width, height))
      // A very long or tall one loses its ends.
      return { width: Math.min(width, height * 3) * scale, height: Math.min(height, width * 1.5) * scale }
    },
    LONGEST_PHOTO,
  )
