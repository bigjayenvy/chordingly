// What premium costs, for the app and the server. Dollars.

export const PRICE = { month: 9 }

export type Plan = {
  /** paid: has premium until `until`. stopped: it ran out then. */
  state: 'paid' | 'stopped'
  until: number
}

/** What this person can buy. */
export type Sale = {
  /** PayPal's test mode, where no real money moves. */
  test: boolean
  /** PayPal still holds a payment, so nobody should pay a second time. */
  held?: boolean
}

const DAY = 24 * 60 * 60 * 1000

/** The same day in a later month, or the last day of a shorter one. */
export function addMonths(time: number, months: number): number {
  const date = new Date(time)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  date.setUTCDate(Math.min(day, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()))
  return date.getTime()
}

/** One payment, for one month. */
export type Payment = {
  /** The order's number at PayPal. */
  id: string
  time: number
  /** Made in PayPal's test mode. It counts only there. */
  test: boolean
}

/** Until when these payments last. Paying early loses no days. */
export function paidUntil(payments: Payment[]): number | undefined {
  let until: number | undefined
  for (const { time } of [...payments].sort((a, b) => a.time - b.time)) until = addMonths(Math.max(until ?? 0, time), 1)
  return until
}

export function planOf(payments: Payment[], now: number): Plan | undefined {
  const until = paidUntil(payments)
  return until === undefined ? undefined : { state: now < until ? 'paid' : 'stopped', until }
}

/** Someone who has paid can pay for the next month from a week before the end. */
export const canPayNow = (plan: Plan | undefined, now: number) => plan?.state !== 'paid' || plan.until - now < 7 * DAY

/** Nothing renews by itself, so people hear it shortly before and after the end. */
export function reminder(plan: Plan | undefined, now: number): 'ends' | 'ended' | undefined {
  if (!plan) return undefined
  if (now < plan.until) return plan.until - now < 3 * DAY ? 'ends' : undefined
  return now - plan.until < 7 * DAY ? 'ended' : undefined
}
