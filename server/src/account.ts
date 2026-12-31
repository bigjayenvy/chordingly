import { DurableObject } from 'cloudflare:workers'
import {
  LONGEST_ITEM,
  MOST_CHANGES,
  type AccountInfo,
  type Asked,
  type Change,
  type Item,
  type SyncAnswer,
  type SyncMessage,
  type Unlocks,
  type Wrap,
} from '../../src/account/protocol'
import { CODE } from '../../src/group/protocol'
import type { Room } from './room'
import { cleanArtist } from '../../src/published/artist'
import { counts, cleanSong, cleanText, LONGEST_REASON } from '../../src/published/protocol'
import { FREE_PUBLISHED, isFreeOn } from '../../src/premium/limits'
import { canPayNow, planOf, PRICE, type Payment, type Plan } from '../../src/premium/plan'
import { canSell, isLive, settleOrder, startOrder, type PayPalEnv } from './paypal'
import { canEmail, cleanEmail, CODE_MINUTES, sendCode, tellAdmin, type EmailEnv } from './email'
import { whoSignedIn, type SignInEnv } from './google'
import type { Shelf } from './shelf'

// One Account for each person. It holds locked records it can't read, and not
// the person's name or email.

export type AccountEnv = SignInEnv & PayPalEnv & EmailEnv & {
  ROOMS: DurableObjectNamespace<Room>
  ACCOUNTS: DurableObjectNamespace<Account>
  SHELF: DurableObjectNamespace<Shelf>
  /** The account numbers of those who approve songs, with spaces between. */
  REVIEWERS: string
  /** Accounts that have premium without paying, such as testers. */
  PREMIUM_ACCOUNTS: string
  /** Accounts that can buy premium before everyone else, to try it out. */
  TRY_BUYING: string
  /** For the tests: more reviewers, and accounts the limits hold for already. */
  TEST_REVIEWERS?: string
  TEST_LIMITED?: string
  /** For the tests: premium is free, whatever the day. */
  TEST_FREE?: string
}

const DAY = 24 * 60 * 60 * 1000
const SIGNED_IN_FOR = 90 * DAY
const MOST_SESSIONS = 20
const ASKS_FOR = 10 * 60 * 1000
const MOST_ITEMS = 5000
const MOST_STORED = 20_000_000
const LONGEST_REQUEST = 2_000_000
/** Kept well below what a phone can take in at once. */
const ANSWER_SIZE = 1_000_000

const hex = (bytes: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
const digest = async (text: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))

export const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
export const refuse = (status: number, error: string) => answer({ error }, status)

// Nobody loses premium before they can pay for it.
const isFreeForAll = (env: AccountEnv) => env.TEST_FREE === 'yes' || isFreeOn(Date.now()) || !canSell(env) || !isLive(env)

/** What someone may do, whatever they paid. */
function rightsOf(env: AccountEnv, userId: string) {
  const isIn = (list = '') => list.split(' ').includes(userId)
  const reviewer = isIn(env.REVIEWERS) || isIn(env.TEST_REVIEWERS)
  const limited = isIn(env.TEST_LIMITED)
  // Given to them, so there is nothing for them to buy.
  const given = reviewer || isIn(env.PREMIUM_ACCOUNTS)
  return { isIn, reviewer, limited, given, free: (isFreeForAll(env) && !limited) || given }
}
const hasPaid = async (env: AccountEnv, mine: DurableObjectStub<Account>) =>
  planOf((await mine.payments(!isLive(env))).paid, Date.now())?.state === 'paid'

const TOKEN = /^([0-9a-f]{64})\.([0-9a-f]{64})$/

/** Whether someone may lead a group, which is part of premium. */
export async function mayLead(env: AccountEnv, token: unknown): Promise<boolean> {
  const [, userId, secret] = (typeof token === 'string' && token.match(TOKEN)) || []
  if (!userId || !secret) return isFreeForAll(env)
  if (rightsOf(env, userId).free && isFreeForAll(env)) return true
  const mine = account(env, userId)
  return (await mine.isSignedIn(await digest(secret))) && (rightsOf(env, userId).free || (await hasPaid(env, mine)))
}

/** A PNG as text, of a size that a phone draws for a link. */
const isPicture = (text: unknown): text is string => typeof text === 'string' && text.length < 1_000_000 && /^iVBORw0KGgo[\w+/]*={0,2}$/.test(text)
export const theRoom = (env: AccountEnv, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code))
const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, '0')
const isShort = (text: unknown): text is string => typeof text === 'string' && /^[\w-]{1,200}$/.test(text)

