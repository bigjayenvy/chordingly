import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  addRecent,
  clearKey,
  clearPlays,
  clearTempo,
  loadPreferences,
  loadRecent,
  removeRecent,
  type Played,
  type SongPreferences,
} from './player/preferences'
import { isPublished } from './published/api'
import { showLegal } from './legal/legal'
import { LegalText } from './ui/Legal'
import { PremiumPage } from './ui/Premium'
import { transposeSong } from './chords/names'
import { useNewVersion } from './ui/useNewVersion'
import { saveStar } from './songs/stars'
import { useStars } from './ui/SongCards'
import { SongsPage } from './ui/SongsPage'
import { useProfile } from './account/useProfile'
import { SetsPage } from './ui/SetsPage'
import { usePublished } from './published/usePublished'
import { OpeningSong, PublishSong } from './ui/Publish'
import { ReviewSong, ReviewSongs, type Reviewed } from './ui/Review'
import { AccountContext, hasAccounts, useAccountState } from './account/useAccount'
import type { Proof } from './account/signIn'
import { deleteOwnSong, loadOwnSongs, saveOwnSong } from './storage/songs'
import { draftOf, draftTitle, type Draft } from './songs/draft'
import { demoSong, librarySongs } from './songs/library'
import { canPlayTogether, canShare, songRef, useGroup } from './group/useGroup'
import { describe, readySong, type SetList } from './songs/sets'
import type { Song } from './songs/types'
import { applyTheme, saveTheme, type Theme } from './theme/theme'
import type { Unfinished } from './storage/unfinished'
import { AddSong } from './ui/AddSong'
import { ImportSongs } from './ui/ImportSongs'
import { useUnfinished } from './ui/useUnfinished'
import { Home } from './ui/Home'
import { Player } from './ui/Player'
import { AddToSet, NewSet } from './ui/SetList'
import { SetScreens } from './ui/SetScreens'
import { SongReady, type OwnSongActions } from './ui/SongReady'
import { ArtistScreen, MyArtistPage } from './ui/Artist'
import { PosterPage, StoryPage } from './ui/Pictures'
import { asOwn } from './published/api'
import { countSong } from './published/count'
import { NumbersPage } from './ui/NumbersPage'
import { NeedsAccount } from './ui/NeedsAccount'
import { JoinGroup, PlayTogether } from './ui/Together'
import { lookupKey } from './songs/lookup'
import { withBars } from './songs/bars'
import { useMyPublished } from './published/useMyPublished'
import { useCheckSongs } from './ui/useCheckSongs'
import { UnlockRequest } from './ui/UnlockRequest'
import { AccountScreen, KEY_WAITING } from './ui/AccountScreen'
import { useSets } from './ui/useSets'
import { ownSlugs, songSlug } from './songs/slug'
import { address, goTo, nameSongs, replaceWith, useRoute, type Route, type SongsList } from './ui/useRoute'

type AppProps = {
  initialTheme: Theme
  initialSongs: Song[]
  initialSets: SetList[]
  initialPublished: Song[]
  /** A song that was being added when the app was closed. */
  initialUnfinished: Unfinished
  /** What Google said, just after signing in. */
  proof: Proof | false | undefined
}

export function App({ proof, ...props }: AppProps) {
  // Counts the syncs, and files opened, that changed something here.
  const [synced, setSynced] = useState(0)
  const changed = useCallback(() => setSynced((n) => n + 1), [])
  const account = useAccountState(proof, changed)
  return (
    <AccountContext value={account}>
      <Screens {...props} synced={synced} onRestored={changed} />
      <AskedToUnlock />
    </AccountContext>
  )
}

/** Nothing may cover a song that is being played. */
function AskedToUnlock() {
  const route = useRoute()
  const { session } = useGroup()
  const playing = route.screen === 'play' || (route.screen === 'set' && (route.step === 'play' || route.step === 'next')) || session
  return hasAccounts && !playing && <UnlockRequest />
}

