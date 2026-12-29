import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { goToGoogle } from '../account/signIn'
import { hasAccounts, useAccount } from '../account/useAccount'
import { Problem, StepPage, TextField } from './AddSong'
import { CopyButton, QrCode } from './QrCode'
import { usePremium } from '../premium/usePremium'
import { AgreeBySigningIn } from './Legal'
import { PartOfPremium } from './Premium'
import { address, goTo } from './useRoute'

/** Where a scanned code waits while the player signs in. This tab only. */
export const KEY_WAITING = 'key-waiting'

const TRY_AGAIN = "That didn't work. Check your connection and try again."

export function AccountScreen() {
  const account = useAccount()
  const { state, email, problem } = account
  const page = (intro: ReactNode, children: ReactNode) => (
    <StepPage title="Your account" intro={intro} back={() => goTo({ screen: 'home' })}>
      <Problem>{problem}</Problem>
      {children}
    </StepPage>
  )
  if (!hasAccounts) return page("Accounts aren't ready yet.", null)
  if (state === 'loading') return page('One moment…', null)
  if (state === 'out') {
    return page('Keep your songs and sets the same on every device.', <SignIn />)
  }
  return page(
    <>
      Signed in as <span className="email">{email || 'your Google account'}</span>.
    </>,
    <>
      {state === 'new' && (
        <PartOfPremium why="Sync keeps your songs and sets the same on every device. Without it, they stay safe on this one.">
          <SetUp />
        </PartOfPremium>
      )}
      {state === 'locked' && <EnterCode />}
      {state === 'on' && <Synced />}
      {Boolean(account.toReview) && (
        <a className="button label" href={address({ screen: 'review' })}>
          Songs to approve: {account.toReview}
        </a>
      )}
      <Leave />
      {account.number && <p className="small muted account-number">Account number: {account.number}</p>}
    </>,
  )
}

function SignIn() {
  return (
    <div className="step">
      <p className="body muted">
        Your songs are locked on your device before they are sent, so nobody else can read them. That includes us.
      </p>
      <button type="button" className="button main label" onClick={goToGoogle}>
        Continue with Google
      </button>
      <AgreeBySigningIn />
      <p className="body muted">You don't need an account to play, add songs or make sets.</p>
    </div>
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
    <section className="step">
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
    <section className="step">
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
  const { code = '', syncing, lastSync, syncNow } = useAccount()
  const premium = usePremium()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <section className="step">
        <h2 className="heading">{premium ? 'Sync is on' : 'Sync is paused'}</h2>
        {!premium && (
          <p className="body muted">
            Sending changes is <a href={address({ screen: 'premium' })}>part of premium</a>. What you make here stays safe on this
            device, and you can still get everything that's already in your account.
          </p>
        )}
        <p className="body muted" role="status">
          {syncing ? 'Syncing…' : lastSync ? `Last synced at ${clock(lastSync)}.` : "We'll sync when you have a signal."}
        </p>
        <button type="button" className="button label" onClick={syncNow}>
          Sync now
        </button>
      </section>
      <section className="step">
        <h2 className="heading">Your recovery code</h2>
        <p className="body muted">
          Write it down or save it somewhere safe. If you lose this code and all your devices, your synced songs can't be
          opened again.
        </p>
        <p className="sheet recovery-code">{code}</p>
        <CopyButton text={code}>Copy code</CopyButton>
      </section>
      <section className="step">
        <h2 className="heading">Add a device</h2>
        {adding ? (
          <>
            <p className="body muted">
              Scan this with the other device, then sign in there with the same Google account. Don't show it to anyone else,
              as it holds your recovery code.
            </p>
            <QrCode link={`${location.origin}/#/unlock/${code}`} label="QR code to add a device" />
            <button type="button" className="button label" onClick={() => setAdding(false)}>
              Hide the code
            </button>
          </>
        ) : (
          <button type="button" className="button label" onClick={() => setAdding(true)}>
            Add a device
          </button>
        )}
      </section>
    </>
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
        Sign out
      </button>
      <button type="button" className="link label" onClick={() => setAsking('delete')}>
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