/** Everything under /account. */
export async function handleAccount(request: Request, env: AccountEnv): Promise<Response> {
  const what = `${request.method} ${new URL(request.url).pathname}`
  if (Number(request.headers.get('Content-Length') ?? 0) > LONGEST_REQUEST) return refuse(413, 'Too long')
  const body = async () => {
    const text = await request.text()
    if (text.length > LONGEST_REQUEST) return undefined
    try {
      return JSON.parse(text) as Record<string, unknown>
    } catch {
      return undefined
    }
  }

  if (what === 'POST /account/sign-in') {
    const { idToken, nonce } = (await body()) ?? {}
    if (typeof idToken !== 'string' || typeof nonce !== 'string') return refuse(400, 'Not understood')
    const who = await whoSignedIn(idToken, nonce, env)
    if (!who) return refuse(401, 'Not signed in')
    return answer({ token: await letIn(env, await googleAccount(env, await digest(`google:${who.person}`), cleanEmail(who.email)), 'Google') })
  }
  if (what === 'GET /account/ways') return answer({ email: canEmail(env) })
  if (what === 'POST /account/email') {
    if (!canEmail(env)) return refuse(404, 'Not offered')
    const email = cleanEmail(((await body()) ?? {}).email)
    if (!email) return refuse(400, 'Not an address')
    // Nobody can fill someone's mailbox, or send to a whole list of people.
    const from = await digest(`from:${request.headers.get('CF-Connecting-IP') ?? ''}`)
    if (!(await door(env, from).mayAsk(MOST_FROM_ONE_PLACE))) return refuse(429, 'Too many')
    const at = door(env, await digest(`email:${email}`))
    if (!(await at.mayAsk(MOST_TO_ONE_ADDRESS))) return refuse(429, 'Too many')
    const code = newCode()
    await at.keepCode(await digest(`${email} ${code}`))
    try {
      await sendCode(env, email, code)
    } catch (error) {
      console.error(String(error))
      return refuse(502, 'Email')
    }
    return answer({})
  }
  if (what === 'POST /account/email/code') {
    // Signing up and a forgotten password are the same here: whoever reads the
    // mail sets the password. So nobody can hold an address that isn't theirs.
    const { email: raw, code, password } = (await body()) ?? {}
    const email = cleanEmail(raw)
    if (!email || typeof code !== 'string' || !/^\d{6}$/.test(code) || !isStretched(password)) return refuse(400, 'Not understood')
    const address = await digest(`email:${email}`)
    if (!(await door(env, address).tryCode(await digest(`${email} ${code}`)))) return refuse(401, 'Wrong code')
    const userId = (await door(env, address).owner()) ?? address
    await own(env, userId, address)
    // Someone who knew the old one shouldn't stay signed in.
    if (await door(env, address).setPassword(password)) await account(env, userId).signOutAll()
    return answer({ token: await letIn(env, userId, 'Email') })
  }
  if (what === 'POST /account/log-in') {
    const { email: raw, password } = (await body()) ?? {}
    const email = cleanEmail(raw)
    if (!email || !isStretched(password)) return refuse(400, 'Not understood')
    const from = await digest(`log-in:${request.headers.get('CF-Connecting-IP') ?? ''}`)
    if (!(await door(env, from).mayAsk(MOST_LOG_INS))) return refuse(429, 'Too many')
    const address = await digest(`email:${email}`)
    const right = await door(env, address).checkPassword(password)
    if (right === 'locked') return refuse(429, 'Too many')
    const userId = right && (await door(env, address).owner())
    // The same answer whether or not the address has an account.
    return userId ? answer({ token: await letIn(env, userId, 'Email') }) : refuse(401, 'Wrong')
  }

  const [, userId, secret] = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})\.([0-9a-f]{64})$/) ?? []
  if (!userId || !secret) return refuse(401, 'Not signed in')
  const session = await digest(secret)
  const mine = account(env, userId)
  if (!(await mine.isSignedIn(session))) return refuse(401, (await mine.wasPutOut(session)) ? 'Signed out by another device' : 'Not signed in')

  const { isIn, reviewer, limited, given, free } = rightsOf(env, userId)
  const premium = free || (await hasPaid(env, mine))
  // While it is free for all, only for those who try it out.
  const selling = canSell(env) && !given && (limited || isIn(env.TRY_BUYING) || !isFreeForAll(env))
  const shelf = theShelf(env)
  const [, source] = what.match(/^DELETE \/account\/published\/([\w-]{1,64})$/) ?? []
  if (source) {
    await shelf.takeBack(userId, source)
    return answer({})
  }
  const [, id] = what.match(/^POST \/account\/review\/(pub-[0-9a-f-]{36})$/) ?? []
  if (id && reviewer) {
    const { version, yes, reason, stop, song, picture } = (await body()) ?? {}
    const changed = song === undefined ? undefined : cleanSong(song, id)
    if (song !== undefined && !changed) return refuse(422, 'Not a whole song')
    const why = cleanText(reason, LONGEST_REASON)
    if (typeof yes !== 'boolean' || (!yes && !why)) return refuse(400, 'Not understood')
    if (stop === true && !yes) await shelf.stopWriter(id, why)
    else if (version === undefined) await shelf.answerReports(id, yes, why)
    else if (typeof version !== 'number') return refuse(400, 'Not understood')
    else if (!(await shelf.decide(id, version, yes, why, changed))) return refuse(409, 'Changed')
    if (yes && isPicture(picture)) await shelf.keepPicture(id, picture)
    return answer({})
  }

  // A device goes by a scrambled form of the number it gave itself.
  const [, device] = what.match(/^DELETE \/account\/devices\/([0-9a-f]{64})$/) ?? []
  if (device) return answer({ count: await mine.putOut(session, device) })

  const [, pictured] = what.match(/^PUT \/account\/review\/(pub-[0-9a-f-]{36})\/picture$/) ?? []
  if (pictured && reviewer) {
    const { picture } = (await body()) ?? {}
    if (!isPicture(picture)) return refuse(400, 'Not understood')
    await shelf.keepPicture(pictured, picture)
    return answer({})
  }

  const [, artist] = what.match(/^POST \/account\/review-artist\/([0-9a-f-]{36})$/) ?? []
  if (artist && reviewer) {
    const { version, yes, reason, picture } = (await body()) ?? {}
    const why = cleanText(reason, LONGEST_REASON)
    if (typeof version !== 'number' || typeof yes !== 'boolean' || (!yes && !why)) return refuse(400, 'Not understood')
    return (await shelf.decideArtist(artist, version, yes, why, isPicture(picture) ? picture : undefined)) ? answer({}) : refuse(409, 'Changed')
  }

  const [, stopped] = what.match(/^DELETE \/account\/stopped\/([0-9a-f]{64})$/) ?? []
  if (stopped && reviewer) {
    await shelf.letPublish(stopped)
    return answer({})
  }

  switch (what) {
    case 'GET /account': {
      const { plan, held } = await lookAtPayPal(env, mine, userId)
      return answer({
        check: await mine.check(),
        ...((await mine.isEmpty()) && { empty: true }),
        unlocks: await mine.unlocks(),
        number: userId,
        premium: free || plan?.state === 'paid',
        ...(plan && !given && { plan }),
        ...(selling && { sale: { test: !isLive(env), ...(held && { held }) } }),
        ...(reviewer && { toReview: await shelf.waitingCount() }),
      } satisfies AccountInfo)
    }
    case 'GET /account/published':
      return answer(await shelf.mine(userId))
    case 'POST /account/published': {
      const { source, song, agreed } = (await body()) ?? {}
      if (typeof source !== 'string' || !/^[\w-]{1,64}$/.test(source) || agreed !== true) return refuse(400, 'Not understood')
      const clean = cleanSong(song, 'new')
      if (!clean) return refuse(422, 'Not a whole song')
      // A song that was sent before may always be put right.
      const { songs, stopped } = await shelf.mine(userId)
      if (stopped !== undefined) return refuse(403, 'Stopped')
      const before = songs.find((m) => m.source === source)
      if (!premium && !(before && counts(before)) && songs.filter(counts).length >= FREE_PUBLISHED) return refuse(402, 'Premium')
      return (await shelf.submit(userId, source, clean)) ? answer({}) : refuse(429, 'Too many')
    }
    case 'GET /account/numbers':
      return answer(await shelf.numbers(userId))
    case 'GET /account/artist':
      return answer(await shelf.myArtist(userId))
    case 'PUT /account/artist': {
      const { page, agreed } = (await body()) ?? {}
      if (agreed !== true) return refuse(400, 'Not understood')
      const clean = cleanArtist(page)
      if (!clean) return refuse(422, 'Not a whole page')
      const { songs, stopped } = await shelf.mine(userId)
      if (stopped !== undefined) return refuse(403, 'Stopped')
      // A page without songs is of no use to anyone.
      if (!songs.some(counts)) return refuse(409, 'No songs')
      await shelf.submitArtist(userId, clean)
      return answer({})
    }
    // Lets everyone who opens the artist's page follow the group they lead.
    case 'PUT /account/artist/live': {
      const { code, secret } = (await body()) ?? {}
      if (typeof code !== 'string' || !CODE.test(code) || typeof secret !== 'string') return refuse(400, 'Not understood')
      // Only a group of their own.
      if (!(await theRoom(env, code).isLed(secret))) return refuse(403, 'Not yours')
      return (await shelf.setLive(userId, code)) ? answer({}) : refuse(409, 'No page')
    }
    case 'DELETE /account/artist/live':
      await shelf.setLive(userId, null)
      return answer({})
    case 'DELETE /account/artist':
      await shelf.removeArtist(userId)
      return answer({})
    case 'GET /account/review':
      return reviewer ? answer(await shelf.toReview()) : refuse(404, 'Not found')
    case 'PUT /account/device': {
      const { device } = (await body()) ?? {}
      if (typeof device !== 'string' || !/^[0-9a-f]{64}$/.test(device)) return refuse(400, 'Not understood')
      await mine.nameSession(session, device)
      return answer({})
    }
    // Every device but this one.
    case 'DELETE /account/devices':
      return answer({ count: await mine.putOut(session) })
    case 'PUT /account/unlocks/password': {
      const { salt, data } = (await body()) ?? {}
      if (!isShort(salt) || !isShort(data)) return refuse(400, 'Not understood')
      await mine.keepWrap({ salt, data })
      return answer({})
    }
    case 'DELETE /account/unlocks/password':
      await mine.keepWrap()
      return answer({})
    // By email: first to turn it on, and then on each new device.
    case 'POST /account/unlocks/email': {
      if (!canEmail(env)) return refuse(404, 'Not offered')
      const { email: raw, use } = (await body()) ?? {}
      const email = cleanEmail(raw)
      if (!email || (use !== 'keep' && use !== 'unlock')) return refuse(400, 'Not an address')
      const address = await digest(`email:${email}`)
      if (use === 'unlock' && !(await mine.keptFor(address))) return refuse(404, 'Another address')
      if (!(await mine.mayAsk(MOST_TO_ONE_ADDRESS)) || !(await door(env, address).mayAsk(MOST_TO_ONE_ADDRESS))) return refuse(429, 'Too many')
      const code = newCode()
      await mine.keepCode(await digest(`${use} ${email} ${code}`))
      try {
        await sendCode(env, email, code, use)
      } catch (error) {
        console.error(String(error))
        return refuse(502, 'Email')
      }
      return answer({})
    }
    case 'PUT /account/unlocks/email': {
      const { email: raw, code, key } = (await body()) ?? {}
      const email = cleanEmail(raw)
      if (!email || typeof code !== 'string' || typeof key !== 'string' || !/^[0-9A-Z-]{26,40}$/.test(key)) return refuse(400, 'Not understood')
      if (!(await mine.tryCode(await digest(`keep ${email} ${code}`)))) return refuse(401, 'Wrong code')
      await mine.keepKey({ address: await digest(`email:${email}`), key })
      return answer({})
    }
    case 'POST /account/unlocks/email/code': {
      const { email: raw, code } = (await body()) ?? {}
      const email = cleanEmail(raw)
      if (!email || typeof code !== 'string') return refuse(400, 'Not understood')
      if (!(await mine.tryCode(await digest(`unlock ${email} ${code}`)))) return refuse(401, 'Wrong code')
      const key = await mine.keptFor(await digest(`email:${email}`))
      return key ? answer({ key }) : refuse(404, 'Another address')
    }
    case 'DELETE /account/unlocks/email':
      await mine.keepKey()
      return answer({})
    case 'PUT /account/check': {
      const { check } = (await body()) ?? {}
      if (typeof check !== 'string' || !check || check.length > 200) return refuse(400, 'Not understood')
      return (await mine.setCheck(check)) ? answer({}) : refuse(409, 'Already set up')
    }
    case 'POST /account/sync': {
      const asked = readSync(await body())
      if (!asked) return refuse(400, 'Not understood')
      // Getting back what is already there is free, so nobody loses anything.
      if (!premium && asked.changes.length) return refuse(402, 'Premium')
      const done = await mine.sync(asked)
      if (done === 'other key') return refuse(409, 'Other key')
      return done === 'full' ? refuse(507, 'Full') : answer(done)
    }
    case 'POST /account/premium': {
      if (!selling) return refuse(404, 'Not for sale')
      const { plan, held } = await lookAtPayPal(env, mine, userId)
      if (held || !canPayNow(plan, Date.now())) return refuse(409, 'Already paid')
      try {
        const { id, page } = await startOrder(env, userId, request.headers.get('Origin')!)
        await mine.expectOrder(id, !isLive(env))
        return answer({ page })
      } catch (error) {
        console.error(String(error))
        return refuse(502, 'PayPal')
      }
    }
    case 'GET /account/unlock':
      return answer(await mine.asked())
    case 'POST /account/unlock': {
      const { promise } = (await body()) ?? {}
      return isNote(promise) ? answer({ id: await mine.askToUnlock(promise) }) : refuse(400, 'Not understood')
    }
    case 'PUT /account/unlock': {
      const said = (await body()) ?? {}
      const step = readStep(said)
      if (typeof said.id !== 'string' || !step) return refuse(400, 'Not understood')
      return (await mine.answerAsked(said.id, step)) ? answer({}) : refuse(409, 'Too late')
    }
    case 'DELETE /account/unlock':
      await mine.stopAsking()
      return answer({})
    case 'POST /account/sign-out':
      await mine.signOut(session)
      return answer({})
    case 'PUT /account/empty': {
      const { cursor } = (await body()) ?? {}
      if (typeof cursor !== 'number') return refuse(400, 'Not understood')
      await mine.setEmpty(cursor)
      return answer({})
    }
    case 'DELETE /account/empty':
      return (await mine.startAgainIfEmpty()) ? answer({}) : refuse(409, 'Not empty')
    case 'DELETE /account/songs':
      await mine.startAgain()
      return answer({})
    case 'DELETE /account':
      await shelf.takeBack(userId)
      await shelf.removeArtist(userId)
      for (const way of await mine.ways()) await door(env, way).deleteAll()
      await mine.deleteAll()
      return answer({})
  }
  return refuse(404, 'Not found')
}

