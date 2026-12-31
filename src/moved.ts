// The app lived at another address before. Songs are kept for each address, so
// whoever has some there must be able to take them along.

const OLD = 'chordingly.vercel.app'
export const HOME = 'https://chordingly.com/'
const STAYS = 'stays-here'

/** Whether this is the old address, and the player didn't choose to go on here for now. */
export const hasMoved = () => location.host === OLD && sessionStorage.getItem(STAYS) !== 'yes'

/** The same page at the new address, such as an invitation to a group. */
export const samePage = () => HOME + location.pathname.slice(1) + location.hash

export function stayHere() {
  sessionStorage.setItem(STAYS, 'yes')
  location.reload()
}
