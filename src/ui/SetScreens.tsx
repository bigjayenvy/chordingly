import { useEffect, useState } from 'react'
import { addRecent, loadHighlight, loadListening, loadPreferences, loadTabs, loadView, type SongPreferences, type View } from '../player/preferences'
import { canPlayTogether, canShare, songRef } from '../group/useGroup'
import { readySong, setLength, type ReadySong, type SetList } from '../songs/sets'
import { countSong } from '../published/count'
import type { Song } from '../songs/types'
import { Player } from './Player'
import { NextUp, PickSongs, SetPage, SetSongPage } from './SetList'
import { PlayTogether } from './Together'
import { goTo, replaceWith, type SetRoute } from './useRoute'
import type { Sets } from './useSets'

type Props = { route: SetRoute; sets: Sets; set: SetList; songs: Song[]
  /** Whether the player added this song, and may change it. */
  isOwn: (id: string) => boolean
  onBars: (id: string, line: number, bars: number) => void
}

export function SetScreens({ route, sets, set, songs, isOwn, onBars }: Props) {
  // Playing began from the set's own page, so leaving can go back to it,
  // past the page with the link if that was used.
  const [running, setRunning] = useState(false)
  const [steps, setSteps] = useState(1)
  // The song to start by itself. After a reload the player waits for Play.
  const [started, setStarted] = useState<string>()
  const own = useOwnPreferences(set, route.step)
  if (!own) return null

  const ready = set.songs.flatMap((place) => {
    const song = songs.find((s) => s.id === place.songId)
    return song ? readySong(place, song, own.preferences[song.id] ?? {}) : []
  })
  const index = 'songId' in route ? ready.findIndex(({ song }) => song.id === route.songId) : -1

  const leave = () => {
    if (running) history.go(-steps)
    else replaceWith({ screen: 'set', setId: set.id, step: 'list' })
    setRunning(false)
    setStarted(undefined)
  }
  const play = (at: number, first = false) => {
    const songId = ready[at]!.song.id
    setStarted(songId)
    const to: SetRoute = { screen: 'set', setId: set.id, step: 'play', songId }
    // The whole set is one step back from the set's page, however many songs.
    if (first) goTo(to)
    else replaceWith(to)
  }

  const startFrom = (stepsBack: number) => {
    setRunning(true)
    setSteps(stepsBack)
    play(0, true)
  }

  if (route.step === 'together' && canPlayTogether && ready[0]) {
    const { song, key, bpm } = ready[0]
    return (
      <PlayTogether
        about={`${set.name}. ${setLength(ready)}`}
        first={{ song, shared: canShare(song) ? { stage: 'waiting', ...songRef(song, key, bpm) } : { stage: 'private' } }}
        notShared={ready.filter((item) => !canShare(item.song)).length}
        onStart={() => startFrom(2)}
      />
    )
  }
  if (route.step === 'songs') return <PickSongs sets={sets} set={set} songs={songs} />
  if (route.step === 'song' && index >= 0) return <SetSongPage {...{ sets, set, ready, index }} />
  if (route.step === 'end' || (route.step === 'next' && index >= 0)) {
    const at = route.step === 'end' ? ready.length : index
    return <NextUp set={set} ready={ready} index={at} onPlay={() => play(at)} onLeave={leave} />
  }
  if (route.step === 'play' && index >= 0) {
    const next = ready[index + 1]
    return (
      <SetPlayer
        key={route.songId}
        item={ready[index]!}
        view={own.view}
        listen={own.listen}
        tabs={own.tabs}
        highlight={own.highlight}
        playNow={started === route.songId}
        // A line is as long in every set, as it belongs to the song.
        onBars={isOwn(route.songId) ? (line, bars) => onBars(route.songId, line, bars) : undefined}
        onNext={() =>
          replaceWith(
            next
              ? { screen: 'set', setId: set.id, step: 'next', songId: next.song.id }
              : { screen: 'set', setId: set.id, step: 'end' },
          )
        }
        onStop={leave}
      />
    )
  }
  return (
    <SetPage
      {...{ sets, set, ready }}
      onStart={() => startFrom(1)}
    />
  )
}

function SetPlayer({ item, view, listen, tabs, highlight, ...rest }: {
  item: ReadySong
  view: View
  listen: boolean
  tabs: boolean
  highlight: boolean
  playNow: boolean
  onBars?: (line: number, bars: number) => void
  onNext: () => void
  onStop: () => void
}) {
  // Held as it was at the start: a longer line must not begin the song again.
  const [{ song, key, bpm }] = useState(item)
  const [saved] = useState({ view, key, bpm, listen, tabs, highlight })
  return <Player song={song} saved={saved} onPlayed={() => {
    countSong(song.id, 'play')
    void addRecent(song.id)
  }} {...rest} />
}

/** The key and tempo each song has outside this set, and the chosen view. */
function useOwnPreferences(set: SetList, step: SetRoute['step']) {
  const [own, setOwn] = useState<{ view: View; listen: boolean; tabs: boolean; highlight: boolean; preferences: Record<string, SongPreferences> }>()
  const ids = set.songs.map((s) => s.songId).join(' ')
  useEffect(() => {
    let current = true
    const songIds = ids ? ids.split(' ') : []
    void Promise.all([loadView(), loadListening(), loadTabs(), loadHighlight(), Promise.all(songIds.map(loadPreferences))]).then(([view, listen, tabs, highlight, all]) => {
      const preferences = Object.fromEntries(songIds.map((id, i) => [id, all[i]!]))
      if (current) setOwn({ view, listen, tabs, highlight, preferences })
    })
    return () => {
      current = false
    }
  }, [ids, step])
  return own
}