/** PayPal is asked again after this long whether the last payment was paid back. */
const FRESH = 6 * 60 * 60 * 1000

/** Brings what we know about someone's payments up to date. */
async function lookAtPayPal(env: AccountEnv, mine: DurableObjectStub<Account>, number: string): Promise<{ plan?: Plan; held: boolean }> {
  const test = !isLive(env)
  const { paid, checked, waiting } = await mine.payments(test)
  const last = paid.at(-1)
  const open = waiting.map(({ id }) => id)
  if (last && planOf(paid, Date.now())?.state === 'paid' && Date.now() - checked > FRESH) open.push(last.id)
  if (canSell(env)) {
    for (const id of open) {
      try {
        const isNew = await mine.keepOrder(id, test, await settleOrder(env, id, number))
        if (isNew) {
          const text = `Someone paid US$${PRICE.month} for a month of premium.\n\nAccount number: ${number}\nPayPal order: ${id}\n\nThe payment is in the PayPal account of Big Cave Studios.`
          await tellAdmin(env, `${test ? 'Test: ' : ''}New premium payment, US$${PRICE.month}`, text)
        }
      } catch (error) {
        // PayPal can be away for a while. What we knew still counts.
        console.error(String(error))
      }
    }
  }
  const now = open.length ? await mine.payments(test) : { paid, waiting }
  return { plan: planOf(now.paid, Date.now()), held: now.waiting.some(({ held }) => held) }
}

