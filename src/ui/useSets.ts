import { useRef, useState } from 'react'
import type { SetList, SetSong } from '../songs/sets'
import { deleteSet, loadSets, saveSet } from '../storage/sets'

export type Sets = {
  all: SetList[]
  /** Something to tell the player when a change didn't reach the device. */
  problem: string
  /** Throws when it can't be saved. */
  create: (name: string, songs?: SetSong[]) => Promise<SetList>
  change: (id: string, change: (set: SetList) => SetList) => void
  /** Throws when it can't be deleted. */
  remove: (id: string) => Promise<void>
  /** For when a song is deleted. */
  dropSong: (songId: string) => void
  /** Shows sets that a sync has stored. */
  reload: () => Promise<void>
}

export function useSets(initial: SetList[]): Sets {
  const [all, setAll] = useState(initial)
  const [problem, setProblem] = useState('')
  const latest = useRef(initial)
  // One save after another, so an older one can't land last.
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  function show(next: SetList[]) {
    latest.current = next
    setAll(next)
  }

  function inTurn(work: () => Promise<void>) {
    const done = queue.current.then(work)
    queue.current = done.catch(() => {})
    return done
  }

  function change(id: string, apply: (set: SetList) => SetList) {
    const old = latest.current.find((set) => set.id === id)
    if (!old) return
    const changed = apply(old)
    if (changed === old) return
    show(latest.current.map((set) => (set.id === id ? changed : set)))
    inTurn(() => saveSet(changed)).then(
      () => setProblem(''),
      () => setProblem("We couldn't save that change. Your browser may be in private mode, or out of space."),
    )
  }

  return {
    all,
    problem,
    change,
    async create(name, songs = []) {
      const set = { id: `set-${crypto.randomUUID()}`, name: name.trim(), songs }
      await inTurn(() => saveSet(set))
      show([...latest.current, set])
      return set
    },
    async remove(id) {
      await inTurn(() => deleteSet(id))
      show(latest.current.filter((set) => set.id !== id))
    },
    reload: () => inTurn(async () => show(await loadSets())),
    dropSong(songId) {
      for (const { id, songs } of latest.current) {
        if (songs.some((s) => s.songId === songId)) {
          change(id, (set) => ({ ...set, songs: set.songs.filter((s) => s.songId !== songId) }))
        }
      }
    },
  }
}
