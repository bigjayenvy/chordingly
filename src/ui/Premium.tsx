import type { ReactNode } from 'react'
import { hasAccounts, useAccount } from '../account/useAccount'
import { FREE_FOR_ALL } from '../premium/limits'
import { usePremium } from '../premium/usePremium'
import { Subscribe } from './Subscribe'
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
        <h2 className="heading">This is part of premium</h2>
        <p className="body muted">{why}</p>
        <a className="button label" href={address({ screen: 'premium' })}>
          See what's in premium
        </a>
      </section>
    )
  }
  return (
    <>
      {FREE_FOR_ALL && (
        <p className="small muted credits">
          <a href={address({ screen: 'premium' })}>Part of premium</a>. Free for everyone while we test Chordingly.
        </p>
      )}
      {children}
    </>
  )
}

const FREE = [
  'Play any song, and add as many as you like',
  'Chord shapes, keys and speed',
  'Pause by itself when you stop playing',
  'One set-list',
  'Play together, as the leader or a friend',
  'Songs by other players',
]
const PREMIUM = ['Sync your songs and sets across your devices', 'Publish songs you wrote', 'As many set-lists as you like']
/** Said plainly, so nobody pays for what isn't there yet. */
const LATER = ['Add songs by playing it']

export function PremiumPage() {
  const has = usePremium()
  const { state, plan, sale, toReview } = useAccount()
  return (
    <StepPage title="Premium" intro={toReview !== undefined ? 'You have premium, as you approve songs.' : FREE_FOR_ALL ? 'Free for everyone while we test Chordingly.' : has ? 'You have premium. Thank you.' : ''}>
      <Subscribe />
      <section>
        <h2 className="heading">In premium</h2>
        <List items={PREMIUM} later={LATER} />
      </section>
      <section>
        <h2 className="heading">Always free</h2>
        <List items={FREE} />
      </section>
      <p className="body muted">
        Whatever you made stays yours. Without premium you keep every song and set-list you have, and can still play them all.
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
