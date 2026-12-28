import { mod12, parseChordName } from './names'

/** Six strings, low E to high e. */
export type Shape = {
  /** 0 is open. null is not played. */
  frets: (number | null)[]
  /** 1 is the index finger. null where no finger is needed. */
  fingers: (number | null)[]
}

type Quality = 'major' | 'minor' | '7' | 'maj7' | 'm7' | 'sus2' | 'sus4' | 'add9' | 'dim'

const QUALITY_NAMES: Record<string, Quality> = {
  '': 'major',
  M: 'major',
  maj: 'major',
  m: 'minor',
  min: 'minor',
  '-': 'minor',
  '7': '7',
  M7: 'maj7',
  maj7: 'maj7',
  ma7: 'maj7',
  m7: 'm7',
  min7: 'm7',
  '-7': 'm7',
  sus2: 'sus2',
  sus4: 'sus4',
  sus: 'sus4',
  add9: 'add9',
  dim: 'dim',
  '°': 'dim',
}

const C = 0
const D = 2
const E = 4
const F = 5
const G = 7
const A = 9
const B = 11

// Written the way guitarists do: frets, then fingers. x is not played, - needs no finger.
const OPEN: Record<Quality, Record<number, string>> = {
  major: { [C]: 'x32010 -32-1-', [D]: 'xx0232 ---132', [E]: '022100 -231--', [G]: '320003 21---3', [A]: 'x02220 --123-' },
  minor: { [D]: 'xx0231 ---231', [E]: '022000 -23---', [A]: 'x02210 --231-' },
  '7': {
    [C]: 'x32310 -3241-',
    [D]: 'xx0212 ---213',
    [E]: '020100 -2-1--',
    [G]: '320001 32---1',
    [A]: 'x02020 --2-3-',
    [B]: 'x21202 -213-4',
  },
  maj7: {
    [C]: 'x32000 -32---',
    [D]: 'xx0222 ---123',
    [E]: '021100 -312--',
    [F]: 'xx3210 --321-',
    [G]: '320002 31---2',
    [A]: 'x02120 --213-',
  },
  m7: { [D]: 'xx0211 ---211', [E]: '020000 -2----', [A]: 'x02010 --2-1-' },
  sus2: {
    [C]: 'x3001x -3--1-',
    [D]: 'xx0230 ---13-',
    [E]: '024400 -134--',
    [G]: '300033 2---34',
    [A]: 'x02200 --12--',
  },
  sus4: {
    [C]: 'x3301x -34-1-',
    [D]: 'xx0233 ---134',
    [E]: '022200 -234--',
    [G]: '330013 23--14',
    [A]: 'x02230 --123-',
  },
  add9: {
    [C]: 'x32030 -21-3-',
    [D]: 'x54230 -4312-',
    [E]: '024100 -241--',
    [G]: '320203 31-2-4',
    [A]: 'x02420 --142-',
  },
  dim: { [D]: 'xx0131 ---132', [A]: 'x0121x --132-' },
}

// Shapes that slide up the neck, written as if the index finger were at fret 1.
// `on` is the open note of the string the chord's root is on.
const MOVABLE: Record<Quality, { on: number; shape: string }[]> = {
  major: [
    { on: E, shape: '133211 134211' },
    { on: A, shape: 'x13331 -12341' },
  ],
  minor: [
    { on: E, shape: '133111 134111' },
    { on: A, shape: 'x13321 -13421' },
  ],
  '7': [
    { on: E, shape: '131211 131211' },
    { on: A, shape: 'x13131 -13141' },
  ],
  maj7: [
    { on: E, shape: '132211 142311' },
    { on: A, shape: 'x13231 -13241' },
  ],
  m7: [
    { on: E, shape: '131111 131111' },
    { on: A, shape: 'x13121 -13121' },
  ],
  sus2: [
    { on: A, shape: 'x13311 -13411' },
    { on: D, shape: 'xx1341 --1341' },
  ],
  sus4: [
    { on: E, shape: '133311 123411' },
    { on: A, shape: 'x13341 -12341' },
  ],
  // In these two the ring finger holds the root, so they start lower down.
  add9: [
    { on: A + 3, shape: 'x43141 -32141' },
    { on: D + 2, shape: 'xx3213 --3214' },
  ],
  dim: [
    { on: A, shape: 'x1232x -1243-' },
    { on: D, shape: 'xx1242 --1243' },
  ],
}

