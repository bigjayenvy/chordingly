/**
 * The day premium starts to cost money, for the app and the server. Until then
 * everyone has it, and Home says what will change. The terms name this day too.
 */
export const CHARGE_FROM = '2027-02-01'

/** Noon in London, when it is that day nearly everywhere. */
export const isFreeOn = (now: number) => now < Date.parse(`${CHARGE_FROM}T12:00:00Z`)

/** Set-lists anyone can make. Sets made before are always kept. */
export const FREE_SETS = 1
