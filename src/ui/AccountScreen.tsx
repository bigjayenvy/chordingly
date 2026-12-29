import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { goToGoogle } from '../account/signIn'
import { hasAccounts, useAccount } from '../account/useAccount'
import type { Profile } from '../account/useProfile'
import { FREE_FOR_ALL } from '../premium/limits'
import { listed } from '../published/protocol'
import type { SetList } from '../songs/sets'
import type { Song } from '../songs/types'
import type { Theme } from '../theme/theme'
import { Problem, TextField } from './AddSong'
import { Icon, type IconName } from './Icon'
import { ProfileCard } from './ProfileCard'
import { SetLinks } from './SetsPage'
import { SongLinks } from './SongList'
import { TopBar } from './TopBar'
import { useScreen } from './useScreen'
import { CopyButton, QrCode } from './QrCode'
import { usePremium } from '../premium/usePremium'
import { AgreeBySigningIn } from './Legal'
import { PartOfPremium } from './Premium'
import { address } from './useRoute'

/** Where a scanned code waits while the player signs in. This tab only. */
export const KEY_WAITING = 'key-waiting'

const TRY_AGAIN = "That didn't work. Check your connection and try again."

type Props = {
  profile: Profile
  onProfile: (next: Profile) => Promise<void>
  theme: Theme
  onTheme: (theme: Theme) => void
  sets: SetList[]
  /** The player's own. */
  songs: Song[]
  recent: Song[]
}

export function AccountScreen({ profile, onProfile, theme, onTheme, sets, songs, recent }: Props) {
  useScreen('Your account')
  const { state, email, problem, syncing, lastSync, toReview, number } = useAccount()
  const signedIn = state !== 'loading' && state !== 'out'
  const premium = usePremium()

  return (
    <main className="page ready">
      <TopBar at="account" theme={theme} onTheme={onTheme} />
      <h1 className="title">Your account</h1>
      <Problem>{problem}</Problem>
      <ProfileCard profile={profile} onProfile={onProfile} theme={theme} onTheme={onTheme}>
        {signedIn && (
          <p className="small muted">
            Signed in as <span className="email">{email || 'your Google account'}</span>
          </p>
        )}
        {state === 'on' && (
          <p className="small muted" role="status">
            {!premium ? 'Sync is paused' : syncing ? 'Syncing…' : lastSync ? `Last synced at ${clock(lastSync)}` : "We'll sync when you have a signal"}
          </p>
        )}
        {hasAccounts && state === 'out' && <p className="small muted">Not signed in</p>}
      </ProfileCard>

      {hasAccounts && state === 'out' && <SignIn />}
      {state === 'new' && (
        <PartOfPremium why="Sync keeps your songs and sets the same on every device. Without it, they stay safe on this one.">
          <SetUp />
        </PartOfPremium>
      )}
      {state === 'locked' && <EnterCode />}
      {state === 'on' && <Synced />}
      {Boolean(toReview) && (
        <a className="button label" href={address({ screen: 'review' })}>
          Songs to approve: {toReview}
        </a>
      )}
      {signedIn && <Plan />}

      <Few name="Your set-lists" icon="set" all={sets} none="No set-lists yet.">
        {(some) => <SetLinks sets={some} />}
      </Few>
      <Few name="Your songs" icon="song" all={songs} none="Songs you add show here.">
        {(some) => <SongLinks songs={some.map(listed)} />}
      </Few>
      <Few name="Played last" icon="clock" all={recent} none="Songs you play show here.">
        {(some) => <SongLinks songs={some.map(listed)} />}
      </Few>

      {signedIn && <Leave />}
      {signedIn && number && <p className="small muted account-number">Account number: {number}</p>}
    </main>
  )
}

/** What someone pays for. While everything is free for all, nobody does. */
function Plan() {
  const has = usePremium()
  return (
    <section className="card">
      <h2 className="heading">Your plan: {has && !FREE_FOR_ALL ? 'Premium' : 'Free'}</h2>
      {has && FREE_FOR_ALL && <p className="body muted">Everything in premium is free while we test Chordingly.</p>}
      <a className="link label back" href={address({ screen: 'premium' })}>
        See what's in premium
      </a>
    </section>
  )
}

const FEW = 3

/** The first of a list, and the rest when asked. */
function Few<T>({ name, icon, all, none, children }: {
  name: string
  icon: IconName
  all: T[]
  none: string
  children: (some: T[]) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <section className="card" aria-label={name}>
      <h2 className="heading with-icon">
        <Icon name={icon} /> {name}
        {all.length > 0 && ` (${all.length})`}
      </h2>
      {all.length ? children(open ? all : all.slice(0, FEW)) : <p className="body muted">{none}</p>}
      {all.length > FEW && (
        <button type="button" className="link label back" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show fewer' : `Show all ${all.length}`}
        </button>
      )}
    </section>
  )
}

function SignIn() {
  return (
    <section className="card" aria-label="Sign in">
      <p className="body">Keep your songs and sets the same on every device.</p>
      <p className="body muted">
        Your songs are locked on your device before they are sent, so nobody else can read them. That includes us.
      </p>
      <button type="button" className="button main label" onClick={goToGoogle}>
        Continue with Google
      </button>
      <AgreeBySigningIn />
      <p className="body muted">You don't need an account to play, add songs or make sets.</p>
    </section>
  )
}

/** Runs something that needs the server, once at a time, and says if it failed. */
function useWork() {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const run = (work: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    work()
      .catch(() => setFailed(true))
      .finally(() => setBusy(false))
  }
  return { busy, run, problem: failed ? TRY_AGAIN : '' }
}

