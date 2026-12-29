import { hasTab } from '../songs/tab'
import type { Song } from '../songs/types'

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const PLAIN_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
// How many letters each interval moves, so a third of D is F#, never Gb.
const LETTER_STEPS = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6]

export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
export const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm']

const NOTE = '([A-G])([#b♯♭]?)'
const EXTRA = '(?:sus[24]?|add\\d{1,2}|maj7|M7|[#b♯♭+-]\\d{1,2}|no\\d)'
const QUALITY = `(?:maj|min|ma|mi|m|M|-|dim|aug|\\+|°|o|ø)?(?:\\d{1,2})?(?:${EXTRA}|\\(${EXTRA}\\))*(?:\\/9)?`
const CHORD = new RegExp(`^${NOTE}(${QUALITY})(?:\\/${NOTE})?$`)
const KEY = new RegExp(`^${NOTE}\\s*(m|min|minor|maj|major)?$`)

/** Notes are numbers from 0 (C) to 11 (B). */
export type ChordName = { root: number; rootName: string; quality: string; bass?: number; bassName?: string }

export function parseChordName(name: string): ChordName | undefined {
  const match = name.trim().match(CHORD)
  if (!match) return undefined
  const [, letter, sign, quality, bassLetter, bassSign] = match
  return {
    ...note('root', letter!, sign!),
    quality: quality!,
    ...(bassLetter ? note('bass', bassLetter, bassSign ?? '') : {}),
  } as ChordName
}

function note(part: 'root' | 'bass', letter: string, sign: string) {
  return { [part]: pitch(letter, sign), [`${part}Name`]: letter + plainSign(sign) }
}

const plainSign = (sign: string) => sign.replace('♯', '#').replace('♭', 'b')

function pitch(letter: string, sign: string) {
  const shift = { '#': 1, b: -1 }[plainSign(sign)] ?? 0
  return mod12(NATURAL[letter]! + shift)
}

export const mod12 = (n: number) => ((n % 12) + 12) % 12

/** Names a note by its distance above another, the way a musician spells it. */
function spell(above: string, from: number, semitones: number): string {
  const target = mod12(from + semitones)
  const letter = LETTERS[(LETTERS.indexOf(above[0] as 'C') + LETTER_STEPS[mod12(semitones)]!) % 7]!
  const shift = mod12(target - NATURAL[letter]! + 6) - 6
  const name = letter + ({ 0: '', 1: '#', [-1]: 'b' }[shift] ?? '?')
  // Avoid double signs and names nobody writes on a chord sheet.
  return name.includes('?') || ['E#', 'B#', 'Cb', 'Fb'].includes(name) ? PLAIN_NAMES[target]! : name
}

type Key = { tonic: number; name: string; minor: boolean }

function parseKey(key: string | undefined): Key | undefined {
  const match = key?.trim().match(KEY)
  if (!match) return undefined
  const [, letter, sign, mode] = match
  return { tonic: pitch(letter!, sign!), name: letter! + plainSign(sign!), minor: /^m(in|$)/.test(mode ?? '') }
}

/** The twelve keys a song can move to, with its own key as it was written. */
export function keyChoices(key: string | undefined): string[] {
  const from = parseKey(key)
  if (!from) return []
  return (from.minor ? MINOR_KEYS : MAJOR_KEYS).map((name, i) => (i === from.tonic ? key! : name))
}

/** A song with tab stays in its own key, as its frets can't follow the chords. */
export const songKeys = (song: Song) => (hasTab(song) ? [] : keyChoices(song.key))

/** Moves every chord to a new key. Anything that isn't a chord stays as it is. */
export function transposeSong(song: Song, toKey: string | undefined): Song {
  const from = parseKey(song.key)
  const to = parseKey(toKey)
  if (hasTab(song) || !from || !to || from.minor !== to.minor || from.tonic === to.tonic) return song

  const move = (name: string) => {
    const chord = parseChordName(name)
    if (!chord) return name
    const interval = mod12(chord.root - from.tonic)
    const root = spell(to.name, to.tonic, interval)
    if (chord.bass === undefined) return root + chord.quality
    const bass = spell(root, mod12(to.tonic + interval), mod12(chord.bass - chord.root))
    return `${root}${chord.quality}/${bass}`
  }
  return {
    ...song,
    key: toKey,
    sections: song.sections.map((section) => ({
      ...section,
      lines: section.lines.map((line) => ({
        ...line,
        chords: line.chords.map((chord) => ({ ...chord, name: move(chord.name) })),
      })),
    })),
  }
}
