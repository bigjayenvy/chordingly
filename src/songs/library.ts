import amazingGrace from '../../songs/amazing-grace.cho?raw'
import atinCuPungSingsing from '../../songs/atin-cu-pung-singsing.cho?raw'
import auldLangSyne from '../../songs/auld-lang-syne.cho?raw'
import bahayKubo from '../../songs/bahay-kubo.cho?raw'
import deColores from '../../songs/de-colores.cho?raw'
import homeOnTheRange from '../../songs/home-on-the-range.cho?raw'
import leronLeronSinta from '../../songs/leron-leron-sinta.cho?raw'
import ohMyDarlingClementine from '../../songs/oh-my-darling-clementine.cho?raw'
import ohSusanna from '../../songs/oh-susanna.cho?raw'
import redRiverValley from '../../songs/red-river-valley.cho?raw'
import shellBeComingRoundTheMountain from '../../songs/shell-be-coming-round-the-mountain.cho?raw'
import sitsiritsit from '../../songs/sitsiritsit.cho?raw'
import swingLowSweetChariot from '../../songs/swing-low-sweet-chariot.cho?raw'
import tinySun from '../../songs/tiny-sun.cho?raw'
import whenTheSaintsGoMarchingIn from '../../songs/when-the-saints-go-marching-in.cho?raw'
import { parseChordPro } from './chordpro'
import type { Song } from './types'

function includedSong(id: string, text: string): Song {
  const { rights, bpm, ...song } = parseChordPro(text).song
  // Never ship a song without knowing we may.
  if (!rights || rights === 'private') throw new Error(`${id}: x_rights is missing or not allowed`)
  if (!bpm) throw new Error(`${id}: tempo is missing`)
  return { ...song, id, rights, bpm }
}

/** Public domain songs, for everyone to play. By title. */
export const librarySongs: Song[] = [
  includedSong('amazing-grace', amazingGrace),
  includedSong('atin-cu-pung-singsing', atinCuPungSingsing),
  includedSong('auld-lang-syne', auldLangSyne),
  includedSong('bahay-kubo', bahayKubo),
  includedSong('de-colores', deColores),
  includedSong('home-on-the-range', homeOnTheRange),
  includedSong('leron-leron-sinta', leronLeronSinta),
  includedSong('oh-my-darling-clementine', ohMyDarlingClementine),
  includedSong('oh-susanna', ohSusanna),
  includedSong('red-river-valley', redRiverValley),
  includedSong('shell-be-coming-round-the-mountain', shellBeComingRoundTheMountain),
  includedSong('sitsiritsit', sitsiritsit),
  includedSong('swing-low-sweet-chariot', swingLowSweetChariot),
  includedSong('when-the-saints-go-marching-in', whenTheSaintsGoMarchingIn),
]

/** A few to show before anything is typed. The rest are a tap away. */
const STARTERS = ['amazing-grace', 'bahay-kubo', 'leron-leron-sinta', 'oh-susanna', 'red-river-valley']
export const starterSongs = librarySongs.filter((song) => STARTERS.includes(song.id))

/** Our own song, behind "Try the demo". */
export const demoSong: Song = includedSong('tiny-sun', tinySun)