// Each way to sign in has a door of its own: an address, or a Google account.
// It is kept under a scrambled name, and knows which account it leads to.
const MOST_TO_ONE_ADDRESS = 5
/** A phone company can put thousands of phones behind one address. Each mailbox has its own limit above. */
const MOST_FROM_ONE_PLACE = 100
/** Many people can share one address on the internet, such as at a school. */
const MOST_LOG_INS = 100
const MOST_GUESSES = 5
const LOCKED_FOR = 15 * 60 * 1000
/** As many as Cloudflare allows. The player's device did six times that before. */
const ROUNDS = 100_000

const isStretched = (password: unknown): password is string => typeof password === 'string' && /^[\w-]{43}$/.test(password)

async function scramble(password: string, salt: string): Promise<string> {
  const text = new TextEncoder()
  const base = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: ROUNDS }, base, 256))
}
const door = (env: AccountEnv, name: string) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`door-${name}`))

async function own(env: AccountEnv, userId: string, way: string) {
  await door(env, way).setOwner(userId)
  await account(env, userId).addWay(way)
}

/** The account someone from Google has, also when they made it by email before. */
async function googleAccount(env: AccountEnv, google: string, email?: string): Promise<string> {
  const known = await door(env, google).owner()
  if (known) return known
  const address = email && (await digest(`email:${email}`))
  const other = address ? await door(env, address).owner() : undefined
  const used = await account(env, google).isUsed()
  if (other && !used) {
    await own(env, other, google)
    return other
  }
  if (address && !other) await own(env, google, address)
  return google
}

