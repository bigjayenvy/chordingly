import type { ReactNode } from 'react'
import { hasAccounts, useAccount } from '../account/useAccount'
import { CHARGE_FROM, FREE_PUBLISHED } from '../premium/limits'
import { PRICE } from '../premium/plan'
import { isFree, usePremium } from '../premium/usePremium'
import { Icon, type IconName, PremiumMark } from './Icon'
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

type Item = [IconName, string]
const FREE: Item[] = [
  ['playCircle', 'Play any song'],
  ['plusCircle', 'Add as many songs as you like, with a free account'],
  ['chords', 'Chord shapes, keys and speed'],
  ['pauseCircle', 'Pause by itself when you stop playing'],
  ['set', 'One set-list'],
  ['publish', `Publish your first ${FREE_PUBLISHED} songs`],
  ['person', 'An artist page, stories and gig posters'],
  ['together', 'Songs by other players'],
]
const PREMIUM: Item[] = [
  ['cloud', 'Sync your songs and sets across your devices'],
  ['publish', `Publish more than ${FREE_PUBLISHED} songs you wrote`],
  ['list', 'As many set-lists as you like'],
  ['screen', 'Share and Play: friends see your screen as you play'],
]
/** Said plainly, so nobody pays for what isn't there yet. */
const LATER: Item[] = [['mic', 'Add songs by playing it']]

export function PremiumPage() {
  const has = usePremium()
  const { state, plan, sale, toReview } = useAccount()
  return (
    <StepPage className="premium" title={<>Premium <Icon name="crown" /></>} screen="Premium" intro={toReview !== undefined ? 'You have premium, as you approve songs.' : isFree() ? (CHARGE_FROM ? `Free for everyone until ${chargeDay()}. After that it's US$${PRICE.month} a month.` : 'You don\'t have to pay. All of this is free for everyone right now.') : has ? 'You have premium. Thank you.' : `US$${PRICE.month} for one month at a time.`}>
      {isFree() && !CHARGE_FROM && toReview === undefined && (
        <p className="free-now label">
          <Icon name="gift" /> Free access period
        </p>
      )}
      <Subscribe />
      <section className="in-premium">
        <h2 className="heading">
          <PremiumMark /> In premium
        </h2>
        <List items={PREMIUM} later={LATER} />
      </section>
      <section className="always-free">
        <h2 className="heading">
          <Icon name="done" /> Always free
        </h2>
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

const List = ({ items, later = [] }: { items: Item[]; later?: Item[] }) => (
  <ul className="icon-list body">
    {[...items, ...later].map((item) => (
      <li key={item[1]}>
        <Icon name={item[0]} />
        <span>
          {item[1]} {later.includes(item) && <span className="chip small">Coming later</span>}
        </span>
      </li>
    ))}
  </ul>
)
