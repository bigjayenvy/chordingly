import { DurableObject } from 'cloudflare:workers'
import {
  LONGEST_ITEM,
  MOST_CHANGES,
  type AccountInfo,
  type Change,
  type Item,
  type SyncAnswer,
  type SyncMessage,
} from '../../src/account/protocol'
import { cleanSong, cleanText, LONGEST_REASON } from '../../src/published/protocol'
import { FREE_FOR_ALL } from '../../src/premium/limits'
import { isPaid, planOf, type Paid } from '../../src/premium/plan'
import { cancelSubscription, canSell, isLive, readSubscription, startSubscription, type PayPalEnv } from './paypal'
import { whoSignedIn, type SignInEnv } from './google'
import type { Shelf } from './shelf'

// One Account for each person. It holds locked records it can't read, and not
// the person's name or email.

export type AccountEnv = SignInEnv & PayPalEnv & {
  ACCOUNTS: DurableObjectNamespace<Account>
  SHELF: DurableObjectNamespace<Shelf>
  /** The account numbers of those who approve songs, with spaces between. */
  REVIEWERS: string
  /** Accounts that have premium without paying, such as testers. */
  PREMIUM_ACCOUNTS: string
  /** For the tests: more reviewers, and accounts the limits hold for already. */
  TEST_REVIEWERS?: string
  TEST_LIMITED?: string
}

const DAY = 24 * 60 * 60 * 1000
const SIGNED_IN_FOR = 90 * DAY
const MOST_SESSIONS = 20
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
    const person = await whoSignedIn(idToken, nonce, env)
    if (!person) return refuse(401, 'Not signed in')
    const userId = await digest(`google:${person}`)
    const secret = hex(crypto.getRandomValues(new Uint8Array(32)))
    await account(env, userId).signIn(await digest(secret))
    return answer({ token: `${userId}.${secret}` })
  }

  const [, userId, secret] = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})\.([0-9a-f]{64})$/) ?? []
  if (!userId || !secret) return refuse(401, 'Not signed in')
  const session = await digest(secret)
  const mine = account(env, userId)
  if (!(await mine.isSignedIn(session))) return refuse(401, 'Not signed in')

  const isIn = (list = '') => list.split(' ').includes(userId)
  const reviewer = isIn(env.REVIEWERS) || isIn(env.TEST_REVIEWERS)
  const limited = isIn(env.TEST_LIMITED)
  const free = (FREE_FOR_ALL && !limited) || reviewer || isIn(env.PREMIUM_ACCOUNTS)
  let paid = await mine.paid()
  const premium = free || isPaid(paid, Date.now())
  // In test mode, and while it is free for all, only for those who try it out.
  const selling = canSell(env) && (reviewer || limited || (isLive(env) && !FREE_FOR_ALL))
  const shelf = theShelf(env)
  const [, source] = what.match(/^DELETE \/account\/published\/([\w-]{1,64})$/) ?? []
  if (source) {
    await shelf.takeBack(userId, source)
    return answer({})
  }
  const [, id] = what.match(/^POST \/account\/review\/(pub-[0-9a-f-]{36})$/) ?? []
  if (id && reviewer) {
    const { version, yes, reason, stop } = (await body()) ?? {}
    const why = cleanText(reason, LONGEST_REASON)
    if (typeof yes !== 'boolean' || (!yes && !why)) return refuse(400, 'Not understood')
    if (stop === true && !yes) await shelf.stopWriter(id, why)
    else if (version === undefined) await shelf.answerReports(id, yes, why)
    else if (typeof version !== 'number') return refuse(400, 'Not understood')
    else if (!(await shelf.decide(id, version, yes, why))) return refuse(409, 'Changed')
    return answer({})
  }

  const [, stopped] = what.match(/^DELETE \/account\/stopped\/([0-9a-f]{64})$/) ?? []
  if (stopped && reviewer) {
    await shelf.letPublish(stopped)
    return answer({})
  }

  switch (what) {
    case 'GET /account':
      if (canSell(env)) paid = await lookAtPayPal(env, mine, userId)
      return answer({
        check: await mine.check(),
        number: userId,
        premium: free || isPaid(paid, Date.now()),
        ...(paid && { plan: planOf(paid, Date.now()) }),
        ...(selling && { sale: { test: !isLive(env), again: paid !== undefined } }),
        ...(reviewer && { toReview: await shelf.waitingCount() }),
      } satisfies AccountInfo)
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
      if (!premium && !songs.some((m) => m.source === source)) return refuse(402, 'Premium')
      return (await shelf.submit(userId, source, clean)) ? answer({}) : refuse(429, 'Too many')
    }
    case 'GET /account/review':
      return reviewer ? answer(await shelf.toReview()) : refuse(404, 'Not found')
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
      paid = await lookAtPayPal(env, mine, userId, true)
      if (paid?.active) return refuse(409, 'Already paid')
      try {
        const again = paid !== undefined
        const { id, page } = await startSubscription(env, shelf, userId, request.headers.get('Origin')!, again)
        await mine.expectPayment(id, again)
        return answer({ page })
      } catch (error) {
        console.error(String(error))
        return refuse(502, 'PayPal')
      }
    }
    case 'DELETE /account/premium':
      return (await stopPaying(env, mine, userId)) ? answer({}) : refuse(502, 'PayPal')
    case 'POST /account/sign-out':
      await mine.signOut(session)
      return answer({})
    case 'DELETE /account/songs':
      await mine.startAgain()
      return answer({})
    case 'DELETE /account':
      // Nobody may go on paying for an account that is gone.
      if (!(await stopPaying(env, mine, userId))) return refuse(502, 'PayPal')
      await shelf.takeBack(userId)
      await mine.deleteAll()
      return answer({})
  }
  return refuse(404, 'Not found')
}

