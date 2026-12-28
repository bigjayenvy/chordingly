import amazingGrace from '../../songs/amazing-grace.cho?raw'
import auldLangSyne from '../../songs/auld-lang-syne.cho?raw'
import redRiverValley from '../../songs/red-river-valley.cho?raw'
import tinySun from '../../songs/tiny-sun.cho?raw'
import { parseChordPro } from './chordpro'
import type { Song } from './types'

function includedSong(id: string, text: string): Song {
  const { rights, bpm, ...song } = parseChordPro(text).song
  // Never ship a song without knowing we may.
  if (!rights || rights === 'private') throw new Error(`${id}: x_rights is missing or not allowed`)
  if (!bpm) throw new Error(`${id}: tempo is missing`)
  return { ...song, id, rights, bpm }
}

/** Public domain songs, shown as "Ready to play". */
export const librarySongs: Song[] = [
  includedSong('amazing-grace', amazingGrace),
  includedSong('auld-lang-syne', auldLangSyne),
  includedSong('red-river-valley', redRiverValley),
]

/** Our own song, behind "Try the demo". */
export const demoSong: Song = includedSong('tiny-sun', tinySun)
