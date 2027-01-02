import { DurableObject } from 'cloudflare:workers'
import { LONGEST_REASON, listed, type Listed, type MySongs, type ToReview } from '../../src/published/protocol'
import type { Song } from '../../src/songs/types'
import { PUBLISHED_ID, type Kind, type Numbers } from '../../src/published/protocol'
import type { Artist, ArtistPage, MyArtist } from '../../src/published/artist'
import { markOf } from '../../src/songs/picture'
import { artistSlug, INCLUDED, songSlug } from '../../src/songs/slug'
import { tellAdmin, type EmailEnv } from './email'

// The songs players chose to show to everyone. A song is seen by nobody but
// the reviewers until one of them approves it, and a changed song keeps its
// old version up until the new one is approved.

const MOST_FOR_ONE = 50
const MOST_WAITING_FOR_ONE = 10
const MOST_REPORTS = 20
const MOST_LISTED = 1000

type Row = {
  id: string
  owner: string
  source: string
  song: string | null
  waiting: string | null
  version: number
  refused: string | null
  listed: string | null
  shown_at: number
  /** 1 when the approver changed something before showing it. */
  edited: number
  /** The name in its address. It stays when the title changes, so links go on working. */
  slug: string | null
}

type ArtistRow = {
  id: string
  owner: string
  /** Given at the first approval. It stays when the name changes. */
  slug: string | null
  /** The last group they showed on their page. It may be over. */
  live: string | null
  page: string | null
  waiting: string | null
  version: number
  refused: string | null
}

type ShelfEnv = EmailEnv & { TEST_SUMMARY_AFTER?: string }
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10)
const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
type SignUps = Record<string, number>

/** What the list says about a song, with which picture it has. */
const inList = (song: Song): Listed => ({ ...listed(song), ...(song.picture && { pictureMark: markOf(song.picture) }) })

