import { useRef, useState } from 'react'
import { settled, toSong, type Draft } from '../songs/draft'
import type { Song } from '../songs/types'

export type Autosave = {
  /** What to tell the player. */
  message: string
  failed: boolean
  /** Missing while there is nothing to undo. */
  undo?: () => void
}

/**
 * Saves a song that already exists each time it is changed, so nobody has to
 * remember to. `change` takes the place of `onDraft`.
 */
export function useAutosave(
  draft: Draft,
  onDraft: (draft: Draft) => void,
  onSave: (song: Song) => Promise<void>,
  editing: string | undefined,
): { change: (draft: Draft) => void; autosave?: Autosave; undone: number } {
  const [first] = useState(draft)
  const songOf = (draft: Draft) => toSong(settled(draft), Math.round(draft.bpm ?? 0), editing!)
  const [last, setLast] = useState(() => (editing ? JSON.stringify(songOf(draft)) : ''))
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'failed' | 'title' | 'lines'>('')
  const [undone, setUndone] = useState(0)
  const saves = useRef(0)
  if (!editing) return { change: onDraft, undone }

  const change = (next: Draft) => {
    onDraft(next)
    const song = songOf(next)
    // These would leave a song nobody can find or play. The last good one stays.
    if (!song.title || !song.sections.length) {
      // Nor may a save still under way take this message away.
      saves.current++
      return setState(song.title ? 'lines' : 'title')
    }
    const json = JSON.stringify(song)
    if (json === last) return setState((state) => (state === 'title' || state === 'lines' ? 'saved' : state))
    setLast(json)
    // Only the newest save may say that everything is safe.
    const save = ++saves.current
    const tell = (state: 'saved' | 'failed') => save === saves.current && setState(state)
    setState('saving')
    onSave(song).then(
      () => tell('saved'),
      () => tell('failed'),
    )
  }
  const messages = {
    '': 'Changes are saved as you make them.',
    saving: 'Saving…',
    saved: 'All changes saved.',
    failed: "We couldn't save this song. Your browser may be in private mode, or out of space.",
    title: 'Give the song a title to save your changes.',
    lines: 'A song needs at least one line to save your changes.',
  }
  const stuck = state === 'failed' || state === 'title' || state === 'lines'
  const changed = state !== '' && (stuck || last !== JSON.stringify(songOf(first)))
  return {
    change,
    undone,
    autosave: {
      message: messages[state],
      failed: stuck,
      ...(changed && {
        undo: () => {
          setUndone(undone + 1)
          change(first)
        },
      }),
    },
  }
}
