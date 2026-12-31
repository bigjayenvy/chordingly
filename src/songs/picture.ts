// A song can have a picture of its own. It is small, as it is kept and synced
// with the song. A song without one gets artwork that the app draws: see Cover.

/** As text. Well above what a picture of its size takes. */
export const LONGEST = 150_000

/** A JPEG as text, without the "data:" part. */
export const isPicture = (raw: unknown, longest = LONGEST): raw is string =>
  typeof raw === 'string' && raw.length < longest && /^\/9j\/[\w+/]+={0,2}$/.test(raw)

export const asImage = (picture: string) => `data:image/jpeg;base64,${picture}`

/** Tells two pictures apart without sending either. */
export function markOf(picture: string) {
  let mark = 0x811c9dc5
  for (let i = 0; i < picture.length; i++) mark = Math.imul(mark ^ picture.charCodeAt(i), 0x01000193)
  return (mark >>> 0).toString(16).padStart(8, '0')
}

/** The same for an artist's photo, which is wider. */
export const LONGEST_PHOTO = 400_000
