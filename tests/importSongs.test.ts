import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { readFiles, readSongs, splitSongs } from '../src/songs/importSongs'

const titles = (text: string, name = 'songs.txt') => readSongs([{ name, text }], []).songs.map(({ song }) => song.title)

/** A zip with these files, as Notion makes them. */
function zip(files: Record<string, string | Uint8Array>) {
  const parts: Buffer[] = []
  const list: Buffer[] = []
  let at = 0
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content as string)
    const packed = deflateRawSync(data)
    const title = Buffer.from(name)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(8, 8)
    head.writeUInt16LE(title.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(packed.length, 20)
    entry.writeUInt32LE(data.length, 24)
    entry.writeUInt16LE(title.length, 28)
    entry.writeUInt32LE(at, 42)
    parts.push(head, title, packed)
    list.push(entry, title)
    at += 30 + title.length + packed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(at, 16)
  return new Uint8Array(Buffer.concat([...parts, ...list, end]))
}

describe('many songs in one text', () => {
  const two = 'My songbook\n\nTitle: Paper Boats\nArtist: The Lanterns\nTempo: 84\n\n[Verse]\nG            D\nLanterns on the water\n\nTitle: Small Fires\n\nAm      F\nSparks are climbing\n'
  it('starts a song at each title, and leaves out what stands above', () => {
    const { songs } = readSongs([{ name: 'songs.txt', text: two }], [])
    expect(songs.map(({ song }) => [song.title, song.originalArtist, song.bpm, song.noTempo])).toEqual([
      ['Paper Boats', 'The Lanterns', 84, undefined],
      ['Small Fires', undefined, 90, true],
    ])
    expect(songs[0]!.song.sections[0]!.lines[0]).toMatchObject({ lyric: 'Lanterns on the water', chords: [{ name: 'G', at: 0 }, { name: 'D', at: 13 }] })
  })
  it('knows ChordPro, bold titles, headings and lines across the page', () => {
    expect(titles('{title: One}\n[G]La\n{title: Two}\n[D]La')).toEqual(['One', 'Two'])
    expect(titles('{title: One}\n[G]La\n{new_song}\n{title: Two}\n[D]La')).toEqual(['One', 'Two'])
    expect(titles('**Title:** One\n[G]La\n**Title:** Two\n[D]La')).toEqual(['One', 'Two'])
    expect(titles('# One\n\n[G]La\n\n# **Two**\n\n[D]La', 'Songbook.md')).toEqual(['One', 'Two'])
    expect(splitSongs('One\n\n[G]La\n-----\nTwo\n\n[D]La')).toHaveLength(2)
    // A line under a title divides nothing.
    expect(splitSongs('One\n-----\n[G]La')).toHaveLength(1)
  })
  it('reads what stands above the song, however its chords are written', () => {
    for (const song of ['[G]Lanterns on the [D]water', 'G            D\nLanterns on the water']) {
      const [found] = readSongs([{ name: 'a.txt', text: `Title: One\nArtist: The Lanterns\nWritten by: Sam\nKey: G\nCapo: 2nd fret\nTempo: 84 BPM\n\n${song}` }], []).songs
      expect(found!.song).toMatchObject({ title: 'One', originalArtist: 'The Lanterns', composer: 'Sam', key: 'G', capo: 2, bpm: 84 })
      expect(found!.song.sections.flatMap(({ lines }) => lines).map(({ lyric }) => lyric)).toEqual(['Lanterns on the water'])
    }
  })
  it('leaves texts without chords out, and says which', () => {
    const { songs, empty } = readSongs([{ name: 'To do.txt', text: 'Buy strings' }], [])
    expect(songs).toEqual([])
    expect(empty).toEqual(['To do'])
  })
  it('marks what is here already, or twice in the texts', () => {
    const first = readSongs([{ name: 'a', text: two }], []).songs.map(({ song }) => song)
    const again = readSongs([{ name: 'a', text: `${two}\nTitle: New\n[G]La\nTitle: new\n[G]La` }], first)
    expect(again.songs.map(({ known }) => known)).toEqual([true, true, false, true])
  })
})

it('reads a page from Notion, named after its file', () => {
  const text = 'G\\#m7    A\nSailing out\n'
  const [found] = readSongs([{ name: `Songs/Far Shore ${'0a'.repeat(16)}.md`, text }], []).songs
  expect(found!.song.title).toBe('Far Shore')
  expect(found!.song.sections[0]!.lines[0]!.chords.map(({ name }) => name)).toEqual(['G#m7', 'A'])
})

it('opens zips, also in each other, and says what it cannot read', async () => {
  const inner = zip({ 'Songs/One.md': '# One\n[G]La', 'Songs/list.csv': 'a,b' })
  const files = [
    new File([zip({ 'Part-1.zip': inner })], 'Export.zip'),
    new File([zip({ 'word/document.xml': '<x/>' })], 'Songs.docx'),
    new File([new Uint8Array([0xff, 0xfe, 0x5b, 0, 0x47, 0, 0x5d, 0, 0x4c, 0])], 'old.txt'),
    new File(['PK\u0003\u0004 broken'], 'broken.zip'),
  ]
  const { sources, unread } = await readFiles(files)
  expect(sources).toEqual([{ name: 'Songs/One.md', text: '# One\n[G]La' }, { name: 'old.txt', text: '[G]L' }])
  expect(unread).toEqual(['Songs.docx', 'broken.zip'])
})
