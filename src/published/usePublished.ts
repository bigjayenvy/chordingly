import { useEffect, useMemo, useRef, useState } from 'react'
import { hasAccounts } from '../account/useAccount'
import type { Song } from '../songs/types'
import { dropPublished, keepPublished } from '../storage/published'
import { readSetting, writeSetting } from '../storage/settings'
import { fetchList, fetchSong, isPublished } from './api'
import type { Listed } from './protocol'

const LIST = 'published-list'

export type Published = {
  /** What can be found, newest first. The last known list without a signal. */
  list: Listed[]
  /** The ones that are on this device. */
  songs: Song[]
  /** What happened when a song that isn't here yet was asked for. */
  missing: Record<string, 'gone' | 'unreachable'>
  refreshList: () => void
  /** Gets a song, or its newest version. */
  open: (id: string) => void
}

export function usePublished(initial: Song[]): Published {
  const [list, setList] = useState<Listed[]>([])
  const [songs, setSongs] = useState(initial)
  const [missing, setMissing] = useState<Published['missing']>({})
  const here = useRef(initial)
  /** The server has answered. Its list counts, also when it is empty. */
  const fresh = useRef(false)

  const actions = useMemo(() => {
    const show = (next: Song[]) => {
      here.current = next
      setSongs(next)
    }
    const open = (id: string) => {
      if (!hasAccounts || !isPublished(id)) return
      const old = here.current.find((song) => song.id === id || song.slug === id)
      fetchSong(id).then(
        (song) => {
          if (song === 'gone') {
            if (old) void dropPublished(old.id)
            show(here.current.filter((s) => s !== old))
            setMissing((m) => ({ ...m, [id]: 'gone' }))
          } else if (JSON.stringify(song) !== JSON.stringify(old)) {
            void keepPublished(song)
            show([...here.current.filter((s) => s.id !== song.id), song])
          }
        },
        () => !old && setMissing((m) => ({ ...m, [id]: 'unreachable' })),
      )
    }
    return {
      refreshList() {
        if (!hasAccounts) return
        fetchList().then(
          (next) => {
            fresh.current = true
            setList(next)
            // One that was taken back or taken down must go from here too.
            for (const { id } of here.current) if (!next.some((song) => song.id === id)) open(id)
            void writeSetting(LIST, next)
          },
          () => {},
        )
      },
      open,
    }
  }, [])

  useEffect(() => {
    if (!hasAccounts) return
    void readSetting(LIST).then((kept) => {
      if (Array.isArray(kept) && !fresh.current) setList(kept as Listed[])
    })
  }, [])

  return useMemo(() => ({ list, songs, missing, ...actions }), [list, songs, missing, actions])
}
