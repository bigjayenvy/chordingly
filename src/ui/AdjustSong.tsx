import { useState } from 'react'
import { songKeys } from '../chords/names'
import { saveKey, saveTempo, type SongPreferences } from '../player/preferences'
import { BPM_STEP, MAX_BPM, MIN_BPM } from '../player/transport'
import type { Song } from '../songs/types'
import { Choice, StepPage } from './AddSong'
import { SlowerFaster } from './SlowerFaster'
import { goTo } from './useRoute'

/** For a song that isn't the player's own: how it plays for them. */
export function AdjustSong({ song, saved }: { song: Song; saved: SongPreferences }) {
  const keys = songKeys(song)
  const [key, setKey] = useState(saved.key && keys.includes(saved.key) ? saved.key : song.key)
  const [bpm, setBpm] = useState(saved.bpm ?? song.bpm)
  const change = (next: number) => {
    const kept = Math.min(MAX_BPM, Math.max(MIN_BPM, next))
    setBpm(kept)
    void saveTempo(song.id, kept)
  }
  const back = () => goTo({ screen: 'song', id: song.id })
  return (
    <StepPage title={song.title} screen="Edit" intro="Changes here are only for you. The song stays as it is for everyone else." back={back}>
      {keys.length > 0 && (
        <Choice
          name="Key"
          value={key ?? ''}
          onChange={(next) => {
            setKey(next)
            void saveKey(song.id, next)
          }}
        >
          {keys.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </Choice>
      )}
      <div role="group" aria-label="Tempo">
        <p className="label" role="status">
          {Math.round(bpm)} BPM
        </p>
        <SlowerFaster onSlower={() => change(bpm - BPM_STEP)} onFaster={() => change(bpm + BPM_STEP)} />
      </div>
      <button type="button" className="button main label" onClick={back}>
        Done
      </button>
    </StepPage>
  )
}