function Screens({ initialTheme, initialSongs, initialSets, initialPublished, initialUnfinished, synced, onRestored }: Omit<AppProps, 'proof'> & {
  synced: number
  onRestored: () => void
}) {
  const [theme, setTheme] = useState(initialTheme)
  const [ownSongs, setOwnSongs] = useState(initialSongs)
  const sets = useSets(initialSets)
  const published = usePublished(initialPublished)
  const showSynced = useEffectEvent(() => {
    void loadOwnSongs().then(setOwnSongs)
    void sets.reload()
  })
  useEffect(() => {
    if (synced) showSynced()
  }, [synced])
  const [edit, setEdit] = useState<{ id: string; draft: Draft }>()
  // A song someone sent in, with what the approver changed. Nothing is sent until it is approved.
  const [reviewed, setReviewed] = useState<Reviewed>()
  // Kept here so the search is still there after looking at a song.
  const [query, setQuery] = useState('')
  // The song started from inside the app. Then Stop can go back, and the
  // player may start by itself. After a reload it waits for Play.
  const [started, setStarted] = useState<string>()
  const asked = useRoute()
  const unfinished = useUnfinished(initialUnfinished, asked)
  const songs = [...ownSongs, ...librarySongs, demoSong, ...published.songs]
  // Songs go by a name in their addresses, and by their ids everywhere else.
  const named = useMemo(() => {
    const names = ownSlugs(ownSongs)
    for (const song of [...librarySongs, demoSong]) names.set(song.id, songSlug(song, 'pub'))
    for (const song of [...published.list, ...published.songs]) if (song.slug) names.set(song.id, song.slug)
    return names
  }, [ownSongs, published.list, published.songs])
  nameSongs(named)
  // A song can get another title or artist while its page is open, so remember which one an address meant.
  const meant = useRef<{ name: string; id: string }>(undefined)
  let route = asked
  if (asked.screen === 'song') {
    const found = songs.find((s) => s.id === asked.id || named.get(s.id) === asked.id)?.id
    if (found) meant.current = { name: asked.id, id: found }
    route = { screen: 'song', id: found ?? (meant.current?.name === asked.id ? meant.current.id : asked.id) }
  }
  const songId = 'id' in route && route.screen !== 'review' ? route.id : undefined
  const song = songs.find((s) => s.id === songId)
  const set = route.screen === 'set' ? sets.all.find((s) => s.id === route.setId) : undefined
  // A song by a player that isn't on this device yet.
  const opening = songId && !song && reviewed?.id !== songId && hasAccounts && isPublished(songId) ? songId : undefined
  // An address for something that is gone also shows Home.
  const atHome = !song && !set && !opening && !['add', 'new-set', 'join', 'account', 'sets', 'songs', 'review', 'premium', 'artist', 'my-artist', 'story', 'poster', 'numbers', 'import', ...(showLegal ? ['terms', 'privacy'] : []), 'unlock'].includes(route.screen)
  const played = useRecent(atHome || route.screen === 'account' || route.screen === 'songs')
  const stars = useStars(synced)
  const { profile, save } = useProfile(synced)
  const { session } = useGroup()
  useNewVersion(atHome && !query && !session)

  // An older link, or one from before the title changed, moves to the right address.
  const right = route.screen === 'song' && song ? address(route) : undefined
  useEffect(() => {
    if (right && location.pathname !== right) replaceWith({ screen: 'song', id: song!.id })
  }, [right])
  // Two songs with one name are told apart by when they were added.
  const undated = ownSongs.find((s) => !s.addedAt && !named.has(s.id))
  useEffect(() => {
    if (undated) void saveChecked({ ...undated, addedAt: Date.now() }).catch(() => {})
  }, [undated])

  const { refreshList, open } = published
  useEffect(() => {
    if (atHome) refreshList()
  }, [atHome, refreshList])
  // To its writer a published song is one song: their own copy, when it is here.
  const myPublished = useMyPublished(atHome ? 'home' : route.screen === 'song' ? route.id : '')
  const twice = new Set(ownSongs.flatMap((s) => myPublished[s.id] ?? []))
  // Its newest version, but never while it is being played.
  const looking = route.screen === 'song' ? route.id : opening
  useEffect(() => {
    if (looking) open(looking)
  }, [looking, open])
  // Sets made on another device may hold songs this one doesn't have yet.
  const inSets = sets.all.flatMap((s) => s.songs).map((s) => s.songId).filter(isPublished).join(' ')
  const openMissing = useEffectEvent(() => {
    for (const id of new Set(inSets.split(' '))) if (id && !published.songs.some((s) => s.id === id)) open(id)
  })
  useEffect(() => openMissing(), [inSets])

  // A new screen starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [address(route)])

  async function saveSong(song: Song) {
    const added: Song = { ...song, slug: undefined, addedAt: song.addedAt ?? Date.now() }
    await saveOwnSong(added)
    await addRecent(added.id)
    setOwnSongs((own) => [...own.filter((s) => s.id !== added.id), added])
  }

  /** The same id as on the player's other devices, so it stays one song. */
  async function editHere(published: Song, source: string) {
    const copy = await asOwn(published, source)
    await saveSong(copy)
    setEdit({ id: source, draft: draftOf(copy, copy.bpm) })
    goTo({ screen: 'edit', id: source, step: 'check' })
  }

  async function saveChanges(song: Song) {
    // The steps of editing know nothing of these.
    const { addedAt, listen, noTempo, bpm } = ownSongs.find((s) => s.id === song.id) ?? {}
    const changed: Song = { ...song, slug: undefined, addedAt, listen: song.listen ?? listen, ...(noTempo && bpm === song.bpm && { noTempo }) }
    await saveOwnSong(changed)
    // The tempo just chosen wins over one set while playing.
    await clearTempo(changed.id)
    await clearKey(changed.id)
    setOwnSongs((own) => own.map((s) => (s.id === changed.id ? changed : s)))
  }

  /** Once a song was looked up, with its artist and composer put right. */
  async function saveChecked(checked: Song) {
    setEdit((edit) => (edit?.id === checked.id ? undefined : edit))
    await saveOwnSong(checked)
    setOwnSongs((own) => own.map((s) => (s.id === checked.id ? checked : s)))
  }
  const busyWithSong = ['play', 'add', 'import', 'edit', 'set', 'together', 'publish'].includes(route.screen) || session !== undefined
  useCheckSongs(ownSongs, !busyWithSong, saveChecked)

  /** From the player: how long one line of the player's own song lasts. */
  async function changeBars(id: string, line: number, bars: number) {
    const mine = ownSongs.find((s) => s.id === id)
    if (!mine) return
    const changed = withBars(mine, line, bars)
    // What was being edited has the old bars, so start from the song again.
    setEdit(undefined)
    setOwnSongs((own) => own.map((s) => (s.id === id ? changed : s)))
    // Without room to save, it still counts until the app is closed.
    await saveOwnSong(changed).catch(() => {})
  }

  async function deleteSong(id: string, stay = false) {
    await deleteOwnSong(id)
    await Promise.all([removeRecent(id), clearTempo(id), clearKey(id), clearPlays(id), saveStar(id, false)])
    if (!stay) replaceWith({ screen: 'home' })
    setOwnSongs((own) => own.filter((s) => s.id !== id))
    sets.dropSong(id)
  }

  function changeTheme(next: Theme) {
    setTheme(next)
    applyTheme(next)
    void saveTheme(next)
  }

  const lists: Record<SongsList, Song[]> = {
    recent: (played ?? []).flatMap(({ id }) => songs.find((s) => s.id === id) ?? []),
    starred: songs.filter((s) => stars.stars?.has(s.id)).sort(byTitle),
    own: [...ownSongs].sort(byTitle),
  }

  if (route.screen === 'edit' && reviewed?.id === route.id) {
    const { id, song } = reviewed
    // What the writer typed stands, so it isn't looked up again.
    const checked = { ...song, lookedUp: lookupKey(song.title, song.originalArtist ?? '') }
    return (
      <AddSong
        key={id}
        step={route.step}
        editing={id}
        after={{ screen: 'review', id }}
        draft={edit?.id === id ? edit.draft : draftOf(checked, song.bpm)}
        onDraft={(draft) => setEdit({ id, draft })}
        onSave={async (song) => setReviewed({ ...reviewed, song, changed: true })}
        onSaved={() => setEdit(undefined)}
      />
    )
  }
  if (route.screen === 'edit' && song && ownSongs.includes(song)) {
    return (
      <AddSong
        key={song.id}
        step={route.step}
        editing={song.id}
        // After a reload the changes are gone, so start from the saved song.
        draft={edit?.id === song.id ? edit.draft : draftOf(song, song.bpm)}
        onDraft={(draft) => setEdit({ id: song.id, draft })}
        onSave={saveChanges}
        onSaved={() => setEdit(undefined)}
      />
    )
  }
  if (route.screen === 'set' && set) {
    return <SetScreens key={set.id} route={route} sets={sets} set={set} songs={[...ownSongs].sort(byTitle).concat(librarySongs, demoSong, published.songs)}
        isOwn={(id) => ownSongs.some((s) => s.id === id)}
        onBars={(id, line, bars) => void changeBars(id, line, bars)}
      />
  }
  if (route.screen === 'unlock') return <Unlock code={route.code} />
  if (opening) return <OpeningSong state={published.missing[opening]} onAgain={() => open(opening)} />
  if (route.screen === 'review' && route.id) {
    return (
      <ReviewSong
        key={route.id}
        id={route.id}
        reviewed={reviewed}
        onEdit={(song) => {
          setReviewed(song)
          setEdit(undefined)
          goTo({ screen: 'edit', id: song.id, step: 'check' })
        }}
        onForget={() => setReviewed(undefined)}
      />
    )
  }
  if (route.screen === 'review') return <ReviewSongs />
  if ((route.screen === 'terms' || route.screen === 'privacy') && showLegal) return <LegalText page={route.screen} />
  if (route.screen === 'premium') return <PremiumPage />
  if (route.screen === 'artist') return <ArtistScreen key={route.slug} slug={route.slug} />
  if (route.screen === 'numbers' && hasAccounts) return <NumbersPage />
  if (route.screen === 'story') return <StoryPage key={route.id} id={route.id} />
  if (route.screen === 'poster') return <PosterPage key={route.slug} slug={route.slug} />
  if (route.screen === 'my-artist' && hasAccounts) return <MyArtistPage own={ownSongs} />
  if (route.screen === 'publish' && song && hasAccounts && ownSongs.includes(song)) return <PublishSong key={song.id} song={song} onListen={(listen) => saveChecked({ ...song, listen })} />
  if (route.screen === 'sets') return <SetsPage sets={sets.all} theme={theme} onTheme={changeTheme} />
  if (route.screen === 'songs') {
    if (!played || !stars.stars) return null
    return (
      <SongsPage
        list={route.list}
        songs={lists[route.list]}
        played={played}
        stars={stars}
        onPlay={setStarted}
        isOwn={(id) => ownSongs.some((s) => s.id === id)}
        onDelete={(id) => deleteSong(id, true)}
        sets={sets.all.length}
        theme={theme}
        onTheme={changeTheme}
        onRestored={onRestored}
      />
    )
  }
  if (route.screen === 'account') {
    if (!played) return null
    return (
      <AccountScreen
        signUp={route.signUp}
        profile={profile}
        onProfile={save}
        theme={theme}
        onTheme={changeTheme}
        sets={sets.all.length}
        songs={{ recent: lists.recent.length, starred: lists.starred.length, own: lists.own.length }}
        synced={synced}
        onRestored={onRestored}
      />
    )
  }
  if (route.screen === 'join') return <JoinGroup key={route.code} code={route.code} />
  if (route.screen === 'new-set') return <NeedsAccount why={FOR_SETS}><NewSet sets={sets} /></NeedsAccount>
  if (route.screen === 'add-to-set' && song) return <NeedsAccount why={FOR_SETS}><AddToSet sets={sets} song={song} /></NeedsAccount>
  if (song) {
    return (
      <SongScreens
        key={song.id}
        song={song}
        screen={route.screen}
        started={started === song.id}
        onStart={(yes) => setStarted(yes ? song.id : undefined)}
        everyones={myPublished[song.id]}
        onDevice={(id) => ownSongs.some((s) => s.id === id)}
        onEditHere={editHere}
        onTake={async (published, source) => saveChanges(await asOwn(published, source))}
        own={
          ownSongs.includes(song) && {
            onEdit: (bpm, key) => {
              // In the key it is played in now, if that was changed before.
              setEdit({ id: song.id, draft: draftOf(transposeSong(song, key), bpm) })
              goTo({ screen: 'edit', id: song.id, step: 'check' })
            },
            onBars: (line, bars) => void changeBars(song.id, line, bars),
            onTyped: (use) => {
              const { typed, ...rest } = song
              const names = { ...rest, ...(use && typed) }
              void saveChecked({ ...names, composer: names.composer || undefined, lookedUp: lookupKey(names.title, names.originalArtist ?? '') })
            },
            onTempo: () => void saveChecked({ ...song, noTempo: undefined }),
            onDelete: () => deleteSong(song.id),
          }
        }
      />
    )
  }
  if (route.screen === 'import') {
    return (
      <NeedsAccount why="It's free, and you need it to add songs.">
        <ImportSongs
          here={ownSongs}
          onAdd={async (song) => {
            const added: Song = { ...song, addedAt: Date.now() }
            await saveOwnSong(added)
            setOwnSongs((own) => [...own, added])
          }}
        />
      </NeedsAccount>
    )
  }
  if (route.screen === 'add') {
    return (
      <NeedsAccount why="It's free, and you need it to add songs.">
        <AddSong
          step={route.step}
          draft={unfinished.draft}
          onDraft={unfinished.setDraft}
          onSave={async (song) => {
            await saveSong(song)
            void unfinished.done()
          }}
          onSaved={unfinished.clear}
          onStartOver={unfinished.clear}
        />
      </NeedsAccount>
    )
  }
  if (!played) return null
  return (
    <Home
      songs={songs.filter((s) => !twice.has(s.id))}
      sets={sets.all.length}
      demo={demoSong}
      unfinished={unfinished.step && { title: draftTitle(unfinished.draft), step: unfinished.step }}
      published={published.list.filter((s) => !twice.has(s.id))}
      query={query}
      onQuery={setQuery}
      onPlay={setStarted}
      theme={theme}
      onTheme={changeTheme}
    />
  )
}

