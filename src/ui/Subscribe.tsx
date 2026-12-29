import { useEffect, useEffectEvent, useState } from 'react'
import { useAccount } from '../account/useAccount'
import { cameFromPayPal, forgetPayPal } from '../premium/comeBack'
import { PRICE, reminder, type Plan } from '../premium/plan'
import { Problem } from './AddSong'
import { address } from './useRoute'

const day = (time: number) => new Date(time).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })
const TRIES = 10

/** What someone pays now, and what comes next. */
export function planText({ state, until, rises }: Plan): string {
  const { first, after, firstMonths } = PRICE
  switch (state) {
    case 'trial':
      return `Your free trial ends on ${day(until)}. After that it's US$${first} a month for ${firstMonths} months, and then US$${after} a month.`
    case 'first':
      return `You pay US$${first} a month until ${day(rises!)}, and US$${after} a month after that. Your next payment is on ${day(until)}.`
    case 'full':
      return `You pay US$${after} a month. Your next payment is on ${day(until)}.`
    case 'ending':
      return `You cancelled. You have premium until ${day(until)}, and won't be charged again.`
    case 'stopped':
      return 'Your premium has ended. Everything you made is still here.'
  }
}

/** Shown on Home and the account page shortly before someone pays more. */
export function PlanReminder() {
  const { plan } = useAccount()
  const about = reminder(plan, Date.now())
  if (!plan || !about) return null
  const text =
    about === 'trial'
      ? `Your free trial ends on ${day(plan.until)}. Then it's US$${PRICE.first} a month.`
      : `From ${day(plan.rises!)}, premium is US$${PRICE.after} a month.`
  return (
    <p className="body plan-reminder" role="note">
      {text} <a href={address({ screen: 'premium' })}>Change or cancel</a>
    </p>
  )
}

/** The button to PayPal, and what someone who paid can do. */
export function Subscribe() {
  const { state, plan, sale, call, refresh } = useAccount()
  const [came] = useState(cameFromPayPal)
  const [waiting, setWaiting] = useState(came === 'back')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [asking, setAsking] = useState(false)
  const paying = plan && plan.state !== 'stopped' && plan.state !== 'ending'

  // PayPal can take a few seconds to say that it is done.
  const look = useEffectEvent(async () => {
    await refresh().catch(() => {})
  })
  const ready = state !== 'loading' && state !== 'out'
  useEffect(() => {
    forgetPayPal()
    if (!waiting || !ready || paying) return
    let tries = 0
    const timer = setInterval(() => {
      if (++tries > TRIES) {
        clearInterval(timer)
        setWaiting(false)
        setProblem("PayPal hasn't told us yet. Nothing is lost: look here again in a few minutes.")
      } else void look()
    }, 2000)
    return () => clearInterval(timer)
  }, [waiting, ready, paying])

  async function start() {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      const { page } = await call<{ page: string }>('POST', '/premium')
      location.assign(page)
    } catch {
      setProblem("We couldn't open PayPal. Check your connection and try again.")
      setBusy(false)
    }
  }

  async function cancel() {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await call('DELETE', '/premium')
      setAsking(false)
    } catch {
      setProblem("We couldn't cancel just now, so your premium goes on. Try again, or cancel it in PayPal under Automatic payments.")
    } finally {
      setBusy(false)
    }
  }

  if (!plan && !sale) return null
  return (
    <section className="panel step" aria-label="Your premium">
      {sale?.test && <p className="small muted">Test mode. No real money moves.</p>}
      {plan && <p className="body">{planText(plan)}</p>}
      {waiting && !paying && (
        <p className="body" role="status">
          Waiting for PayPal…
        </p>
      )}
      {came === 'left' && !plan && <p className="body">You left PayPal, so nothing was started and nothing is charged.</p>}
      {sale && !paying && !waiting && (
        <>
          <p className="body">
            {sale.again
              ? `US$${PRICE.after} a month. The free trial and the lower price are for your first time.`
              : `Free for ${PRICE.trialDays} days. Then US$${PRICE.first} a month for ${PRICE.firstMonths} months, and US$${PRICE.after} a month after that.`}
          </p>
          <button type="button" className="button main label" aria-disabled={busy} onClick={() => void start()}>
            {sale.again ? 'Get premium with PayPal' : 'Start free trial with PayPal'}
          </button>
          <p className="small muted">
            It renews every month until you cancel, which you can do here at any time. Tax may be added. You pay on PayPal's own
            page, and we never see your card.
          </p>
        </>
      )}
      {paying && !asking && (
        <button type="button" className="link label back" onClick={() => setAsking(true)}>
          Cancel premium
        </button>
      )}
      {paying && asking && (
        <div className="step" role="group" aria-label="Cancel premium">
          <p className="body">
            {plan.state === 'trial' ? "Cancel now? You won't be charged anything." : "Cancel now? You won't be charged again."} You keep
            premium until {day(plan.until)}. Everything you made stays yours after that.
          </p>
          <div className="controls-main">
            <button type="button" className="button label" autoFocus onClick={() => setAsking(false)}>
              Keep premium
            </button>
            <button type="button" className="button label" aria-disabled={busy} onClick={() => void cancel()}>
              Cancel it
            </button>
          </div>
        </div>
      )}
      <Problem>{problem}</Problem>
    </section>
  )
}