export class Shelf extends DurableObject<ShelfEnv> {
  #sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: ShelfEnv) {
    super(ctx, env)
    this.#sql.exec(`CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, source TEXT NOT NULL, song TEXT, waiting TEXT,
      version INTEGER NOT NULL, refused TEXT, listed TEXT, shown_at INTEGER NOT NULL DEFAULT 0, UNIQUE (owner, source))`)
    const columns = this.#sql.exec<{ name: string }>('SELECT name FROM pragma_table_info(?)', 'songs').toArray()
    if (!columns.some(({ name }) => name === 'edited')) this.#sql.exec('ALTER TABLE songs ADD COLUMN edited INTEGER NOT NULL DEFAULT 0')
    if (!columns.some(({ name }) => name === 'slug')) this.#sql.exec('ALTER TABLE songs ADD COLUMN slug TEXT')
    // Songs from before they had one.
    for (const row of this.#rows('song IS NOT NULL AND slug IS NULL ORDER BY shown_at')) {
      this.#sql.exec('UPDATE songs SET slug = ? WHERE id = ?', this.#newSlug(JSON.parse(row.song!) as Song, row.shown_at), row.id)
    }
    // Songs from before the list told of their pictures.
    for (const { id, song } of this.#sql.exec<{ id: string; song: string }>(`SELECT id, song FROM songs WHERE song IS NOT NULL AND listed NOT LIKE '%"pictureMark"%' AND json_extract(song, '$.picture') IS NOT NULL`).toArray()) {
      this.#sql.exec('UPDATE songs SET listed = ? WHERE id = ?', JSON.stringify(inList(JSON.parse(song) as Song)), id)
    }
    this.#sql.exec(`CREATE TABLE IF NOT EXISTS artists (
      owner TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, slug TEXT UNIQUE, page TEXT, waiting TEXT,
      version INTEGER NOT NULL, refused TEXT, picture BLOB)`)
    if (!this.#sql.exec<{ name: string }>('SELECT name FROM pragma_table_info(?)', 'artists').toArray().some(({ name }) => name === 'live')) this.#sql.exec('ALTER TABLE artists ADD COLUMN live TEXT')
    // How often, on which day, and nothing about who. `what` is a song's id or an artist's.
    this.#sql.exec('CREATE TABLE IF NOT EXISTS counts (what TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (what, kind, day))')
    this.#sql.exec('CREATE TABLE IF NOT EXISTS pictures (song TEXT PRIMARY KEY, png BLOB NOT NULL)')
    this.#sql.exec('CREATE TABLE IF NOT EXISTS reports (song TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL)')
    this.#sql.exec('CREATE TABLE IF NOT EXISTS stopped (owner TEXT PRIMARY KEY, reason TEXT NOT NULL, titles TEXT NOT NULL, at INTEGER NOT NULL)')
  }

  /** Counts someone who is new, by how they signed up. Nothing about who they are. */
  async countSignUp(way: string) {
    const counts = (await this.ctx.storage.get<SignUps>('sign-ups')) ?? {}
    await this.ctx.storage.put('sign-ups', { ...counts, [way]: (counts[way] ?? 0) + 1 })
    if (await this.ctx.storage.getAlarm()) return
    // At the end of the day in UTC, which is 8 in the morning in the Philippines.
    const midnight = new Date().setUTCHours(24, 0, 0, 0)
    await this.ctx.storage.setAlarm(this.env.TEST_SUMMARY_AFTER ? Date.now() + Number(this.env.TEST_SUMMARY_AFTER) : midnight)
  }

  /** One email a day about the new people. When it fails, Cloudflare tries again. */
  async alarm() {
    const counts = await this.ctx.storage.get<SignUps>('sign-ups')
    if (!counts) return
    const all = Object.values(counts).reduce((sum, count) => sum + count, 0)
    const ways = Object.entries(counts).map(([way, count]) => `${way}: ${count}`)
    await tellAdmin(this.env, `${all} new ${all === 1 ? 'sign-up' : 'sign-ups'} on Chordingly`, `New accounts since the last summary: ${all}\n\n${ways.join('\n')}`)
    await this.ctx.storage.delete('sign-ups')
  }

  #rows = (where: string, ...values: (string | number)[]) =>
    this.#sql.exec<Row>(`SELECT * FROM songs WHERE ${where}`, ...values).toArray()

  /** With the date and time in it when another song has this name. */
  #newSlug(song: Song, time: number): string {
    const plain = songSlug(song, 'pub')
    const taken = (slug: string) => INCLUDED.some((one) => songSlug(one, 'pub') === slug) || this.#rows('slug = ?', slug).length > 0
    if (!taken(plain)) return plain
    let at = time
    while (taken(songSlug(song, 'pub', at))) at++
    return songSlug(song, 'pub', at)
  }

  list(): Listed[] {
    const plays = new Map(this.#sql.exec<{ what: string; n: number }>("SELECT what, SUM(n) AS n FROM counts WHERE kind = 'play' GROUP BY what").toArray().map(({ what, n }) => [what, n]))
    return this.#sql
      .exec<{ listed: string; slug: string }>('SELECT listed, slug FROM songs WHERE song IS NOT NULL ORDER BY shown_at DESC LIMIT ?', MOST_LISTED)
      .toArray()
      .map((row) => {
        const song = JSON.parse(row.listed) as Listed
        const times = plays.get(song.id)
        return { ...song, slug: row.slug, ...(times && { plays: times }) }
      })
  }

  /** As text, since it is only passed on. By its id, or the name in its address. */
  read(id: string): string | null {
    const row = this.#rows('id = ? OR slug = ?', id, id)[0]
    if (!row?.song) return null
    const artist = this.#artists('owner = ? AND page IS NOT NULL', row.owner)[0]?.slug
    // The picture has an address of its own.
    const { picture, ...song } = JSON.parse(row.song) as Song
    return JSON.stringify({ ...song, ...(picture && { pictureMark: markOf(picture) }), slug: row.slug, ...(artist && { artist }) })
  }

  // ---- Artists' pages

  #artists = (where: string, ...values: (string | number)[]) =>
    this.#sql
      .exec<ArtistRow>(`SELECT id, owner, slug, page, waiting, version, refused, live FROM artists WHERE ${where}`, ...values)
      .toArray()

  artist(slug: string): ArtistPage | null {
    const row = this.#artists('slug = ? AND page IS NOT NULL', slug)[0]
    if (!row) return null
    const { photo, ...page } = JSON.parse(row.page!) as Artist
    const songs = this.#rows('owner = ? AND song IS NOT NULL ORDER BY shown_at DESC', row.owner)
    return { ...page, slug, ...(row.live && { live: row.live }), hasPhoto: photo !== undefined, songs: songs.map((song) => ({ ...(JSON.parse(song.listed!) as Listed), slug: song.slug! })) }
  }

  /** False without a page that everyone can open. */
  setLive(owner: string, code: string | null): boolean {
    if (!this.#artists('owner = ? AND page IS NOT NULL', owner).length) return false
    this.#sql.exec('UPDATE artists SET live = ? WHERE owner = ?', code, owner)
    return true
  }

  artistPhoto(slug: string): ArrayBuffer | null {
    const row = this.#artists('slug = ? AND page IS NOT NULL', slug)[0]
    const photo = row && (JSON.parse(row.page!) as Artist).photo
    return photo ? toBytes(photo).buffer : null
  }

  artistPicture(slug: string): ArrayBuffer | null {
    return this.#sql.exec<{ picture: ArrayBuffer | null }>('SELECT picture FROM artists WHERE slug = ? AND page IS NOT NULL', slug).toArray()[0]?.picture ?? null
  }

  artistSlugs(): string[] {
    return this.#artists('page IS NOT NULL').flatMap(({ slug }) => slug ?? [])
  }

  myArtist(owner: string): MyArtist {
    const row = this.#artists('owner = ?', owner)[0]
    if (!row) return { shown: false, waiting: false }
    const page = row.waiting ?? row.page
    return {
      ...(page && { page: JSON.parse(page) as Artist }),
      ...(row.slug && { slug: row.slug }),
      shown: row.page !== null,
      waiting: row.waiting !== null,
      ...(row.refused && { refused: row.refused }),
    }
  }

  submitArtist(owner: string, page: Artist) {
    const old = this.#artists('owner = ?', owner)[0]
    const version = Math.max(Date.now(), (old?.version ?? 0) + 1)
    if (old) this.#sql.exec('UPDATE artists SET waiting = ?, version = ?, refused = NULL WHERE owner = ?', JSON.stringify(page), version, owner)
    else this.#sql.exec('INSERT INTO artists (owner, id, waiting, version) VALUES (?, ?, ?, ?)', owner, crypto.randomUUID(), JSON.stringify(page), version)
  }

  removeArtist(owner: string) {
    this.#sql.exec('DELETE FROM counts WHERE what IN (SELECT id FROM artists WHERE owner = ?)', owner)
    this.#sql.exec('DELETE FROM artists WHERE owner = ?', owner)
  }

  /** False when the artist sent something newer, or took it back. */
  decideArtist(id: string, version: number, yes: boolean, reason: string, picture?: string): boolean {
    const row = this.#artists('id = ? AND version = ? AND waiting IS NOT NULL', id, version)[0]
    if (!row) return false
    if (!yes) {
      this.#sql.exec('UPDATE artists SET waiting = NULL, refused = ? WHERE id = ?', reason, id)
      return true
    }
    let slug = row.slug
    const { name } = JSON.parse(row.waiting!) as Artist
    for (let count = 1; !slug; count++) {
      const wanted = artistSlug(name, count)
      if (!this.#artists('slug = ?', wanted).length) slug = wanted
    }
    this.#sql.exec('UPDATE artists SET page = waiting, waiting = NULL, refused = NULL, slug = ?, picture = ? WHERE id = ?', slug, picture ? toBytes(picture) : null, id)
    return true
  }

  // ---- How often

  /** One more. For a song by its id, for an artist by the name in the address. */
  count(name: string, kind: Kind) {
    const what = PUBLISHED_ID.test(name) ? this.#rows('id = ? AND song IS NOT NULL', name)[0]?.id : this.#artists('slug = ? AND page IS NOT NULL', name)[0]?.id
    if (!what) return
    this.#sql.exec('INSERT INTO counts (what, kind, day, n) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', what, kind, dayOf(Date.now()))
  }

  numbers(owner: string): Numbers {
    const from = dayOf(Date.now() - 29 * 24 * 60 * 60 * 1000)
    const of = (what: string) => {
      const [month, all] = [{ open: 0, play: 0, listen: 0 }, { open: 0, play: 0, listen: 0 }]
      for (const row of this.#sql.exec<{ kind: Kind; month: number; total: number }>('SELECT kind, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) AS month, SUM(n) AS total FROM counts WHERE what = ? GROUP BY kind', from, what)) {
        month[row.kind] = row.month
        all[row.kind] = row.total
      }
      return { month, all }
    }
    const artist = this.#artists('owner = ? AND page IS NOT NULL', owner)[0]
    return {
      songs: this.#rows('owner = ? AND song IS NOT NULL', owner).map((row) => ({ id: row.id, title: (JSON.parse(row.song!) as Song).title, ...of(row.id) })),
      ...(artist && { page: of(artist.id) }),
    }
  }

  /** The song's own picture, if it has one. */
  songPicture(id: string): ArrayBuffer | null {
    const row = this.#rows('id = ? AND song IS NOT NULL', id)[0]
    const picture = row && (JSON.parse(row.song!) as Song).picture
    return picture ? toBytes(picture).buffer : null
  }

  /** What a link to the song shows. By its id, or the name in its address. */
  picture(id: string): ArrayBuffer | null {
    const sql = 'SELECT png FROM pictures JOIN songs ON songs.id = pictures.song WHERE (songs.id = ? OR songs.slug = ?) AND songs.song IS NOT NULL'
    return this.#sql.exec<{ png: ArrayBuffer }>(sql, id, id).toArray()[0]?.png ?? null
  }

  keepPicture(id: string, text: string) {
    if (!this.read(id)) return
    this.#sql.exec('INSERT OR REPLACE INTO pictures (song, png) VALUES (?, ?)', id, toBytes(text))
  }

  report(id: string, reason: string) {
    if (!this.read(id)) return
    const { count } = this.#sql.exec<{ count: number }>('SELECT COUNT(*) AS count FROM reports WHERE song = ?', id).one()
    if (count >= MOST_REPORTS) return
    this.#sql.exec('INSERT INTO reports (song, reason, at) VALUES (?, ?, ?)', id, reason.slice(0, LONGEST_REASON), Date.now())
  }

  whyStopped(owner: string): string | undefined {
    return this.#sql.exec<{ reason: string }>('SELECT reason FROM stopped WHERE owner = ?', owner).toArray()[0]?.reason
  }

  mine(owner: string): MySongs {
    const songs = this.#rows('owner = ?', owner).map((row) => ({
      source: row.source,
      id: row.song ? row.id : undefined,
      waiting: row.waiting !== null,
      ...(row.song && row.edited && { edited: true }),
      refused: row.refused ?? undefined,
    }))
    return { songs, stopped: this.whyStopped(owner) }
  }

  /** The song's id for everyone, or undefined when this player has sent too many. */
  submit(owner: string, source: string, song: Song): string | undefined {
    const theirs = this.#rows('owner = ?', owner)
    const old = theirs.find((row) => row.source === source)
    const waiting = theirs.filter((row) => row.waiting && row !== old).length
    if ((!old && theirs.length >= MOST_FOR_ONE) || waiting >= MOST_WAITING_FOR_ONE) return undefined
    const id = old?.id ?? `pub-${crypto.randomUUID()}`
    const text = JSON.stringify({ ...song, id })
    // Always a new number, so an approval can't land on a version nobody read.
    const version = Math.max(Date.now(), (old?.version ?? 0) + 1)
    if (old) this.#sql.exec('UPDATE songs SET waiting = ?, version = ?, refused = NULL WHERE id = ?', text, version, id)
    else {
      this.#sql.exec('INSERT INTO songs (id, owner, source, waiting, version) VALUES (?, ?, ?, ?, ?)', id, owner, source, text, version)
    }
    return id
  }

  /** The player changed their mind. Nothing is kept. */
  takeBack(owner: string, source?: string) {
    for (const row of this.#rows('owner = ?', owner)) if (source === undefined || row.source === source) this.#remove(row.id)
  }

  #remove(id: string) {
    this.#sql.exec('DELETE FROM songs WHERE id = ?', id)
    this.#sql.exec('DELETE FROM reports WHERE song = ?', id)
    this.#sql.exec('DELETE FROM pictures WHERE song = ?', id)
    this.#sql.exec('DELETE FROM counts WHERE what = ?', id)
  }

  waitingCount(): number {
    const sql = `SELECT (SELECT COUNT(*) FROM songs WHERE waiting IS NOT NULL) + (SELECT COUNT(DISTINCT song) FROM reports)
      + (SELECT COUNT(*) FROM artists WHERE waiting IS NOT NULL) AS count`
    return this.#sql.exec<{ count: number }>(sql).one().count
  }

  toReview(): ToReview {
    const reported = this.#sql
      .exec<{ song: string; reasons: string }>('SELECT song, json_group_array(reason) AS reasons FROM reports GROUP BY song LIMIT 50')
      .toArray()
    return {
      waiting: this.#rows('waiting IS NOT NULL ORDER BY version LIMIT 20').map((row) => ({
        id: row.id,
        version: row.version,
        song: JSON.parse(row.waiting!) as Song,
        update: row.song !== null,
      })),
      artists: this.#artists('waiting IS NOT NULL ORDER BY version LIMIT 20').map((row) => ({
        id: row.id,
        version: row.version,
        page: JSON.parse(row.waiting!) as Artist,
        update: row.page !== null,
      })),
      unpictured: this.#rows('song IS NOT NULL AND id NOT IN (SELECT song FROM pictures) LIMIT 5').map((row) => JSON.parse(row.song!) as Song),
      reported: reported.flatMap(({ song, reasons }) => {
        const row = this.#rows('id = ?', song)[0]
        return row?.song ? [{ id: song, title: (JSON.parse(row.song) as Song).title, reasons: JSON.parse(reasons) as string[] }] : []
      }),
      stopped: this.#sql
        .exec<{ owner: string; reason: string; titles: string }>('SELECT owner, reason, titles FROM stopped ORDER BY at DESC LIMIT 100')
        .toArray()
        .map((row) => ({ ...row, titles: JSON.parse(row.titles) as string[] })),
    }
  }

  /** False when the player sent a newer version, or took the song back. */
  decide(id: string, version: number, yes: boolean, reason: string, changed?: Song): boolean {
    const row = this.#rows('id = ? AND version = ? AND waiting IS NOT NULL', id, version)[0]
    if (!row) return false
    if (yes) {
      const text = changed ? JSON.stringify({ ...changed, id }) : row.waiting!
      this.#sql.exec(
        'UPDATE songs SET song = ?, slug = ?, edited = ?, waiting = NULL, refused = NULL, listed = ?, shown_at = ? WHERE id = ?',
        text,
        row.slug ?? this.#newSlug(JSON.parse(text) as Song, Date.now()),
        Number(text !== row.waiting),
        JSON.stringify(inList(JSON.parse(text) as Song)),
        row.shown_at || Date.now(),
        id,
      )
    } else {
      this.#sql.exec('UPDATE songs SET waiting = NULL, refused = ? WHERE id = ?', reason, id)
    }
    return true
  }

  /** After a report: leaves the song up, or takes it down and says why. */
  answerReports(id: string, keep: boolean, reason: string) {
    if (!keep) this.#sql.exec('UPDATE songs SET song = NULL, listed = NULL, refused = ? WHERE id = ?', reason, id)
    this.#sql.exec('DELETE FROM reports WHERE song = ?', id)
  }

  /**
   * Stops whoever sent this song from publishing, and takes all their songs
   * down. It lasts after the account is deleted, or deleting would undo it.
   */
  stopWriter(id: string, reason: string) {
    const owner = this.#rows('id = ?', id)[0]?.owner
    if (!owner) return
    const theirs = this.#rows('owner = ?', owner)
    const titles = theirs.flatMap((row) => {
      const text = row.song ?? row.waiting
      return text ? [(JSON.parse(text) as Song).title] : []
    })
    this.takeBack(owner)
    this.removeArtist(owner)
    this.#sql.exec('INSERT OR REPLACE INTO stopped (owner, reason, titles, at) VALUES (?, ?, ?, ?)', owner, reason, JSON.stringify(titles.slice(0, 20)), Date.now())
  }

  /** Their songs don't come back by themselves. They can send them again. */
  letPublish(owner: string) {
    this.#sql.exec('DELETE FROM stopped WHERE owner = ?', owner)
  }
}