async function letIn(env: AccountEnv, userId: string, way: string): Promise<string> {
  const secret = hex(crypto.getRandomValues(new Uint8Array(32)))
  const isNew = await account(env, userId).signIn(await digest(secret))
  // Counting must never keep anyone out.
  if (isNew) await theShelf(env).countSignUp(way).catch((error) => console.error(String(error)))
  return `${userId}.${secret}`
}

export const theShelf = (env: AccountEnv) => env.SHELF.get(env.SHELF.idFromName('published'))
const account = (env: AccountEnv, userId: string) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(userId))

/** Takes as long wherever the difference is. */
function sameText(a: string, b: string) {
  let off = a.length ^ b.length
  for (let i = 0; i < a.length; i++) off |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return off === 0
}

const isNote = (note: unknown): note is string => typeof note === 'string' && /^[\w-]{1,500}$/.test(note)

/** The next step when a new device asks to be unlocked. */
function readStep({ helper, key, nonce, about, code, no }: Record<string, unknown>): Asked | undefined {
  if (no === true) return { no }
  if (isNote(helper)) return { helper }
  if (isNote(key) && isNote(nonce) && isNote(about)) return { key, nonce, about }
  return isNote(code) ? { code } : undefined
}

function readSync(raw: Record<string, unknown> | undefined): SyncMessage | undefined {
  const { cursor, changes, check } = raw ?? {}
  if (!Number.isSafeInteger(cursor) || (cursor as number) < 0) return undefined
  if (typeof check !== 'string') return undefined
  if (!Array.isArray(changes) || changes.length > MOST_CHANGES) return undefined
  const good = (change: unknown): change is Change => {
    const { id, data, base } = (change ?? {}) as Record<string, unknown>
    return (
      typeof id === 'string' &&
      /^[\w-]{43}$/.test(id) &&
      typeof data === 'string' &&
      data.length <= LONGEST_ITEM &&
      /^[\w-]+$/.test(data) &&
      Number.isSafeInteger(base)
    )
  }
  return changes.every(good) ? { cursor: cursor as number, changes, check } : undefined
}

