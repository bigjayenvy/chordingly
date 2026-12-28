import { useEffect, useState } from 'react'
import { addRecent, loadPreferences, loadRecent, type SongPreferences } from './player/preferences'
import { saveOwnSong } from './storage/songs'
import { EMPTY_DRAFT } from './songs/draft'
import { demoSong, librarySongs } from './songs/library'
import type { Song } from './songs/types'
import { applyTheme, saveTheme, type Theme } from './theme/theme'
import { AddSong } from './ui/AddSong'
import { Home } from './ui/Home'
import { Player } from './ui/Player'
import { SongReady } from './ui/SongReady'
import { address, goTo, replaceWith, useRoute, type Route } from './ui/useRoute'

export function App({ initialTheme, initialSongs }: { initialTheme: Theme; initialSongs: Song[] }) {
  const [theme, setTheme] = useState(initialTheme)
  const [ownSongs, setOwnSongs] = useState(initialSongs)
  // The song being added. Kept here so leaving to look something up loses nothing.
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  // Kept here so the search is still there after looking at a song.
  const [query, setQuery] = useState('')
  // The song started from inside the app. Then Stop can go back, and the
  // player may start by itself. After a reload it waits for Play.
  const [started, setStarted] = useState<string>()
  const route = useRoute()
  const songs = [...ownSongs, ...librarySongs, demoSong]
  const song = 'id' in route ? songs.find((s) => s.id === route.id) : undefined
  const recent = useRecent(!song)

  // A new screen starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [address(route)])

  async function saveSong(added: Song) {
    await saveOwnSong(added)
    await addRecent(added.id)
    setOwnSongs((own) => [...own, added])
  }

  function changeTheme(next: Theme) {
    setTheme(next)
    applyTheme(next)
    void saveTheme(next)
  }

  if (song) {
    return (
      <SongScreens
        key={song.id}
        song={song}
        screen={route.screen}
        started={started === song.id}
        onStart={(yes) => setStarted(yes ? song.id : undefined)}
      />
    )
  }
  if (route.screen === 'add') {
    return <AddSong step={route.step} draft={draft} onDraft={setDraft} onSave={saveSong} />
  }
  if (!recent) return null
  return (
    <Home
      songs={songs}
      library={librarySongs.concat([...ownSongs].sort(byTitle))}
      recent={recent.flatMap((id) => songs.find((s) => s.id === id) ?? [])}
      demo={demoSong}
      query={query}
      onQuery={setQuery}
      onDemo={() => setStarted(demoSong.id)}
      theme={theme}
      onTheme={changeTheme}
    />
  )
}

const byTitle = (a: Song, b: Song) => a.title.localeCompare(b.title)

/** Reads the recent songs each time Home is about to show. */
function useRecent(show: boolean) {
  const [recent, setRecent] = useState<string[]>()
  useEffect(() => {
    if (!show) return setRecent(undefined)
    let current = true
    void loadRecent().then((ids) => {
      if (current) setRecent(ids)
    })
    return () => {
      current = false
    }
  }, [show])
  return recent
}

/** Song ready and the player, which share the song's saved key, tempo and view. */
function SongScreens(props: {
  song: Song
  screen: Route['screen']
  started: boolean
  onStart: (started: boolean) => void
}) {
  const { song, screen, started, onStart } = props
  const [saved, setSaved] = useState<{ screen: Route['screen']; preferences: SongPreferences }>()

  useEffect(() => {
    let current = true
    void loadPreferences(song.id).then((preferences) => {
      if (current) setSaved({ screen, preferences })
    })
    return () => {
      current = false
    }
  }, [song.id, screen])

  // Wait for this screen's own read, so a new key or tempo always shows.
  if (saved?.screen !== screen) return null

  if (screen === 'play') {
    return (
      <Player
        song={song}
        saved={saved.preferences}
        playNow={started}
        onPlayed={() => void addRecent(song.id)}
        onStop={() => {
          if (started) history.back()
          else replaceWith({ screen: 'song', id: song.id })
          onStart(false)
        }}
      />
    )
  }
  return (
    <SongReady
      song={song}
      saved={saved.preferences}
      onPlay={() => {
        onStart(true)
        goTo({ screen: 'play', id: song.id })
      }}
      onBack={() => goTo({ screen: 'home' })}
    />
  )
}
