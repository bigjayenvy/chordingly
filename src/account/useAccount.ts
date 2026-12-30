import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { GROUP_URL } from '../group/connection'
import { onStored } from '../storage/db'
import { leaveSync, records, startSync } from '../storage/records'
import { clearSetting, readSetting, writeSetting } from '../storage/settings'
import { dropDevice, forgetDevices, touchDevice } from './devices'
import type { Plan, Sale } from '../premium/plan'
import { ON_LIVE_SITE } from './google'
import type { AccountInfo, SyncAnswer, SyncMessage } from './protocol'
import { CLIENT_ID, type Proof } from './signIn'
import { stretch } from './password'
import { sync } from './sync'
import { profileOf } from './useProfile'
import { loadWifiOnly, waitForWifi } from './wifiOnly'
import { makeCheck, makeCode, opens, openVault, readCode, type Vault } from './vault'

/** The same server as for playing together. */
const API = GROUP_URL.replace(/^ws/, 'http')
export const hasAccounts = API !== '' && CLIENT_ID !== '' && (ON_LIVE_SITE || !import.meta.env.VITE_LIVE_SITE)

const AFTER_A_CHANGE = 2000
const EVERY = 5 * 60 * 1000

export type Account = {
  /**
   * new: signed in, and sync was never set up. locked: this device needs the
   * recovery code. on: syncing.
   */
  state: 'loading' | 'out' | 'new' | 'locked' | 'on'
  email: string
  /** Only while syncing is on, to add another device. */
  code?: string
  syncing: boolean
  lastSync?: number
  problem: string
  /** Says which account this is, without saying whose. */
  number?: string
  /** Missing until the server has said so. */
  premium?: boolean
  /** What this person pays, or did, and what they can buy. */
  plan?: Plan
  sale?: Sale
  /** Only for those who approve songs. */
  toReview?: number
  /** Asks the server something about this account. Throws a Refused with its status. */
  call: <T>(method: string, path: string, body?: unknown) => Promise<T>
  /** Whether the server can send codes by email. */
  canEmail: () => Promise<boolean>
  /**
   * Sends a code to an address. With it, the password is set and the player is
   * signed in: to sign up, or when it was forgotten. They throw a Refused.
   */
  sendCode: (email: string) => Promise<void>
  setPassword: (email: string, code: string, password: string) => Promise<void>
  logIn: (email: string, password: string) => Promise<void>
  /** Asks the server again where things stand. */
  refresh: () => Promise<void>
  /** These throw when they fail. */
  setUp: () => Promise<void>
  enterCode: (text: string) => Promise<boolean>
  startAgain: () => Promise<void>
  deleteAccount: () => Promise<void>
  /** The songs stay on this device. */
  signOut: () => Promise<void>
  syncNow: () => void
}

const nothing = async () => {}
export const AccountContext = createContext<Account>({
  state: 'out',
  email: '',
  syncing: false,
  problem: '',
  call: async () => {
    throw new Error('No account')
  },
  canEmail: async () => false,
  sendCode: nothing,
  setPassword: nothing,
  logIn: nothing,
  refresh: nothing,
  setUp: nothing,
  enterCode: async () => false,
  startAgain: nothing,
  deleteAccount: nothing,
  signOut: nothing,
  syncNow: () => {},
})
export const useAccount = () => useContext(AccountContext)

/** Kept on this device only. Without a token the player has to sign in again. */
type Kept = { token: string; email: string; code?: string }

export class Refused extends Error {
  constructor(readonly status: number) {
    super(`The account server answered ${status}`)
  }
}

