import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { SHORTEST, whyNot } from '../account/password'
import { goToGoogle } from '../account/signIn'
import { Refused, useAccount } from '../account/useAccount'
import { Problem, StepPage } from './AddSong'
import { GoogleMark } from './GoogleMark'
import { Icon } from './Icon'
import { AgreeBySigningIn } from './Legal'
import { goTo } from './useRoute'

const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim())

type Way = 'sign in' | 'sign up' | 'forgot'
const PAGES: Record<Way, { title: string; intro: string; button: string }> = {
  'sign in': { title: 'Sign in', intro: 'Your songs and sets on every device.', button: 'Sign in' },
  'sign up': { title: 'Sign up', intro: 'Your songs and sets on every device.', button: 'Sign up' },
  forgot: { title: 'Set a new password', intro: "We'll email you 6 numbers to check that it's you. Your songs stay safe.", button: 'Email me the numbers' },
}

/** Before the account page, for anyone who isn't signed in. New people too. */
export function SignIn({ why, signUp }: { why?: string; signUp?: boolean }) {
  const { problem: earlier, canEmail, sendCode, setPassword: savePassword, logIn } = useAccount()
  // Until we know, so the page doesn't change under someone's finger.
  const [byEmail, setByEmail] = useState<boolean>()
  const [way, setWay] = useState<Way>(signUp ? 'sign up' : 'sign in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const codeField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let current = true
    canEmail().then(
      (can) => current && setByEmail(can),
      () => current && setByEmail(false),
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
  const change = (next: Way) => {
    setProblem('')
    setWay(next)
  }
  const send = () =>
    run(
      async () => {
        await sendCode(email)
        setCode('')
        setSentTo(email.trim().toLowerCase())
      },
      {
        400: "That doesn't look like an email address.",
        429: 'You asked for a lot of codes. Wait an hour, or use Google.',
        502: "We couldn't send the email. Try again in a moment, or use Google.",
      },
    )

  function onForm(event: FormEvent) {
    event.preventDefault()
    if (!isEmail(email)) return setProblem('Type your email address first.')
    if (!password) return setProblem('Type a password too.')
    if (way === 'sign in') {
      return void run(() => logIn(email, password), {
        400: "That doesn't look like an email address.",
        401: "That email and password don't go together. Check both, or sign up if you're new.",
        429: 'That was wrong too many times. Wait 15 minutes, or set a new password.',
      })
    }
    const why = whyNot(password, email)
    if (why) return setProblem(why)
    void send()
  }
  function onCode(event: FormEvent) {
    event.preventDefault()
    if (code.length !== 6) return setProblem('Type all 6 numbers from the email.')
    void run(() => savePassword(sentTo, code, password), {
      401: "That code isn't right, or it's too old. Check it, or ask for a new one.",
    })
  }

  if (sentTo) {
    return (
      <StepPage
        title="Check your email"
        screen="Sign in"
        intro={<>We sent 6 numbers to <span className="email">{sentTo}</span>. Type them here to confirm it's yours.</>}
        back={() => {
          setProblem('')
          setSentTo('')
        }}
      >
        <form className="step sign-in" noValidate onSubmit={onCode}>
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
            {busy ? 'One moment…' : 'Confirm'}
          </button>
          <p className="body muted">Nothing there? Look in your spam folder, or ask for a new code.</p>
          <button type="button" className="button label" aria-disabled={busy} onClick={() => void send()}>
            Send a new code
          </button>
        </form>
      </StepPage>
    )
  }
  if (byEmail === undefined) return <StepPage title="Your account" intro="One moment…" back={() => goTo({ screen: 'home' })}>{null}</StepPage>
  const google = (main: boolean) => (
    <button type="button" className={main ? 'button main label' : 'button label'} onClick={goToGoogle}>
      {!main && <GoogleMark />} Continue with Google
    </button>
  )
  const about: ReactNode = (
    <>
      <AgreeBySigningIn />
      <p className="backed-up">
        <Icon name="song" />
        <span className="body muted">Turn on sync to back up your songs. Then open your chord sheets and set-lists anytime, anywhere.</span>
      </p>
    </>
  )
  if (!byEmail) {
    return (
      <StepPage title="Sign in or sign up" screen="Sign in" intro={`${why ?? PAGES['sign up'].intro} New here? This makes your account too.`} back={() => goTo({ screen: 'home' })}>
        <Problem>{earlier}</Problem>
        <div className="sign-in">
          {google(true)}
          {about}
        </div>
      </StepPage>
    )
  }
  const page = PAGES[way]
  // From a page that needs an account, back is where they were before it.
  const leave = () => (why && history.length > 1 ? history.back() : goTo({ screen: 'home' }))
  return (
    <StepPage
      key={way === 'forgot' ? 'forgot' : 'account'}
      title={page.title}
      screen="Sign in"
      intro={(way !== 'forgot' && why) || page.intro}
      back={way === 'forgot' ? () => change('sign in') : leave}
    >
      <div className="sign-in">
      {way !== 'forgot' && (
        <div className="segments" role="radiogroup" aria-label="New here?">
          {(['sign in', 'sign up'] as const).map((one) => (
            <label key={one} className="segment-option label">
              <input type="radio" name="way" checked={way === one} onChange={() => change(one)} />
              {PAGES[one].title}
            </label>
          ))}
        </div>
      )}
      <form className="step" noValidate onSubmit={onForm} aria-label={page.title}>
        <div>
          <label className="label" htmlFor="sign-in-email">
            Email
          </label>{' '}
          <Needed />
          <div className="field-with-icon">
            <Icon name="mail" />
            <input
              id="sign-in-email"
              required
              placeholder="name@example.com"
              className="field body"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
        </div>
        <div className="link-beside-name">
          <PasswordField name={way === 'forgot' ? 'New password' : 'Password'} isNew={way !== 'sign in'} value={password} onChange={setPassword} />
          {/* After the field for keyboards, and beside its name to the eye. */}
          {way === 'sign in' && (
            <button type="button" className="link label" onClick={() => change('forgot')}>
              Forgot password?
            </button>
          )}
        </div>
        <Problem>{problem || earlier}</Problem>
        <button className="button main label" aria-disabled={busy}>
          {busy ? 'One moment…' : page.button} {!busy && <Icon name="forward" />}
        </button>
      </form>
      {way !== 'forgot' && (
        <>
          <p className="or body muted">or</p>
          {google(false)}
          {about}
        </>
      )}
      </div>
    </StepPage>
  )
}

export function PasswordField({ name, isNew, value, onChange }: { name: string; isNew: boolean; value: string; onChange: (value: string) => void }) {
  const [shown, setShown] = useState(false)
  const id = useId()
  return (
    <div>
      <label className="label" htmlFor={id}>
        {name}
      </label>{' '}
      <Needed />
      <div className="field-with-icon password">
        <Icon name="lock" />
        <input
          id={id}
          required
          placeholder="••••••••"
          className="field body"
          type={shown ? 'text' : 'password'}
          // So the phone can offer to make one, or fill in the saved one.
          autoComplete={isNew ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={isNew ? `${id}-hint` : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button type="button" className="icon-button" aria-label="Show password" aria-pressed={shown} onClick={() => setShown(!shown)}>
          <Icon name="eye" />
        </button>
      </div>
      {isNew && (
        <p className="small muted password-hint" id={`${id}-hint`}>
          <Icon name="bulb" /> At least {SHORTEST} characters. A few words work well.
        </p>
      )}
    </div>
  )
}

/** The fields say it themselves to whoever can't see this. */
const Needed = () => (
  <span className="needed" aria-hidden="true">
    *
  </span>
)
