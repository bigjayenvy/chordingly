import { useEffect, useEffectEvent, useState } from 'react'
import { dropOther, loadDevices, type Device } from '../account/devices'
import { hasAccounts, useAccount } from '../account/useAccount'
import type { Profile } from '../account/useProfile'
import type { Theme } from '../theme/theme'
import { Problem, TextField } from './AddSong'
import { Icon, PremiumMark } from './Icon'
import { Preferences, RowLink } from './Preferences'
import { ProfileCard } from './ProfileCard'
import { MailCode, UnlockByPassword, UnlockWays } from './UnlockWays'
import { PlanReminder } from './Subscribe'
import { SongFile } from './SongFile'
import { SignIn } from './SignIn'
import { useAskToUnlock } from './useAskToUnlock'
import { useScreen } from './useScreen'
import { CopyButton, QrCode } from './QrCode'
import { usePremium } from '../premium/usePremium'
import { PartOfPremium } from './Premium'
import { address, type SongsList } from './useRoute'

/** Where a scanned code waits while the player signs in. This tab only. */
export const KEY_WAITING = 'key-waiting'

const TRY_AGAIN = "That didn't work. Check your connection and try again."

type Props = {
  /** Came here to make an account. */
  signUp?: boolean
  profile: Profile
  onProfile: (next: Profile) => Promise<void>
  theme: Theme
  onTheme: (theme: Theme) => void
  sets: number
  /** How many songs are in each list. */
  songs: Record<SongsList, number>
  /** Counts the syncs that changed something here. */
  synced: number
  onRestored: () => void
}

export function AccountScreen(props: Props) {
  const { state } = useAccount()
  // The page is about an account, so that comes first.
  return hasAccounts && state === 'out' ? <SignIn signUp={props.signUp} /> : <AccountPage {...props} />
}

