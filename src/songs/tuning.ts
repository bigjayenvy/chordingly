// How a guitar is tuned for a song. A song without one is in standard tuning.

const TUNINGS = {
  'half-down': ['Half-Step Down', 'Eb Ab Db Gb Bb Eb'],
  'whole-down': ['Whole-Step Down', 'D G C F A D'],
  'half-up': ['Half-Step Up', 'F Bb Eb Ab C F'],
  'whole-up': ['Whole-Step Up', 'F# B E A C# F#'],
  'drop-d': ['Drop D', 'D A D G B E'],
  'drop-db': ['Drop C#', 'Db Ab Db Gb Bb Eb'],
  'drop-c': ['Drop C', 'C G C F A D'],
  'double-drop-d': ['Double Drop D', 'D A D G B D'],
  dadgad: ['DADGAD', 'D A D G A D'],
  'open-d': ['Open D', 'D A D F# A D'],
  'open-e': ['Open E', 'E B E G# B E'],
  'open-g': ['Open G', 'D G D G B D'],
  'open-a': ['Open A', 'E A E A C# E'],
  'open-c': ['Open C', 'C G C G C E'],
} as const

export type Tuning = keyof typeof TUNINGS
export const ALL_TUNINGS = Object.keys(TUNINGS) as Tuning[]

export const isTuning = (value: unknown): value is Tuning => typeof value === 'string' && Object.hasOwn(TUNINGS, value)
export const tuningName = (tuning?: Tuning) => (tuning ? TUNINGS[tuning][0] : 'Standard')
/** The strings, from the lowest. */
export const tuningNotes = (tuning?: Tuning) => (tuning ? TUNINGS[tuning][1] : 'E A D G B E')

/** All strings moved alike, so every chord is held as always. */
export const keepsShapes = (tuning?: Tuning) => !tuning || /^(half|whole)-/.test(tuning)

const letters = (text: string) => text.toLowerCase().replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[^a-z0-9#]/g, '')
// The same strings by their other names.
const FLATS: Record<string, string> = { 'd#': 'eb', 'g#': 'ab', 'c#': 'db', 'f#': 'gb', 'a#': 'bb' }
const sounds = (text: string) => letters(text).replace(/[a-g]#/g, (note) => FLATS[note] ?? note)

/** What a sheet says, such as "Half step down" or "D A D G B E". Undefined when it makes no sense. */
export function readTuning(text: string): Tuning | 'standard' | undefined {
  const said = text.toLowerCase().replace(/½/g, '1/2').replace(/[\s_-]+/g, ' ').replace(/\btuning\b|\(.*\)|[.;,]$/g, '').trim()
  if (/^(standard|normal|regular)( e)?$/.test(said) || sounds(said) === 'eadgbe') return 'standard'
  const step = /\b(1\/2|half|whole|full|1|one)\s?(?:a )?(?:steps?|tone)\b/.exec(said)?.[1]
  const way = /\b(down|lower)\b/.test(said) ? 'down' : /\b(up|higher)\b/.test(said) ? 'up' : undefined
  if (step && way) return `${step === '1/2' || step === 'half' ? 'half' : 'whole'}-${way}`
  if (/^(eb|e flat)( standard)?$/.test(said)) return 'half-down'
  if (/^d standard$/.test(said)) return 'whole-down'
  return ALL_TUNINGS.find((tuning) => letters(TUNINGS[tuning][0]) === letters(said) || sounds(TUNINGS[tuning][1]) === sounds(said))
}