/** PayPal is asked again after this long, or once a payment should have come in. */
const FRESH = 6 * 60 * 60 * 1000

/** Brings what we know about someone's payments up to date. */
async function lookAtPayPal(env: AccountEnv, mine: DurableObjectStub<Account>, number: string, now = false): Promise<Paid | undefined> {
  const { paid, checked, waiting } = await mine.payments()
  try {
    // Someone may have agreed twice, in two tabs. They pay for one.
    let latest = paid
    for (const { id, again } of waiting) {
      const found = await readSubscription(env, id, number, again)
      if (!found) continue
      if (found.active && latest?.active) await cancelSubscription(env, id)
      else latest = found
      await mine.keepPayment(latest!, id)
    }
    if (latest !== paid) return latest
    const due = paid?.active && (Date.now() - checked > FRESH || (paid.next !== undefined && paid.next < Date.now() && Date.now() - checked > 60_000))
    if (paid && (due || now)) {
      const found = await readSubscription(env, paid.id, number, paid.again)
      if (found) await mine.keepPayment(found)
      return found ?? paid
    }
  } catch (error) {
    // PayPal can be away for a while. What we knew still counts.
    console.error(String(error))
  }
  return paid
}

/** Returns whether nothing more will be charged. */
async function stopPaying(env: AccountEnv, mine: DurableObjectStub<Account>, number: string): Promise<boolean> {
  const paid = canSell(env) ? await lookAtPayPal(env, mine, number, true) : undefined
  if (!paid?.active) return !(await mine.paid())?.active
  try {
    await cancelSubscription(env, paid.id)
    const now = await readSubscription(env, paid.id, number, paid.again)
    await mine.keepPayment(now && !now.active ? now : { ...paid, active: false })
    return true
  } catch (error) {
    console.error(String(error))
    return false
  }
}

export const theShelf = (env: AccountEnv) => env.SHELF.get(env.SHELF.idFromName('published'))
const account = (env: AccountEnv, userId: string) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(userId))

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
type Waiting = { id: string; again: boolean; at: number }[]

export class Account extends DurableObject<AccountEnv> {
  #sql = this.ctx.storage.sql

  async signIn(session: string) {
    this.#sql.exec('CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)')
    this.#sql.exec('CREATE INDEX IF NOT EXISTS by_rev ON items (rev)')
    const others = Object.entries(await this.#sessions()).slice(1 - MOST_SESSIONS)
    await this.ctx.storage.put('sessions', { ...Object.fromEntries(others), [session]: Date.now() + SIGNED_IN_FOR })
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

  paid() {
    return this.ctx.storage.get<Paid>('paid')
  }

  async payments(): Promise<{ paid?: Paid; checked: number; waiting: Waiting }> {
    const waiting = (await this.ctx.storage.get<Waiting>('waiting')) ?? []
    return {
      paid: await this.paid(),
      checked: (await this.ctx.storage.get<number>('paid-checked')) ?? 0,
      // PayPal's page stops working long before this.
      waiting: waiting.filter(({ at }) => Date.now() - at < DAY),
    }
  }

  async expectPayment(id: string, again: boolean) {
    const { waiting } = await this.payments()
    await this.ctx.storage.put('waiting', [...waiting.slice(-4), { id, again, at: Date.now() }])
  }

  /** `arrived` is one that need not be waited for any more. */
  async keepPayment(paid: Paid, arrived?: string) {
    const { waiting } = await this.payments()
    await this.ctx.storage.put({ paid, 'paid-checked': Date.now(), waiting: waiting.filter(({ id }) => id !== arrived) })
  }

  /** For someone who lost their code. The account stays, empty. */
  async startAgain() {
    this.#sql.exec('DELETE FROM items')
    await this.ctx.storage.delete('check')
  }

  async deleteAll() {
    await this.ctx.storage.deleteAll()
  }

  async #sessions(): Promise<Sessions> {
    const all = (await this.ctx.storage.get<Sessions>('sessions')) ?? {}
    return Object.fromEntries(Object.entries(all).filter(([, until]) => until > Date.now()))
  }
}