type Sessions = Record<string, number>
/** Subscriptions that were begun, and perhaps never agreed to. */
type Waiting = { id: string; at: number; test: boolean; held?: boolean }[]

export class Account extends DurableObject<AccountEnv> {
  #sql = this.ctx.storage.sql

  /** Returns whether this account is new. */
  async signIn(session: string): Promise<boolean> {
    const known = (await this.ctx.storage.get('since')) ?? (await this.ctx.storage.get('sessions'))
    if (!(await this.ctx.storage.get('since'))) await this.ctx.storage.put('since', Date.now())
    this.#sql.exec('CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)')
    this.#sql.exec('CREATE INDEX IF NOT EXISTS by_rev ON items (rev)')
    const others = Object.entries(await this.#sessions()).slice(1 - MOST_SESSIONS)
    await this.ctx.storage.put('sessions', { ...Object.fromEntries(others), [session]: Date.now() + SIGNED_IN_FOR })
    return known === undefined
  }

  async isSignedIn(session: string) {
    const sessions = await this.#sessions()
    const until = sessions[session]
    if (!until) return false
    // Using it keeps it. Once a day is often enough to write that down.
    if (until - Date.now() < SIGNED_IN_FOR - DAY) {
      await this.ctx.storage.put('sessions', { ...sessions, [session]: Date.now() + SIGNED_IN_FOR })
    }
    return true
  }

  /** Which device a sign-in belongs to, so another one can end it. */
  async nameSession(session: string, device: string) {
    const names = (await this.ctx.storage.get<Record<string, string>>('session-devices')) ?? {}
    const live = await this.#sessions()
    const kept = Object.entries({ ...names, [session]: device }).filter(([one]) => one in live)
    await this.ctx.storage.put('session-devices', Object.fromEntries(kept))
  }

  /** Signs out one other device, or all of them. Returns how many sign-ins ended. */
  async putOut(mine: string, device?: string): Promise<number> {
    const names = (await this.ctx.storage.get<Record<string, string>>('session-devices')) ?? {}
    const live = await this.#sessions()
    const gone = Object.keys(live).filter((one) => one !== mine && (device === undefined || names[one] === device))
    const before = (await this.ctx.storage.get<string[]>('put-out')) ?? []
    await this.ctx.storage.put({
      sessions: Object.fromEntries(Object.entries(live).filter(([one]) => !gone.includes(one))),
      // So that each of them can be told, and forgets the key to the songs.
      'put-out': [...before, ...gone].slice(-100),
    })
    return gone.length
  }

  async wasPutOut(session: string): Promise<boolean> {
    return ((await this.ctx.storage.get<string[]>('put-out')) ?? []).includes(session)
  }

  async unlocks(): Promise<Unlocks> {
    const password = await this.ctx.storage.get<Wrap>('wrap')
    const email = (await this.ctx.storage.get('kept-key')) !== undefined
    return { ...(password && { password }), ...(email && { email }) }
  }

  async keepWrap(wrap?: Wrap) {
    if (wrap) await this.ctx.storage.put('wrap', wrap)
    else await this.ctx.storage.delete('wrap')
  }

  /**
   * The key to someone's songs, only when they asked us to keep it. With it we
   * could read them. It is given to whoever can read mail to this address.
   */
  async keepKey(kept?: { address: string; key: string }) {
    if (kept) await this.ctx.storage.put('kept-key', kept)
    else await this.ctx.storage.delete('kept-key')
  }

  async keptFor(address: string): Promise<string | undefined> {
    const kept = await this.ctx.storage.get<{ address: string; key: string }>('kept-key')
    return kept?.address === address ? kept.key : undefined
  }

  async signOut(session: string) {
    const { [session]: _, ...others } = await this.#sessions()
    await this.ctx.storage.put('sessions', others)
  }

  check() {
    return this.ctx.storage.get<string>('check')
  }

  /** Only once, so two devices can't each lock with a key of their own. */
  async setCheck(check: string) {
    if (await this.ctx.storage.get('check')) return false
    await this.ctx.storage.put('check', check)
    return true
  }

  // One device at a time asks the others for the recovery code. Only notes that
  // are locked pass through here.

  async asked(): Promise<Asked> {
    const { until, ...asked } = (await this.ctx.storage.get<Asked & { until: number }>('asked-unlock')) ?? { until: 0 }
    return until > Date.now() ? asked : {}
  }

  async askToUnlock(promise: string): Promise<string> {
    const id = crypto.randomUUID()
    await this.ctx.storage.put('asked-unlock', { id, promise, until: Date.now() + ASKS_FOR })
    return id
  }

  /** Each step is taken once and in its turn, so nothing can be swapped later. */
  async answerAsked(id: string, step: Asked): Promise<boolean> {
    const now = await this.asked()
    if (now.id !== id || now.no || now.code) return false
    if (step.helper && now.helper) return false
    if (step.key && (!now.helper || now.key)) return false
    if (step.code && !now.key) return false
    const { until } = (await this.ctx.storage.get<{ until: number }>('asked-unlock'))!
    await this.ctx.storage.put('asked-unlock', { ...now, ...step, until })
    return true
  }

  async stopAsking() {
    await this.ctx.storage.delete('asked-unlock')
  }

  async sync({ cursor, changes, check }: SyncMessage): Promise<SyncAnswer | 'full' | 'other key'> {
    if (check !== (await this.ctx.storage.get('check'))) return 'other key'
    if (changes.length) {
      const { count, size } = this.#sql
        .exec<{ count: number; size: number }>('SELECT COUNT(*) AS count, COALESCE(SUM(LENGTH(data)), 0) AS size FROM items')
        .one()
      const added = changes.reduce((sum, change) => sum + change.data.length, 0)
      if (count + changes.length > MOST_ITEMS || size + added > MOST_STORED) return 'full'
    }
    const accepted: Record<string, number> = {}
    let latest = this.#sql.exec<{ rev: number }>('SELECT COALESCE(MAX(rev), 0) AS rev FROM items').one().rev
    this.ctx.storage.transactionSync(() => {
      for (const { id, data, base } of changes) {
        const [now] = this.#sql.exec<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)
        // Another device was first. This one learns of it below, and decides.
        if ((now?.rev ?? 0) !== base) continue
        this.#sql.exec('INSERT OR REPLACE INTO items (id, rev, data) VALUES (?, ?, ?)', id, ++latest, data)
        accepted[id] = latest
      }
    })
    const items: Item[] = []
    let size = 0
    for (const item of this.#sql.exec<Item>('SELECT id, rev, data FROM items WHERE rev > ? ORDER BY rev', cursor)) {
      if (item.id in accepted) continue
      if (items.length && size + item.data.length > ANSWER_SIZE) {
        return { accepted, items, cursor: items.at(-1)!.rev, more: true }
      }
      size += item.data.length
      items.push(item)
    }
    return { accepted, items, cursor: latest, more: false }
  }

  // What a door needs.

  owner() {
    return this.ctx.storage.get<string>('owner')
  }

  async setOwner(userId: string) {
    await this.ctx.storage.put('owner', userId)
  }

  /** At most this many times an hour. */
  async mayAsk(most: number): Promise<boolean> {
    const asked = ((await this.ctx.storage.get<number[]>('asked')) ?? []).filter((at) => Date.now() - at < 60 * 60 * 1000)
    if (asked.length >= most) return false
    await this.ctx.storage.put('asked', [...asked, Date.now()])
    return true
  }

  async keepCode(code: string) {
    await this.ctx.storage.put('code', { code, until: Date.now() + CODE_MINUTES * 60_000, tries: 5 })
  }

  /** Works once, and not after five wrong guesses. */
  async tryCode(code: string): Promise<boolean> {
    const kept = await this.ctx.storage.get<{ code: string; until: number; tries: number }>('code')
    if (!kept || kept.until < Date.now()) return false
    if (kept.code === code || kept.tries <= 1) await this.ctx.storage.delete('code')
    else await this.ctx.storage.put('code', { ...kept, tries: kept.tries - 1 })
    return kept.code === code
  }

  /** Says whether there was one before. */
  async setPassword(password: string): Promise<boolean> {
    const before = await this.ctx.storage.get('password')
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
    await this.ctx.storage.put('password', { salt, hash: await scramble(password, salt) })
    await this.ctx.storage.delete('guesses')
    return before !== undefined
  }

  async checkPassword(password: string): Promise<boolean | 'locked'> {
    const now = Date.now()
    const kept = await this.ctx.storage.get<{ count: number; until: number }>('guesses')
    const guesses = kept && kept.until > now ? kept : { count: 0, until: now + LOCKED_FOR }
    if (guesses.count >= MOST_GUESSES) return 'locked'
    // Counted before it is checked, so many at once don't slip through.
    await this.ctx.storage.put('guesses', { ...guesses, count: guesses.count + 1 })
    const known = await this.ctx.storage.get<{ salt: string; hash: string }>('password')
    // Without an account it takes as long, so time doesn't tell either.
    const hash = await scramble(password, known?.salt ?? 'none')
    if (!known || !sameText(hash, known.hash)) return false
    await this.ctx.storage.delete('guesses')
    return true
  }

  async signOutAll() {
    // An older account doesn't have this yet, and is not a new one.
    if ((await this.ctx.storage.get('sessions')) && !(await this.ctx.storage.get('since'))) await this.ctx.storage.put('since', Date.now())
    await this.ctx.storage.delete('sessions')
  }

  // The doors that lead here.

  async ways(): Promise<string[]> {
    return (await this.ctx.storage.get<string[]>('ways')) ?? []
  }

  async addWay(way: string) {
    const ways = await this.ways()
    if (!ways.includes(way)) await this.ctx.storage.put('ways', [...ways, way])
  }

  async isUsed(): Promise<boolean> {
    return (await this.ctx.storage.get('sessions')) !== undefined
  }

  /** What was paid, oldest first, and the orders PayPal hasn't answered for yet. */
  async payments(test: boolean): Promise<{ paid: Payment[]; checked: number; waiting: Waiting }> {
    const [paid, waiting] = await this.#orders()
    return {
      paid: paid.filter((one) => one.test === test),
      checked: (await this.ctx.storage.get<number>('paid-checked')) ?? 0,
      // PayPal's page stops working long before a day has gone by.
      waiting: waiting.filter((one) => one.test === test && Date.now() - one.at < (one.held ? 30 : 1) * DAY),
    }
  }

  async expectOrder(id: string, test: boolean) {
    const [, waiting] = await this.#orders()
    const held = waiting.filter((one) => one.held)
    await this.ctx.storage.put('orders', [...held, ...waiting.filter((one) => !one.held).slice(-4), { id, test, at: Date.now() }])
  }

  /** Writes down what PayPal says about an order. Returns whether money came in that wasn't known. */
  async keepOrder(id: string, test: boolean, said: Awaited<ReturnType<typeof settleOrder>>): Promise<boolean> {
    const [paid, waiting] = await this.#orders()
    const known = paid.some((one) => one.id === id)
    if (known) await this.ctx.storage.put('paid-checked', Date.now())
    if (!said) return false
    if (said.state === 'held') {
      await this.ctx.storage.put('orders', waiting.map((one) => (one.id === id ? { ...one, held: true } : one)))
      return false
    }
    const others = paid.filter((one) => one.id !== id)
    const next = said.state === 'paid' ? [...others, { id, time: said.time, test }] : others
    await this.ctx.storage.put({
      months: next.sort((a, b) => a.time - b.time),
      orders: waiting.filter((one) => one.id !== id),
      'paid-checked': Date.now(),
    })
    return said.state === 'paid' && !known
  }

  async #orders(): Promise<[Payment[], Waiting]> {
    return [(await this.ctx.storage.get<Payment[]>('months')) ?? [], (await this.ctx.storage.get<Waiting>('orders')) ?? []]
  }

