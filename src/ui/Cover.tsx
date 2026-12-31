import { useState } from 'react'
import { songPicture } from '../published/api'
import { asImage, markOf } from '../songs/picture'
import type { Song } from '../songs/types'

/** Which accent of the tokens is behind it, and which drawing is on it. */
const GROUNDS = ['pine', 'amber', 'coral', 'blue', 'violet'] as const

const DRAWINGS = [
  // A guitar
  <g key="guitar">
    <path className="line" d="M104 16 62 58M98 10l12 12" />
    <path className="lit" d="M66 50c-9-7-20-5-25 4-3 6-9 6-14 8-13 5-16 22-6 32s27 7 32-6c2-5 2-11 8-14 9-5 12-16 5-24z" />
    <circle className="dark" cx="45" cy="75" r="8" />
  </g>,
  // The song-line pattern
  <g key="lines">
    {[22, 54, 86].map((y, i) => (
      <g key={y} className={i === 1 ? 'lit' : 'dark'}>
        <circle cx={i === 1 ? 32 : 24} cy={y} r="5" />
        <circle cx={i === 1 ? 70 : 84} cy={y} r="5" />
        <rect x="18" y={y + 9} width={[74, 62, 84][i]} height="9" rx="4.500" />
      </g>
    ))}
  </g>,
  // A fire
  <g key="fire">
    <path className="lit" d="M62 18c3 18 26 27 26 52a28 28 0 0 1-56 0c0-11 6-19 12-25 1 8 5 11 9 11 5-11 2-25 9-38z" />
    <path className="line" d="M28 106l64-14M92 106 28 92" />
  </g>,
  // A record
  <g key="record">
    <circle className="dark" cx="60" cy="60" r="44" />
    <circle className="line" cx="60" cy="60" r="32" />
    <circle className="lit" cx="60" cy="60" r="16" />
    <circle className="dark" cx="60" cy="60" r="4" />
  </g>,
  // The sun over the sea
  <g key="sea">
    <circle className="lit" cx="76" cy="44" r="20" />
    <path className="dark" d="M0 70h120v50H0z" />
    <path className="line" d="M18 84h48M40 96h56M26 108h34" />
  </g>,
]

/** Artwork for a song without a picture. The same song always gets the same one. */
function Artwork({ title, by }: { title: string; by: string }) {
  const mark = parseInt(markOf(`${title.trim().toLowerCase()} ${by.trim().toLowerCase()}`), 16)
  return (
    <svg className="cover artwork" data-ground={GROUNDS[mark % GROUNDS.length]} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      {DRAWINGS[(mark >>> 8) % DRAWINGS.length]}
    </svg>
  )
}

type Props = { song: Pick<Song, 'id' | 'title' | 'originalArtist' | 'composer' | 'picture' | 'pictureMark'> }

/** The picture of a song. It adds nothing to the title beside it, so it isn't read out. */
export function Cover({ song }: Props) {
  const { id, picture, pictureMark, title, originalArtist, composer } = song
  const source = picture ? asImage(picture) : pictureMark && songPicture(id, pictureMark)
  // Without a signal a published song's picture may not be here.
  const [missing, setMissing] = useState<string>()
  if (!source || missing === source) return <Artwork title={title} by={originalArtist || composer || ''} />
  return <img className="cover" src={source} alt="" crossOrigin={picture ? undefined : 'anonymous'} onError={() => setMissing(source)} />
}
