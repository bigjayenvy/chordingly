import { useEffect, useRef, useState, type FormEvent } from 'react'
import { goToGoogle } from '../account/signIn'
import { Refused, useAccount } from '../account/useAccount'
import { Problem, StepPage } from './AddSong'
import { AgreeBySigningIn } from './Legal'
import { goTo } from './useRoute'

const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim())

/** Before the account page, for anyone who isn't signed in. New people too. */
export function SignIn() {
  const { problem: earlier, canEmail, sendCode, signInWithCode } = useAccount()
  const [byEmail, setByEmail] = useState(false)
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const codeField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let current = true
    canEmail().then(
      (can) => current && setByEmail(can),
      () => {},
    )
    return () => {
      current = false
    }
  }, [canEmail])
  useEffect(() => {
    if (sentTo) codeField.current?.focus()
  }, [sentTo])

  const run = async (work: () => Promise<void>, refusals: Record<number, string>) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
    } catch (error) {
      setProblem((error instanceof Refused && refusals[error.status]) || "That didn't work. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }
  const send = () =>
    run(
      async () => {
        await sendCode(email)
        setCode('')
        setSentTo(email.trim().toLowerCase())
      },
      { 400: "That doesn't look like an email address.", 429: 'You asked for a lot of codes. Wait an hour, or use Google.', 502: "We couldn't send the email. Try again in a moment, or use Google." },
    )

  function onEmail(event: FormEvent) {
    event.preventDefault()
    if (isEmail(email)) void send()
    else setProblem('Type your email address first.')
  }
  function onCode(event: FormEvent) {
    event.preventDefault()
    if (code.length !== 6) return setProblem('Type all 6 numbers from the email.')
    void run(() => signInWithCode(sentTo, code), { 401: "That code isn't right, or it's too old. Check it, or ask for a new one." })
  }

  if (sentTo) {
    return (
      <StepPage title="Check your email" screen="Sign in" intro={<>We sent 6 numbers to <span className="email">{sentTo}</span>.</>} back={() => setSentTo('')}>
        <form className="step" noValidate onSubmit={onCode}>
          <label className="body">
            <span className="label">Code</span>
            <input
              ref={codeField}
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
            Sign in
          </button>
          <p className="body muted">Nothing there? Look in your spam folder, or ask for a new code.</p>
          <button type="button" className="button label" aria-disabled={busy} onClick={() => void send()}>
            Send a new code
          </button>
        </form>
      </StepPage>
    )
  }
  return (
    <StepPage title="Sign in or sign up" screen="Sign in" intro="Keep your songs and sets the same on every device. New here? This makes your account too." back={() => goTo({ screen: 'home' })}>
      <Problem>{problem || earlier}</Problem>
      <button type="button" className="button main label" onClick={goToGoogle}>
        Continue with Google
      </button>
      {byEmail && (
        <form className="step" noValidate onSubmit={onEmail} aria-label="Sign in by email">
          <p className="or body muted">or</p>
          <label className="body">
            <span className="label">Email</span>
            <input
              className="field body"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button className="button label" aria-disabled={busy}>
            Email me a code
          </button>
        </form>
      )}
      <AgreeBySigningIn />
      <p className="body muted">
        Your songs are locked on your device before they are sent, so nobody else can read them. That includes us. You don't need an
        account to play, add songs or make a set-list.
      </p>
    </StepPage>
  )
}
