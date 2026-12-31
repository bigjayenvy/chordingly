import { useEffect, useRef, useState } from 'react'
import { whyNot } from '../account/password'
import { Refused, useAccount } from '../account/useAccount'
import { Problem, TextField } from './AddSong'
import { Icon } from './Icon'
import { PasswordField } from './SignIn'

const TRY_AGAIN = "That didn't work. Check your connection and try again."
const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim())

/** Runs something that needs the server, once at a time, and says why it failed. */
function useTry() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const run = async (work: () => Promise<unknown>, refusals: Record<number, string> = {}) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
    } catch (error) {
      setProblem((error instanceof Refused && refusals[error.status]) || TRY_AGAIN)
    } finally {
      setBusy(false)
    }
  }
  return { busy, problem, setProblem, run }
}

/** On a new device: the password is all it takes. */
export function UnlockByPassword() {
  const { unlockWith } = useAccount()
  const [password, setPassword] = useState('')
  const { busy, problem, setProblem, run } = useTry()
  return (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!password) return setProblem('Type your password first.')
        void run(async () => {
          if (!(await unlockWith(password))) setProblem("That password doesn't open your songs. If you changed it lately, try the one before.")
        })
      }}
    >
      <PasswordField name="Password for your songs" isNew={false} value={password} onChange={setPassword} />
      <Problem>{problem}</Problem>
      <button className="button main label" aria-disabled={busy}>
        {busy ? 'One moment…' : 'Unlock'}
      </button>
    </form>
  )
}

/** Six numbers by email. `use` says what they are for. */
export function MailCode({ use, button, onCode }: { use: 'keep' | 'unlock'; button: string; onCode: (email: string, code: string) => Promise<void> }) {
  const { email: known, mailUnlockCode } = useAccount()
  const [email, setEmail] = useState(known)
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const { busy, problem, setProblem, run } = useTry()
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (sent) field.current?.focus()
  }, [sent])
  const send = () =>
    void run(
      async () => {
        await mailUnlockCode(email, use)
        setCode('')
        setSent(true)
      },
      {
        400: "That doesn't look like an email address.",
        404: 'Use the address you turned this on with.',
        429: 'You asked for a lot of codes. Wait an hour, or unlock another way.',
        502: "We couldn't send the email. Try again in a moment.",
      },
    )
  if (!sent) {
    return (
      <div className="step">
        {!isEmail(known) && <TextField name="Email" placeholder="name@example.com" value={email} onChange={setEmail} />}
        <Problem>{problem}</Problem>
        <button type="button" className="button label" aria-disabled={busy} onClick={() => (isEmail(email) ? send() : setProblem('Type your email address first.'))}>
          <Icon name="mail" /> {busy ? 'One moment…' : button}
        </button>
      </div>
    )
  }
  return (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (code.length !== 6) return setProblem('Type all 6 numbers from the email.')
        void run(() => onCode(email, code), { 401: "That code isn't right, or it's too old. Check it, or ask for a new one." })
      }}
    >
      <p className="body muted">
        We sent 6 numbers to <span className="email">{email}</span>.
      </p>
      <label className="body">
        <span className="label">Code</span>
        <input
          ref={field}
          className="field sheet"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
        />
      </label>
      <Problem>{problem}</Problem>
      <button className="button main label" aria-disabled={busy}>
        {busy ? 'One moment…' : 'Confirm'}
      </button>
      <button type="button" className="link label back" aria-disabled={busy} onClick={send}>
        Send a new code
      </button>
    </form>
  )
}

/** On a device that syncs: how the next one can be unlocked. */
export function UnlockWays() {
  const { unlocks, email, setUnlockPassword, keepByEmail, stopEmail } = useAccount()
  const [open, setOpen] = useState<'' | 'password' | 'email'>('')
  const [password, setPassword] = useState('')
  const { busy, problem, setProblem, run } = useTry()
  // A server from before this existed says nothing about it.
  if (!unlocks) return null
  const close = () => {
    setProblem('')
    setPassword('')
    setOpen('')
  }
  return (
    <div className="unlock-ways">
      <h3 className="label">Unlock a new device</h3>
      <div className="way">
        <div>
          <p className="body">With a password</p>
          <p className="small muted">{unlocks.password ? 'On. Only you know it, so we still can\'t open your songs.' : 'Sign in there, type it, and your songs open.'}</p>
        </div>
        <button type="button" className="link label" aria-expanded={open === 'password'} aria-label={unlocks.password ? 'Change the password for your songs' : 'Set up a password for your songs'} onClick={() => (open === 'password' ? close() : setOpen('password'))}>
          {unlocks.password ? 'Change' : 'Set up'}
        </button>
      </div>
      {open === 'password' && (
        <form
          className="step"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            const why = whyNot(password, email)
            if (why) return setProblem(why)
            void run(async () => {
              await setUnlockPassword(password)
              close()
            })
          }}
        >
          <p className="body muted">Use the password you sign in with, or choose one if you sign in with Google. If you forget it, you need another device or your recovery code.</p>
          <PasswordField name="Password for your songs" isNew value={password} onChange={setPassword} />
          <Problem>{problem}</Problem>
          <button className="button main label" aria-disabled={busy}>
            {busy ? 'One moment…' : 'Use this password'}
          </button>
        </form>
      )}
      <div className="way">
        <div>
          <p className="body">With a code by email</p>
          <p className="small muted">{unlocks.email ? 'On. We keep your key, so we could open your songs.' : 'Easiest, but less private.'}</p>
        </div>
        {unlocks.email ? (
          <button type="button" className="link label" aria-disabled={busy} aria-label="Turn off unlocking by email" onClick={() => void run(stopEmail)}>
            Turn off
          </button>
        ) : (
          <button type="button" className="link label" aria-expanded={open === 'email'} aria-label="Turn on unlocking by email" onClick={() => (open === 'email' ? close() : setOpen('email'))}>
            Turn on
          </button>
        )}
      </div>
      {open === 'email' && !unlocks.email && (
        <div className="step">
          <p className="body">
            For this, Chordingly has to keep the key to your songs. That means <b>we could open them</b>, and so could anyone who
            gets into your email and your account. We only use the key to unlock your devices. You can turn this off at any time, and
            we delete the key.
          </p>
          <MailCode
            use="keep"
            button="Agree and email me a code"
            onCode={async (address, code) => {
              await keepByEmail(address, code)
              close()
            }}
          />
        </div>
      )}
      {!open && <Problem>{problem}</Problem>}
    </div>
  )
}