function AccountPage({ profile, onProfile, theme, onTheme, sets, songs, synced, onRestored }: Props) {
  useScreen('Your account')
  const { state, email, problem, syncing, lastSync, toReview, number } = useAccount()
  const [editing, setEditing] = useState(false)
  const signedIn = state !== 'loading' && state !== 'out'
  const premium = usePremium()
  const status =
    state !== 'on'
      ? signedIn && 'Signed in'
      : !premium
        ? 'Sync is paused'
        : syncing
          ? 'Connected · Syncing…'
          : lastSync
            ? `Connected · Synced at ${clock(lastSync)}`
            : 'Waiting for a signal'

  return (
    <main className="page account" data-accent={profile.accent ?? 'pine'}>
      <header className="account-bar">
        <a className="icon-button" href={address({ screen: 'home' })} aria-label="Back to Home">
          <Icon name="back" />
        </a>
        <h1 className="heading">Account</h1>
        <button type="button" className="button label" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          Edit Profile
        </button>
      </header>
      <ProfileCard
        key={String(editing)}
        profile={profile}
        onProfile={onProfile}
        theme={theme}
        onTheme={onTheme}
        editing={editing}
        onDone={() => setEditing(false)}
      >
        {signedIn && <p className="small muted email">{email || 'Your Google account'}</p>}
        {hasAccounts && (
          <p className={state === 'on' && lastSync ? 'status small good' : 'status small'} role="status">
            {status || (state === 'loading' ? 'One moment…' : 'Not signed in')}
          </p>
        )}
      </ProfileCard>
      <Problem>{problem}</Problem>
      <PlanReminder />

      {state === 'new' && (
        <PartOfPremium why="Sync keeps your songs and sets the same on every device. Without it, they stay safe on this one.">
          <SetUp />
        </PartOfPremium>
      )}
      {state === 'locked' && <EnterCode />}
      {state === 'on' && <Synced songs={songs.own} />}
      {state === 'on' && <Devices synced={synced} />}
      {/* Always there for those who approve songs, and for nobody else. */}
      {toReview !== undefined && (
        <section className="part">
          <h2 className="heading">Songs Submitted by Players</h2>
          <div className="panel">
            <RowLink name="Songs to approve" value={toReview} href={address({ screen: 'review' })} />
          </div>
        </section>
      )}

      <section className="part">
        <h2 className="heading">Your Music</h2>
        <div className="panel">
          <RowLink name="Set-lists" value={sets} href={address({ screen: 'sets' })} />
          <RowLink name="Your songs" value={songs.own} href={address({ screen: 'songs', list: 'own' })} />
          {signedIn && <RowLink name="Artist page" value="" href={address({ screen: 'my-artist' })} />}
          {signedIn && <RowLink name="Your numbers" value="" href={address({ screen: 'numbers' })} />}
          <RowLink name="Starred" value={songs.starred} href={address({ screen: 'songs', list: 'starred' })} />
          <RowLink name="Recently played" value={songs.recent} href={address({ screen: 'songs', list: 'recent' })} />
        </div>
      </section>
      <SongFile onRestored={onRestored} />
      <Preferences songs={songs.own} signedIn={signedIn} />

      {signedIn && <Leave />}
      {signedIn && number && <p className="small muted account-number">Account number: {number}</p>}
    </main>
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
    <section className="panel step">
      <h2 className="heading">
        Turn on sync <PremiumMark />
      </h2>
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
  const { enterCode, startAgain, unlocks, unlockByEmail } = useAccount()
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(false)
  const [lost, setLost] = useState(false)
  const [byCode, setByCode] = useState(false)
  const { busy, run, problem } = useWork()
  const enter = (text: string) => run(async () => setWrong(!(await enterCode(text))))

  // Scanned from another device, perhaps before signing in.
  const enterWaiting = useEffectEvent(() => {
    const waiting = sessionStorage.getItem(KEY_WAITING)
    sessionStorage.removeItem(KEY_WAITING)
    if (!waiting) return
    setCode(waiting)
    setByCode(true)
    enter(waiting)
  })
  useEffect(() => enterWaiting(), [])

  return (
    <section className="panel step">
      <h2 className="heading">Unlock your songs</h2>
      {unlocks?.password && <UnlockByPassword />}
      {unlocks?.email && <MailCode use="unlock" button="Email me a code" onCode={unlockByEmail} />}
      {(unlocks?.password || unlocks?.email) && <p className="or body muted">or</p>}
      <Ask />
      {byCode ? (
        <>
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
        </>
      ) : (
        <button type="button" className="link label back" onClick={() => setByCode(true)}>
          Use my recovery code instead
        </button>
      )}
    </section>
  )
}

/** The easy way: another device of the player's says yes. */
function Ask() {
  const { state, number, again } = useAskToUnlock()
  return (
    <>
      <div className="step" role="status">
        {state === 'waiting' && (
          <p className="body muted">Open Chordingly on a device that already syncs. It will ask if you want to unlock this one.</p>
        )}
        {state === 'compare' && (
          <>
            <p className="body muted">Your other device shows a number. If it's the same as this one, tap Approve there.</p>
            <p className="match title">{number}</p>
          </>
        )}
        {state === 'no' && <p className="body">Your other device said no, so your songs stay locked here.</p>}
        {state === 'over' && <p className="body">That took too long, or another device asked too.</p>}
      </div>
      {(state === 'no' || state === 'over') && (
        <button type="button" className="button main label" onClick={again}>
          Ask again
        </button>
      )}
    </>
  )
}

function Synced({ songs }: { songs: number }) {
  const { code = '', syncNow, lastSync } = useAccount()
  const premium = usePremium()
  const [shown, setShown] = useState(false)
  return (
    <section className="panel sync">
      <h2 className="heading with-icon">
        <Icon name="cloud" /> Sync & Vault Security <Icon name="lock" /> <PremiumMark />
      </h2>
      <div className="fact">
        <Icon name={premium ? 'done' : 'clock'} />
        <div>
          <h3 className="label">{premium ? 'Sync is on' : 'Sync is paused'}</h3>
          {premium ? (
            <p className="small muted">
              {lastSync ? `${songs === 1 ? '1 song' : `${songs} songs`} backed up • ${clock(lastSync)}` : "We'll sync when you have a signal"}
            </p>
          ) : (
            <p className="small muted">
              Sending changes is <a href={address({ screen: 'premium' })}>part of premium</a>. What you make here stays safe on
              this device, and you can still get everything that's already in your account.
            </p>
          )}
        </div>
        <button type="button" className="button label accented" onClick={syncNow}>
          <Icon name="sync" /> Sync Now
        </button>
      </div>
      <div className="fact divided">
        <Icon name="shield" />
        <div>
          <h3 className="label">Account Recovery Code</h3>
          <p className="small muted">Encrypted • Tap to reveal</p>
        </div>
      </div>
      <div className="secret">
        <p className={shown ? 'sheet recovery-code' : 'small recovery-code'}>{shown ? code : '•••• •••• ••••'}</p>
        <button type="button" className="link label" aria-pressed={shown} onClick={() => setShown(!shown)}>
          <Icon name="eye" /> {shown ? 'Hide' : 'View'}
        </button>
        <CopyButton text={code} icon>Copy code</CopyButton>
      </div>
      <p className="small muted">
        Keep a copy somewhere safe. If you lose this code, all your devices and the ways below, your synced songs can't be
        opened again.
      </p>
      <UnlockWays />
    </section>
  )
}

function Devices({ synced }: { synced: number }) {
  const { code = '', lastSync } = useAccount()
  const [devices, setDevices] = useState<Device[]>([])
  const [adding, setAdding] = useState(false)
  const [leaving, setLeaving] = useState<Device>()
  /** Nobody told the server which device that is, as it wasn't used since. */
  const [unknown, setUnknown] = useState(false)
  const [told, setTold] = useState('')
  const { signOutDevice } = useAccount()
  const reload = () => loadDevices().then(setDevices)
  const signOut = async ({ id, name }: Device) => {
    if (!(await signOutDevice(id))) return setUnknown(true)
    await dropOther(id)
    await reload()
    setLeaving(undefined)
    setTold(`Your ${name} is signed out.`)
  }
  const signOutOthers = async () => {
    await signOutDevice()
    for (const device of devices) if (!device.here) await dropOther(device.id)
    await reload()
    setLeaving(undefined)
    setUnknown(false)
    setTold('All your other devices are signed out.')
  }
  useEffect(() => {
    let current = true
    void loadDevices().then((next) => current && setDevices(next))
    return () => {
      current = false
    }
  }, [synced, lastSync])
  return (
    <section className="part">
      <div className="part-head">
        <h2 className="heading">Your Devices{devices.length > 0 && ` (${devices.length})`}</h2>
        <button type="button" className="link label" aria-expanded={adding} onClick={() => setAdding(!adding)}>
          <Icon name="plus" /> Pair Device
        </button>
      </div>
      {adding && (
        <div className="panel step">
          <p className="body muted">
            Sign in on the other device with the same account, and keep Chordingly open here. This one will ask if you want to
            unlock it. You can also scan this with the other device first. Don't show it to anyone else, as it holds your recovery
            code.
          </p>
          <QrCode link={`${location.origin}/#/unlock/${code}`} label="QR code to pair a device" />
          <button type="button" className="button label" onClick={() => setAdding(false)}>
            Hide the code
          </button>
        </div>
      )}
      <ul className="devices">
        {devices.map(({ id, name, kind, at, here }) => (
          <li key={id} className="device">
            <Icon name={kind} />
            <div>
              <p className="label">{here ? `This ${name}` : name}</p>
              {here ? (
                <p className="small muted good">Active now{lastSync ? ' • Synced' : ''}</p>
              ) : (
                <p className="small muted">Last synced {day(at)}</p>
              )}
              {!here && (
                <button
                  type="button"
                  className="link label"
                  aria-label={`Sign out ${name}`}
                  onClick={() => {
                    setTold('')
                    setUnknown(false)
                    setLeaving({ id, name, kind, at, here })
                  }}
                >
                  Sign out
                </button>
              )}
            </div>
          </li>
        ))}
        <li>
          <button type="button" className="device add small muted" onClick={() => setAdding(true)}>
            <Icon name="plus" /> Add a phone, laptop or tablet
          </button>
        </li>
      </ul>
      <p role="status" className={told ? 'body' : 'visually-hidden'}>
        {told}
      </p>
      {leaving && !unknown && (
        <Sure
          question={`Sign out this ${leaving.name}? It stops syncing and needs to be unlocked again. Songs that are already on it stay there.`}
          yes="Sign it out"
          onYes={() => signOut(leaving)}
          onNo={() => setLeaving(undefined)}
        />
      )}
      {leaving && unknown && (
        <Sure
          question={`We can't tell your ${leaving.name} apart yet, as it hasn't opened Chordingly lately. Sign out all your other devices instead?`}
          yes="Sign them all out"
          onYes={signOutOthers}
          onNo={() => {
            setLeaving(undefined)
            setUnknown(false)
          }}
        />
      )}
    </section>
  )
}

/** The time for today, and the date for any other day. */
const day = (at: number) =>
  new Date(at).toDateString() === new Date().toDateString()
    ? clock(at)
    : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })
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
        question="Delete your account, everything synced to it and the songs you published? Any premium you have left is lost. You can't undo this. Songs already on your devices stay there."
        yes="Delete account"
        onYes={deleteAccount}
        onNo={() => setAsking('')}
      />
    )
  }
  return (
    <div className="leave">
      <button type="button" className="button label" onClick={() => setAsking('out')}>
        <Icon name="leave" /> Sign out
      </button>
      <button type="button" className="link label delete" onClick={() => setAsking('delete')}>
        Delete account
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