// Common chords with another note in the bass.
const SLASH: Record<string, string> = {
  'C/B': 'x22010 -23-1-',
  'C/D': 'xx0010 ----1-',
  'C/E': '032010 -32-1-',
  'C/G': '332010 342-1-',
  'D/A': 'x00232 ---132',
  'D/C': 'x30232 -3-142',
  'D/F#': '200232 1--243',
  'Dm/A': 'x00231 ---231',
  'Dm/C': 'x30231 -3-241',
  'E/B': 'x22100 -231--',
  'E/G#': '422100 4231--',
  'Em/B': 'x22000 -12---',
  'Em/D': 'xx0000 ------',
  'Em/G': '322000 312---',
  'F/A': 'x03211 --3211',
  'F/C': 'x33211 -34211',
  'F/G': '3x3211 3-4211',
  'G/B': 'x20003 -1---2',
  'G/D': 'xx0003 -----1',
  'G/F#': '2x0003 1----2',
  'A/C#': 'x42220 -4123-',
  'A/E': '002220 --123-',
  'A/G': '302220 4-123-',
  'Am/C': 'x32210 -4231-',
  'Am/E': '002210 --231-',
  'Am/G': '302210 4-231-',
  'Bm/A': 'x04432 --3421',
  'D7/F#': '200212 2--314',
}

// The third or the fifth in the bass, for any chord. `on` is where the root sits.
const MOVABLE_SLASH: { quality: Quality; bass: number; on: number; shape: string }[] = [
  { quality: 'major', bass: 4, on: G, shape: 'x3111x -3111-' },
  { quality: 'major', bass: 7, on: A, shape: '113331 112341' },
  { quality: 'major', bass: 7, on: E, shape: 'x33211 -34211' },
  { quality: 'minor', bass: 3, on: A, shape: 'x4332x -4231-' },
  { quality: 'minor', bass: 3, on: E, shape: '4x311x 4-311-' },
  { quality: 'minor', bass: 7, on: A, shape: '113321 113421' },
  { quality: 'minor', bass: 7, on: E, shape: 'x33111 -34111' },
]

/** How to hold a chord, or undefined if we don't have a shape for it yet. */
export function chordShape(name: string): Shape | undefined {
  const chord = parseChordName(name)
  const quality = chord && QUALITY_NAMES[chord.quality]
  if (!chord || !quality) return undefined
  const { root, bass } = chord

  if (bass === undefined || bass === root) {
    const open = OPEN[quality][root]
    return open ? readShape(open) : lowest(MOVABLE[quality], root)
  }
  const written = Object.keys(SLASH).find((key) => {
    const known = parseChordName(key)!
    return known.root === root && known.bass === bass && QUALITY_NAMES[known.quality] === quality
  })
  if (written) return readShape(SLASH[written]!)
  return lowest(
    MOVABLE_SLASH.filter((m) => m.quality === quality && m.bass === mod12(bass - root)),
    root,
  )
}

/** The version nearest the end of the neck, where it is easiest to find. */
function lowest(forms: { on: number; shape: string }[], root: number): Shape | undefined {
  const [best] = forms
    .map(({ on, shape }) => ({ shape, up: mod12(root - on - 1) }))
    .sort((a, b) => a.up - b.up)
  return best && readShape(best.shape, best.up)
}

function readShape(text: string, up = 0): Shape {
  const [frets, fingers] = text.split(' ') as [string, string]
  return {
    frets: [...frets].map((f) => (f === 'x' ? null : Number(f) + up)),
    fingers: [...fingers].map((f) => (f === '-' ? null : Number(f))),
  }
}
