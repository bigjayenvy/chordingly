// What the app and the server tell each other about an account. Everything a
// player made is locked before it is sent, so the server can't read any of it.

import type { Plan, Sale } from '../premium/plan'

/** A locked record. Its id says nothing about what is inside. */
export type Item = { id: string; rev: number; data: string }
/** `base` is the version this device last saw, or 0 for something new. */
export type Change = { id: string; data: string; base: number }

export type SyncRequest = { cursor: number; changes: Change[] }
/** `check` shows which key this device has, as an account can be set up again with another. */
export type SyncMessage = SyncRequest & { check: string }
export type SyncAnswer = {
  /** New versions of the changes that were taken. The others clashed. */
  accepted: Record<string, number>
  /** Everything newer than the cursor. */
  items: Item[]
  cursor: number
  more: boolean
}

/** The recovery code, locked with a password. */
export type Wrap = { salt: string; data: string }

/** Ways to open the songs on a new device without another one. */
export type Unlocks = {
  password?: Wrap
  /** The player let us keep the code, to give it to whoever can read their email. */
  email?: boolean
}

export type AccountInfo = {
  /** Something only the right key can open. Missing until sync is set up. */
  check?: string
  /** Nothing is locked in it but the list of devices, so there is nothing to unlock. */
  empty?: boolean
  unlocks?: Unlocks
  /** This account's number. It says nothing about who the person is. */
  number: string
  premium: boolean
  /** What this person pays, or did. */
  plan?: Plan
  /** Missing when there is nothing to buy. */
  sale?: Sale
  /** Only for reviewers: how many songs and reports wait for them. */
  toReview?: number
}

/**
 * A new device that asks the player's others for the recovery code. They fill
 * this in, one after the other. See unlock.ts.
 */
export type Asked = {
  /** Missing when nobody asks. */
  id?: string
  promise?: string
  /** The key of the device that answers. */
  helper?: string
  /** Then the new one's own, and what it is, locked. */
  key?: string
  nonce?: string
  about?: string
  /** The recovery code, locked. */
  code?: string
  no?: true
}

export const MOST_CHANGES = 50
export const LONGEST_ITEM = 400_000
/** Changes sent at once stay below this, unless one alone is longer. */
export const LONGEST_REQUEST = 800_000
