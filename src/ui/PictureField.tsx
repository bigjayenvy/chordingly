import { useState } from 'react'
import { readSongPicture } from '../songs/readPicture'
import type { Song } from '../songs/types'
import { Problem } from './AddSong'
import { Cover } from './Cover'
import { Icon } from './Icon'

/** A picture for a song. Without one the app draws something. */
export function PictureField({ song, onPicture }: { song: Pick<Song, 'title' | 'originalArtist' | 'composer' | 'picture'>; onPicture: (picture?: string) => void }) {
  const [problem, setProblem] = useState('')
  return (
    <div>
      <div className="picture-field">
        <Cover song={{ id: '', ...song }} />
        <div>
          <p className="label">Picture</p>
          <p className="small muted">{song.picture ? 'It stays with the song, on your devices.' : 'This one is drawn for you. You can add your own.'}</p>
          <div className="controls-main">
            <label className="button label file">
              <Icon name="camera" /> {song.picture ? 'Change picture' : 'Add a picture'}
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  // So the same one can be chosen again.
                  event.target.value = ''
                  if (!file) return
                  setProblem('')
                  readSongPicture(file).then(onPicture, () => setProblem("We can't read that picture. Try another one, such as a JPEG or PNG."))
                }}
              />
            </label>
            {song.picture && (
              <button type="button" className="button label" aria-label="Remove picture" onClick={() => onPicture(undefined)}>
                <Icon name="delete" /> Remove
              </button>
            )}
          </div>
        </div>
      </div>
      <Problem>{problem}</Problem>
    </div>
  )
}