  #latest = () => this.#sql.exec<{ rev: number }>('SELECT COALESCE(MAX(rev), 0) AS rev FROM items').one().rev

  /**
   * A device says that only the list of devices is locked here, up to this
   * version. Only they can tell. Anything newer undoes it.
   */
  async setEmpty(cursor: number) {
    if (cursor === this.#latest()) await this.ctx.storage.put('empty-at', cursor)
  }

  /** Nothing would be lost by starting again. */
  async isEmpty(): Promise<boolean> {
    const latest = this.#latest()
    return latest === 0 || (await this.ctx.storage.get('empty-at')) === latest
  }

  async startAgainIfEmpty(): Promise<boolean> {
    if (!(await this.isEmpty())) return false
    await this.startAgain()
    return true
  }

  /** For someone who lost their code. The account stays, empty. */
  async startAgain() {
    this.#sql.exec('DELETE FROM items')
    // They open the old key, which opens nothing any more.
    await this.ctx.storage.delete(['check', 'empty-at', 'wrap', 'kept-key'])
  }

  async deleteAll() {
    await this.ctx.storage.deleteAll()
  }

  async #sessions(): Promise<Sessions> {
    const all = (await this.ctx.storage.get<Sessions>('sessions')) ?? {}
    return Object.fromEntries(Object.entries(all).filter(([, until]) => until > Date.now()))
  }
}
