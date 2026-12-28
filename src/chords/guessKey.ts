import { MAJOR_KEYS, MINOR_KEYS, mod12, parseChordName } from './names'

// Steps from the key note to each chord that belongs to the key.
const MAJOR = { major: [0, 5, 7], minor: [2, 4, 9] }
const MINOR = { major: [3, 7, 8, 10], minor: [0, 5, 7] }

/** The key most of the chords belong to. Songs often start or end on it. */
export function guessKey(names: string[]): string | undefined {
  const chords = names.flatMap((name) => {
    const chord = parseChordName(name)
    return chord ? [{ root: chord.root, minor: /^(?:m(?!a)|-)/.test(chord.quality) }] : []
  })
  if (!chords.length) return undefined

  let best: { key: string; score: number } | undefined
  for (const [keys, belongs, minor] of [[MAJOR_KEYS, MAJOR, false], [MINOR_KEYS, MINOR, true]] as const) {
    keys.forEach((key, tonic) => {
      const isHome = (c?: { root: number; minor: boolean }) => (c?.root === tonic && c.minor === minor ? 1 : 0)
      const fits = chords.filter((c) =>
        (belongs[c.minor ? 'minor' : 'major'] as number[]).includes(mod12(c.root - tonic)),
      ).length
      const score = fits + isHome(chords[0]) + isHome(chords.at(-1))
      if (!best || score > best.score) best = { key, score }
    })
  }
  return best!.key
}
