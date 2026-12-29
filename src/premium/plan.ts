// What premium costs, for the app and the server. Dollars, before any tax.

export const PRICE = { trialDays: 7, first: 5, firstMonths: 6, after: 15 }

export type Plan = {
  /**
   * trial: free for now. first: the lower price. full: the usual price.
   * ending: cancelled, but paid for until `until`. stopped: no longer paid.
   */
  state: 'trial' | 'first' | 'full' | 'ending' | 'stopped'
  /** The next payment, or the end. */
  until: number
  /** When the usual price starts, for someone who pays less now. */
  rises?: number
}

/** What this person can buy. */
export type Sale = {
  /** PayPal's test mode, where no real money moves. */
  test: boolean
  /** They had the trial and the lower price before. */
  again: boolean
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

/** What PayPal said about a subscription, as far as it matters. */
export type Paid = {
  id: string
  /** Without the trial and the lower price. */
  again: boolean
  active: boolean
  start: number
  /** The next payment PayPal plans. Missing once it is cancelled. */
  next?: number
  /** The last time money was paid. */
  paid?: number
}

const trialEnd = ({ start, again }: Paid) => (again ? start : start + PRICE.trialDays * DAY)
const paidUntil = (paid: Paid) => Math.max(trialEnd(paid), paid.paid ? addMonths(paid.paid, 1) : 0)

export const isPaid = (paid: Paid | undefined, now: number) => Boolean(paid && (paid.active || now < paidUntil(paid)))

export function planOf(paid: Paid, now: number): Plan {
  if (!paid.active) return { state: now < paidUntil(paid) ? 'ending' : 'stopped', until: paidUntil(paid) }
  const until = paid.next ?? paidUntil(paid)
  if (paid.again) return { state: 'full', until }
  const rises = addMonths(trialEnd(paid), PRICE.firstMonths)
  if (now < trialEnd(paid)) return { state: 'trial', until: trialEnd(paid), rises }
  return now < rises ? { state: 'first', until, rises } : { state: 'full', until }
}

/** Worth a reminder: a payment that is new, or higher than people are used to. */
export function reminder(plan: Plan | undefined, now: number): 'trial' | 'rises' | undefined {
  if (plan?.state === 'trial' && plan.until - now < 3 * DAY) return 'trial'
  if (plan?.state === 'first' && plan.rises! - now < 14 * DAY) return 'rises'
  return undefined
}
