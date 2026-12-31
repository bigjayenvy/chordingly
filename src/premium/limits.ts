/**
 * The day premium starts to cost money, such as '2027-05-01'. Empty while it is
 * free without an end. Once set, Home says what will change, and the terms have
 * to name the same day. The terms promise 30 days' notice.
 */
export const CHARGE_FROM: string = ''

/** Noon in London, when it is that day nearly everywhere. */
export const isFreeOn = (now: number, from = CHARGE_FROM) => !from || now < Date.parse(`${from}T12:00:00Z`)

/** Songs anyone can publish. Those that are up or waiting count, and each can be corrected for free. */
export const FREE_PUBLISHED = 10

/** Set-lists anyone can make. Sets made before are always kept. */
export const FREE_SETS = 1
