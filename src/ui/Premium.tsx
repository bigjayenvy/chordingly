import type { ReactNode } from 'react'
import { hasAccounts, useAccount } from '../account/useAccount'
import { CHARGE_FROM, FREE_PUBLISHED } from '../premium/limits'
import { PRICE } from '../premium/plan'
import { isFree, usePremium } from '../premium/usePremium'
import { PremiumMark } from './Icon'
import { chargeDay, Subscribe } from './Subscribe'
import { StepPage } from './AddSong'
import { address } from './useRoute'

/**
 * Around something that is part of premium. Shows it with a short note, or
 * says what it needs in place of it.
 */
export function PartOfPremium({ why, children }: { why: string; children: ReactNode }) {
  const has = usePremium()
  if (!hasAccounts) return children
  if (!has) {
    return (
      <section className="publish-card" aria-label="Part of premium">
        <h2 className="heading">
          <PremiumMark /> This is part of premium
        </h2>
        <p className="body muted">{why}</p>
        <a className="button label" href={address({ screen: 'premium' })}>
          See what's in premium
        </a>
      </section>
    )
  }
  return (
    <>
      {CHARGE_FROM && isFree() && (
        <p className="small muted credits">
          <PremiumMark /> <a href={address({ screen: 'premium' })}>Part of premium</a>. Free for everyone until {chargeDay()}.
        </p>
      )}
      {children}
    </>
  )
}

const FREE = [
  'Play any song',
  'Add as many songs as you like, with a free account',
  'Chord shapes, keys and speed',
  'Pause by itself when you stop playing',
  'One set-list',
  `Publish your first ${FREE_PUBLISHED} songs`,
  'Songs by other players',
]
const PREMIUM = ['Sync your songs and sets across your devices', `Publish more than ${FREE_PUBLISHED} songs you wrote`, 'As many set-lists as you like', 'Share and Play: friends see your screen as you play']
/** Said plainly, so nobody pays for what isn't there yet. */
const LATER = ['Add songs by playing it']

export function PremiumPage() {
  const has = usePremium()
  const { state, plan, sale, toReview } = useAccount()
  return (
    <StepPage title="Premium" intro={toReview !== undefined ? 'You have premium, as you approve songs.' : isFree() ? (CHARGE_FROM ? `Free for everyone until ${chargeDay()}. After that it's US$${PRICE.month} a month.` : 'You don\'t have to pay. All of this is free for everyone right now.') : has ? 'You have premium. Thank you.' : `US$${PRICE.month} for one month at a time.`}>
      <Subscribe />
      <section>
        <h2 className="heading">
          <PremiumMark /> In premium
        </h2>
        <List items={PREMIUM} later={LATER} />
      </section>
      <section>
        <h2 className="heading">Always free</h2>
        <List items={FREE} />
      </section>
      <p className="body muted">
        Nothing is charged unless you pay for it. Whatever you made stays yours. Without premium you keep every song and set-list you have, and can still play them all.
      </p>
      {!has && !plan && !sale && (
        <p className="body">
          {state === 'out' ? (
            <>
              Premium goes with your account. <a href={address({ screen: 'account' })}>Sign in first</a>.
            </>
          ) : (
            "You can't buy premium yet. We'll tell you here when you can."
          )}
        </p>
      )}
    </StepPage>
  )
}

const List = ({ items, later = [] }: { items: string[]; later?: string[] }) => (
  <ul className="reasons body">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
    {later.map((item) => (
      <li key={item}>
        {item} <span className="muted">(coming later)</span>
      </li>
    ))}
  </ul>
)