/** Puts a scanned recovery code aside, and takes it out of the address. */
function Unlock({ code }: { code: string }) {
  useEffect(() => {
    sessionStorage.setItem(KEY_WAITING, code)
    replaceWith({ screen: 'account' })
  }, [code])
  return null
}

const FOR_SETS = "It's free, and you need it to make set-lists."

const byTitle = (a: Song, b: Song) => a.title.localeCompare(b.title)

/** Reads the recent songs each time Home is about to show. */
function useRecent(show: boolean) {
  const [recent, setRecent] = useState<Played[]>()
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
  own: OwnSongActions | false
  /** The id of the copy everyone has, when this is the writer's own. */
  everyones?: string
  onDevice: (id: string) => boolean
  onEditHere: (published: Song, source: string) => Promise<void>
  /** Puts the published version in place of the writer's own. */
  onTake: (published: Song, source: string) => Promise<void>
}) {
  const { song, screen, started, onStart, own, everyones, onDevice, onEditHere, onTake } = props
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
        onPlayed={() => {
          countSong(song.id, 'play')
          void addRecent(song.id)
        }}
        onBars={own ? own.onBars : undefined}
        onStop={() => {
          if (started) history.back()
          else replaceWith({ screen: 'song', id: song.id })
          onStart(false)
        }}
      />
    )
  }
  const play = () => {
    onStart(true)
    goTo({ screen: 'play', id: song.id })
  }
  if (screen === 'together' && canPlayTogether && canShare(song)) {
    const ready = readySong({ songId: song.id }, song, saved.preferences)
    return (
      <PlayTogether
        about={`${song.title}. ${describe(ready)}`}
        first={{ song, shared: { stage: 'waiting', ...songRef(song, ready.key, ready.bpm) } }}
        onStart={play}
      />
    )
  }
  return (
    <SongReady
      song={song}
      saved={saved.preferences}
      own={own}
      everyones={everyones}
      onDevice={onDevice}
      onEditHere={onEditHere}
      onTake={onTake}
      onPlay={play}
      onBack={() => goTo({ screen: 'home' })}
    />
  )
}
