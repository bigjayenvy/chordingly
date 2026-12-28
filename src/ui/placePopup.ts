export type Box = { left: number; top: number; right: number; bottom: number }
export type Size = { width: number; height: number }

export const POPUP_GAP = 8

/**
 * Finds a place for the pop-up near its chord. Staying off the current line
 * matters most, then off the chord itself, then off the controls.
 */
export function placePopup(chord: Box, popup: Size, current: Box | undefined, screen: Box, controlsTop: number) {
  const { width, height } = popup
  const lefts = [
    clamp((chord.left + chord.right - width) / 2, screen.left, screen.right - width),
    chord.right + POPUP_GAP,
    chord.left - POPUP_GAP - width,
  ]
  const lowest = screen.bottom - height
  const tops = [
    chord.top - POPUP_GAP - height,
    ...(current ? [current.top - POPUP_GAP - height] : []),
    chord.bottom + POPUP_GAP,
    ...(current ? [current.bottom + POPUP_GAP] : []),
    lowest,
  ]
  const places = lefts.flatMap((left) => tops.map((top) => ({ left, top, right: left + width, bottom: top + height })))

  const onScreen = (p: Box) =>
    p.left >= screen.left && p.right <= screen.right && p.top >= screen.top && p.bottom <= screen.bottom
  const offLine = (p: Box) => !current || !overlaps(p, current)
  const offChord = (p: Box) => !overlaps(p, chord)
  const offControls = (p: Box) => p.bottom <= controlsTop

  for (const rules of [[onScreen, offLine, offChord, offControls], [onScreen, offLine, offChord], [onScreen, offLine]]) {
    const place = places.find((p) => rules.every((rule) => rule(p)))
    if (place) return { left: place.left, top: place.top }
  }
  return { left: lefts[0]!, top: lowest }
}

function overlaps(a: Box, b: Box) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max))
}
