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

/** Which of the 5 colours and 5 drawings a song without a picture gets. */
export function artworkOf(title: string, by: string) {
  // Mixed well, so songs by one artist don't look alike.
  let mark = parseInt(markOf(`${title.trim().toLowerCase()} ${by.trim().toLowerCase()}`), 16)
  mark = Math.imul(mark ^ (mark >>> 16), 0x85ebca6b)
  mark = Math.imul(mark ^ (mark >>> 13), 0xc2b2ae35)
  const one = ((mark ^ (mark >>> 16)) >>> 0) % 25
  return { ground: one % 5, drawing: Math.floor(one / 5) }
}
