import { useEffect, useEffectEvent, useState } from 'react'
import { hasAccounts, useAccount } from '../account/useAccount'
import { cameFromPayPal, forgetPayPal, rememberUntil, untilBefore } from '../premium/comeBack'
import { CHARGE_FROM } from '../premium/limits'
import { isFree } from '../premium/usePremium'
import { canPayNow, PRICE, reminder, type Plan } from '../premium/plan'
import { Problem } from './AddSong'
import { PayMarks } from './BrandMark'
import { Icon, PremiumMark } from './Icon'
import { address } from './useRoute'

const day = (time: number) => new Date(time).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })
const TRIES = 10

export const planText = ({ state, until }: Plan) =>
  state === 'paid'
    ? `You have premium until ${day(until)}. It doesn't renew by itself, so you won't be charged again unless you pay for another month.`
    : `Your premium ended on ${day(until)}. Everything you made is still here.`

/** Shown on Home and the account page around the end of a month that was paid. */
export function PlanReminder() {
  const { plan, sale } = useAccount()
  const about = reminder(plan, Date.now())
  if (!plan || !about || !sale) return null
  return (
    <p className="body plan-reminder" role="note">
      {about === 'ends' ? `Your premium ends on ${day(plan.until)}.` : `Your premium ended on ${day(plan.until)}.`}{' '}
      <a href={address({ screen: 'premium' })}>Pay for another month</a>
    </p>
  )
}

/** On Home: what there is beyond playing, for whoever doesn't have it yet. */
export function MoreForYou() {
  const { state, email, plan, toReview } = useAccount()
  // Not known for a moment after the app opens.
  if (!hasAccounts || (state === 'loading' && !email)) return null
  if (state === 'out') {
    return (
      <a className="button label more-for-you" href={address({ screen: 'account', signUp: true })}>
        Sign Up for more
      </a>
    )
  }
  // Those who approve songs have premium already.
  if (toReview !== undefined || plan?.state === 'paid') return null
  return (
    <a className="button label more-for-you" href={address({ screen: 'premium' })}>
      <PremiumMark /> Upgrade to Premium
    </a>
  )
}

/** For everyone, before premium stops being free. */
export function ChargeNotice() {
  const { toReview } = useAccount()
  if (!CHARGE_FROM || !hasAccounts || !isFree() || toReview !== undefined) return null
  return (
    <p className="body plan-reminder notice" role="note">
      {chargeText(CHARGE_FROM)} <a href={address({ screen: 'premium' })}>What changes</a>{' '}
      · <a href={address({ screen: 'terms' })}>New terms</a>
    </p>
  )
}

/** The day premium starts to cost money, in the player's own way of writing it. */
export const chargeDay = (from = CHARGE_FROM) => day(Date.parse(`${from}T12:00:00`))
export const chargeText = (from: string) =>
  `From ${chargeDay(from)}, premium is US$${PRICE.month} a month.`

const Price = () => (
  <>
    <p className="pass-head">
      <span className="label">Premium pass</span>
      <span className="chip small">1 month, no auto-renew</span>
    </p>
    <div>
      <p className="title">US${PRICE.month} a month</p>
      <p className="body muted">You pay for one month at a time.</p>
    </div>
  </>
)

/** The price, without a way to pay it. */
const FreePass = () => (
  <section className="panel step pass" aria-label="Premium pass">
    <Price />
    <p className="pass-free label">
      <Icon name="gift" /> Free for you right now
    </p>
    <div className="pay-with">
      <PayMarks />
      <p className="small muted">You can't pay yet, and you don't need to. We'll tell you at least 30 days before that changes.</p>
    </div>
  </section>
)

/** The button to PayPal, and until when someone has paid. */
export function Subscribe() {
  const { state, plan, sale, toReview, call, refresh } = useAccount()
  const [came] = useState(cameFromPayPal)
  // Paying early adds a month, so what counts is that the end has moved.
  const [before] = useState(untilBefore)
  const [waiting, setWaiting] = useState(came === 'back')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const arrived = came === 'back' && Boolean(sale?.held || (plan && plan.until > before))

  // PayPal can take a few seconds to say that it is done.
  const look = useEffectEvent(async () => {
    await refresh().catch(() => {})
  })
  const ready = state !== 'loading' && state !== 'out'
  useEffect(() => {
    forgetPayPal()
    if (!waiting || !ready || arrived) return
    let tries = 0
    const timer = setInterval(() => {
      if (++tries > TRIES) {
        clearInterval(timer)
        setWaiting(false)
        setProblem("PayPal hasn't confirmed a payment. If you did pay, look here again in a few minutes before you try again.")
      } else void look()
    }, 2000)
    return () => clearInterval(timer)
  }, [waiting, ready, arrived])

  async function start() {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      const { page } = await call<{ page: string }>('POST', '/premium')
      rememberUntil(plan?.until ?? 0)
      location.assign(page)
    } catch {
      setProblem("We couldn't open PayPal. Check your connection and try again.")
      setBusy(false)
    }
  }

  // While it is free there is nothing to buy, but people may know what it is worth.
  if (!plan && !sale) return isFree() && toReview === undefined ? <FreePass /> : null
  const checking = waiting && !arrived
  return (
    <section className="panel step pass" aria-label="Your premium">
      {sale?.test && <p className="small muted">Test mode. No real money moves.</p>}
      {plan && <p className="body">{planText(plan)}</p>}
      {checking && (
        <p className="body" role="status">
          Waiting for PayPal…
        </p>
      )}
      {sale?.held && (
        <p className="body" role="status">
          PayPal is still checking your payment. Your premium starts by itself when it's done, so there's no need to pay again.
        </p>
      )}
      {came === 'left' && <p className="body">You left PayPal, so nothing is charged.</p>}
      {sale && !sale.held && !checking && canPayNow(plan, Date.now()) && (
        <>
          <Price />
          <button type="button" className="button main label" aria-disabled={busy} onClick={() => void start()}>
            {!busy && <Icon name="lock" />} {busy ? 'One moment…' : `Pay US$${PRICE.month}`}
          </button>
          <div className="pay-with">
            <PayMarks />
            <p className="small muted">By card or with PayPal, on PayPal's own page. We never see your card. It doesn't renew by itself.</p>
          </div>
        </>
      )}
      <Problem>{problem}</Problem>
    </section>
  )
}