function SetUp() {
  const { setUp } = useAccount()
  const { busy, run, problem } = useWork()
  return (
    <section className="card">
      <h2 className="heading">Turn on sync</h2>
      <p className="body muted">
        You'll get a recovery code. It's the only key to your songs, so keep it somewhere safe. We can't look it up for you.
      </p>
      <Problem>{problem}</Problem>
      <button type="button" className="button main label" aria-disabled={busy} onClick={() => run(setUp)}>
        Turn on sync
      </button>
    </section>
  )
}

function EnterCode() {
  const { enterCode, startAgain } = useAccount()
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(false)
  const [lost, setLost] = useState(false)
  const { busy, run, problem } = useWork()
  const enter = (text: string) => run(async () => setWrong(!(await enterCode(text))))

  // Scanned from another device, perhaps before signing in.
  const enterWaiting = useEffectEvent(() => {
    const waiting = sessionStorage.getItem(KEY_WAITING)
    sessionStorage.removeItem(KEY_WAITING)
    if (!waiting) return
    setCode(waiting)
    enter(waiting)
  })
  useEffect(() => enterWaiting(), [])

  return (
    <section className="card">
      <h2 className="heading">Unlock your songs</h2>
      <p className="body muted">
        On a device that already syncs, open Your account and choose Add a device. Scan the code with this one, or type your
        recovery code here.
      </p>
      <form
        className="step"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          enter(code)
        }}
      >
        <TextField
          name="Recovery code"
          placeholder="7 groups of letters and numbers"
          value={code}
          problem={wrong ? "That code doesn't open your songs. Check each group." : problem}
          onChange={(next) => {
            setWrong(false)
            setCode(next)
          }}
        />
        <button className="button main label" aria-disabled={busy}>
          Unlock
        </button>
      </form>
      {lost ? (
        <Sure
          question="Without the code, the songs in your account can't be opened by anyone. Start again with the songs on this device? The locked ones will be deleted."
          yes="Start again"
          onYes={startAgain}
          onNo={() => setLost(false)}
        />
      ) : (
        <button type="button" className="link label back" onClick={() => setLost(true)}>
          I lost my code
        </button>
      )}
    </section>
  )
}

function Synced() {
  const { code = '', syncNow } = useAccount()
  const premium = usePremium()
  const [adding, setAdding] = useState(false)
  const [shown, setShown] = useState(false)
  return (
    <section className="card">
      <h2 className="heading with-icon">
        <Icon name="sync" /> {premium ? 'Sync is on' : 'Sync is paused'}
      </h2>
      {!premium && (
        <p className="body muted">
          Sending changes is <a href={address({ screen: 'premium' })}>part of premium</a>. What you make here stays safe on this
          device, and you can still get everything that's already in your account.
        </p>
      )}
      <button type="button" className="button label" onClick={syncNow}>
        <Icon name="sync" /> Sync now
      </button>
      <h3 className="label with-icon">
        <Icon name="lock" /> Your recovery code
      </h3>
      <p className="body muted">
        Write it down or save it somewhere safe. If you lose this code and all your devices, your synced songs can't be opened
        again.
      </p>
      {shown && <p className="sheet recovery-code">{code}</p>}
      <div className="controls-main">
        <button type="button" className="button label" onClick={() => setShown(!shown)}>
          {shown ? 'Hide code' : 'Show code'}
        </button>
        <CopyButton text={code}>Copy code</CopyButton>
      </div>
      <h3 className="label">Your other devices</h3>
      {adding ? (
        <>
          <p className="body muted">
            Scan this with the other device, then sign in there with the same Google account. Don't show it to anyone else, as it
            holds your recovery code.
          </p>
          <QrCode link={`${location.origin}/#/unlock/${code}`} label="QR code to add a device" />
          <button type="button" className="button label" onClick={() => setAdding(false)}>
            Hide the code
          </button>
        </>
      ) : (
        <button type="button" className="button label" onClick={() => setAdding(true)}>
          <Icon name="plus" /> Add a device
        </button>
      )}
    </section>
  )
}

const clock = (time: number) => new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function Leave() {
  const { state, signOut, deleteAccount } = useAccount()
  const [asking, setAsking] = useState<'' | 'out' | 'delete'>('')
  if (asking === 'out') {
    return (
      <Sure
        question={
          state === 'on'
            ? 'Have you saved your recovery code? You need it to sync on this device again. Your songs stay here.'
            : 'Your songs stay on this device.'
        }
        yes="Sign out"
        onYes={signOut}
        onNo={() => setAsking('')}
      />
    )
  }
  if (asking === 'delete') {
    return (
      <Sure
        question="Delete your account, everything synced to it and the songs you published? You can't undo this. Songs already on your devices stay there."
        yes="Delete account"
        onYes={deleteAccount}
        onNo={() => setAsking('')}
      />
    )
  }
  return (
    <div className="controls-links">
      <button type="button" className="link label" onClick={() => setAsking('out')}>
        <Icon name="leave" /> Sign out
      </button>
      <button type="button" className="link label" onClick={() => setAsking('delete')}>
        <Icon name="delete" /> Delete account
      </button>
    </div>
  )
}

function Sure({ question, yes, onYes, onNo }: {
  question: string
  yes: string
  onYes: () => Promise<void>
  onNo: () => void
}) {
  const { busy, run, problem } = useWork()
  return (
    <div className="step" role="group" aria-label={yes}>
      <p className="body">{question}</p>
      <div className="controls-main">
        {/* The safe answer comes first and takes the focus. */}
        <button type="button" className="button label" autoFocus onClick={onNo}>
          Cancel
        </button>
        <button type="button" className="button label" aria-disabled={busy} onClick={() => run(onYes)}>
          {yes}
        </button>
      </div>
      <Problem>{problem}</Problem>
    </div>
  )
}