async function ask<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API}/account${path}`, {
    method,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body !== undefined && { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw new Refused(response.status)
  return (await response.json()) as T
}

type Shown = Pick<Account, 'state' | 'email' | 'code' | 'syncing' | 'lastSync' | 'problem' | 'number' | 'toReview' | 'premium' | 'plan' | 'sale'>
const SIGNED_OUT: Shown = { state: 'out', email: '', code: undefined, syncing: false, lastSync: undefined, problem: '', number: undefined, toReview: undefined, premium: undefined, plan: undefined, sale: undefined }

const UNREACHABLE = "We couldn't reach your account. Check your connection and try again."

/** `onChanged` is called when a sync changed songs or sets on this device. */
export function useAccountState(proof: Proof | false | undefined, onChanged: () => void): Account {
  const [shown, setShown] = useState<Shown>({ ...SIGNED_OUT, state: hasAccounts ? 'loading' : 'out' })
  const changed = useRef(onChanged)
  useEffect(() => {
    changed.current = onChanged
  })

  const account = useMemo(() => {
    let kept: Kept | undefined
    let open: { vault: Vault; check: string } | undefined
    let premium = true
    let busy = false
    let again = false
    let timer = 0
    let toldEmpty = -1
    /** A device that is gone left a key to nothing. */
    let leftover = false
    const show = (by: Partial<Shown>) => setShown((old) => ({ ...old, ...by }))

    async function keep(next?: Kept) {
      kept = next
      if (next) await writeSetting('account', next)
      else await clearSetting('account')
    }

    async function forget() {
      clearTimeout(timer)
      open = undefined
      await keep()
      await leaveSync().catch(() => {})
      await forgetDevices()
      setShown(SIGNED_OUT)
    }

    /** The sign-in ran out. The key stays, so signing in again is enough. */
    async function runOut() {
      clearTimeout(timer)
      open = undefined
      if (kept) await writeSetting('account', { ...kept, token: '' })
      kept = undefined
      setShown({ ...SIGNED_OUT, problem: 'You were signed out. Sign in again to keep syncing.' })
    }

    /** Looks at the account and at what this device holds, and shows where things stand. */
    async function look() {
      if (!kept) return
      const { check, empty, number, toReview, ...info } = await ask<AccountInfo>('GET', '', kept.token)
      // Before anything syncs, so that one account's never ends up in another.
      if (await profileOf(number)) changed.current()
      premium = info.premium !== false
      leftover = Boolean(check && empty)
      show({ number, toReview, premium, plan: info.plan, sale: info.sale })
      const vault = kept.code ? await openVault(kept.code) : undefined
      if (check && vault && (await opens(vault, check))) {
        await startSync(check)
        open = { vault, check }
        show({ state: 'on', code: kept.code, email: kept.email, problem: '' })
        syncSoon(0)
      } else {
        open = undefined
        if (kept.code) {
          // The account was set up again with another key.
          await keep({ token: kept.token, email: kept.email })
        }
        // A key to nothing isn't worth asking for. Turning on sync makes a new one.
        show({ state: check && !empty ? 'locked' : 'new', code: undefined, email: kept.email, problem: '' })
      }
    }

    async function failed(error: unknown) {
      if (error instanceof Refused && error.status === 401) return runOut()
      if (error instanceof Refused && (error.status === 409 || error.status === 402)) return look().catch(() => {})
      if (error instanceof Refused && error.status === 507) {
        return show({ problem: 'Your account is full, so new changes stay on this device. Delete songs you no longer play.' })
      }
      // Without a signal the app works as always, and syncs later.
      show({ problem: navigator.onLine ? "We couldn't sync just now. We'll keep trying." : '' })
    }

    function syncSoon(delay = AFTER_A_CHANGE) {
      clearTimeout(timer)
      if (open) timer = window.setTimeout(() => (waitForWifi() ? syncSoon(EVERY) : syncNow()), delay)
    }

    async function syncOnce(): Promise<boolean> {
      if (!open || !kept) return false
      const { vault, check } = open
      const { token } = kept
      const run = () =>
        sync({ vault, records, receiveOnly: !premium, send: (r) => ask<SyncAnswer>('POST', '/sync', token, { ...r, check } satisfies SyncMessage) })
      // Two tabs must not both do it at once.
      return navigator.locks ? navigator.locks.request('chordingly-sync', run) : run()
    }

    /** Only this device can see that there is nothing in the account but its list of devices. */
    async function tellEmpty() {
      const state = await records.loadState()
      if (!open || !kept || !state || state.cursor === toldEmpty) return
      if (Object.entries(state.known).some(([name, { json }]) => json && !name.startsWith('settings/device:'))) return
      toldEmpty = state.cursor
      await ask('PUT', '/empty', kept.token, { cursor: state.cursor })
    }

    function syncNow() {
      if (!open || !kept) return
      if (busy) return void (again = true)
      if (!navigator.onLine) return
      busy = true
      again = false
      show({ syncing: true })
      touchDevice()
        .then(syncOnce)
        .then((changedHere) => {
          show({ lastSync: Date.now(), problem: '' })
          void tellEmpty().catch(() => {})
          if (changedHere) changed.current()
        }, failed)
        .finally(() => {
          busy = false
          show({ syncing: false })
          syncSoon(again ? 0 : EVERY)
        })
    }

    async function use(code: string, check: string) {
      open = { vault: await openVault(code), check }
      await startSync(check)
      await keep({ ...kept!, code })
      show({ state: 'on', code, problem: '' })
      syncNow()
    }

    /** Signs in with an address and whatever goes with it. */
    async function enter(email: string, path: string, proof: object) {
      const { token } = await ask<{ token: string }>('POST', path, undefined, { email, ...proof })
      const saved = (await readSetting('account')) as Kept | undefined
      await keep({ token, email: email.trim().toLowerCase(), code: saved?.code })
      show({ state: 'loading', email: kept!.email, problem: '' })
      await look().catch(() => show({ problem: UNREACHABLE }))
    }

    return {
      syncNow,
      async call<T>(method: string, path: string, body?: unknown): Promise<T> {
        if (!kept) throw new Error('Not signed in')
        const answer = await ask<T>(method, path, kept.token, body)
        if (path.startsWith('/review/') || (path === '/premium' && method === 'DELETE')) await look()
        return answer
      },
      syncSoon,
      refresh: look,
      canEmail: async () => (await ask<{ email: boolean }>('GET', '/ways')).email,
      sendCode: async (email: string) => void (await ask('POST', '/email', undefined, { email })),
      setPassword: async (email: string, code: string, password: string) =>
        enter(email, '/email/code', { code, password: await stretch(password, email) }),
      logIn: async (email: string, password: string) => enter(email, '/log-in', { password: await stretch(password, email) }),
      async begin(proof: Proof | false | undefined) {
        if (!hasAccounts) return
        await loadWifiOnly()
        const saved = (await readSetting('account')) as Kept | undefined
        try {
          if (proof) {
            const { token } = await ask<{ token: string }>('POST', '/sign-in', undefined, { idToken: proof.idToken, nonce: proof.nonce })
            await keep({ token, email: proof.email, code: saved?.code })
          } else if (saved?.token) {
            kept = saved
            // Show it at once. The rest follows when there is a signal.
            show({ state: saved.code ? 'on' : 'loading', code: saved.code, email: saved.email })
          } else {
            return setShown({ ...SIGNED_OUT, problem: proof === false ? "You weren't signed in. Try again." : '' })
          }
          await look()
        } catch (error) {
          if (error instanceof Refused && error.status === 401) {
            return proof ? setShown({ ...SIGNED_OUT, problem: "Google couldn't sign you in. Try again." }) : runOut()
          }
          if (!kept) return setShown({ ...SIGNED_OUT, problem: UNREACHABLE })
          show({ email: kept.email, problem: kept.code && !navigator.onLine ? '' : UNREACHABLE })
        }
      },
      /** Tries again what couldn't be done without a signal. */
      retry() {
        if (open) syncSoon(0)
        else if (kept) void look().catch(() => {})
      },
      async setUp() {
        const code = makeCode()
        const check = await makeCheck(await openVault(code))
        try {
          // The server refuses if there is something in the account after all.
          if (leftover) await ask('DELETE', '/empty', kept!.token)
          await ask('PUT', '/check', kept!.token, { check })
        } catch (error) {
          // Another device was first.
          if (error instanceof Refused && error.status === 409) return look()
          throw error
        }
        await use(code, check)
      },
      async enterCode(text: string) {
        const code = readCode(text)
        if (!code || !kept) return false
        const { check } = await ask<AccountInfo>('GET', '', kept.token)
        if (!check || !(await opens(await openVault(code), check))) return false
        await use(code, check)
        return true
      },
      async startAgain() {
        await ask('DELETE', '/songs', kept!.token)
        await keep({ token: kept!.token, email: kept!.email })
        await forgetDevices()
        await look()
      },
      async deleteAccount() {
        await ask('DELETE', '', kept!.token)
        await forget()
      },
      async signOut() {
        const token = kept?.token
        if (open && navigator.onLine) {
          // Leaves the list of devices, but nobody waits long for that.
          await dropDevice()
          await Promise.race([syncOnce().catch(() => {}), new Promise((done) => setTimeout(done, 3000))])
        }
        await forget()
        if (token) await ask('POST', '/sign-out', token).catch(() => {})
      },
      stop: () => clearTimeout(timer),
    }
  }, [])

  const begun = useRef(false)
  useEffect(() => {
    // Google's proof works once, so this must not run twice.
    if (!begun.current) void account.begin(proof)
    begun.current = true
    const wake = () => document.visibilityState === 'visible' && account.retry()
    const unwatch = onStored(() => account.syncSoon())
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      unwatch()
      account.stop()
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [account, proof])

  return useMemo(() => {
    const { call, canEmail, sendCode, setPassword, logIn, refresh, setUp, enterCode, startAgain, deleteAccount, signOut, syncNow } = account
    return { ...shown, call, canEmail, sendCode, setPassword, logIn, refresh, setUp, enterCode, startAgain, deleteAccount, signOut, syncNow }
  }, [shown, account])
}
