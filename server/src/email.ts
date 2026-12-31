// Sends the code that shows an email address is someone's own, to sign up or to
// set a new password. Resend delivers it. The
// address is used for that and not kept: the server only keeps a scrambled
// form of it, to recognise the person next time.

export type EmailEnv = {
  /** From resend.com. A Cloudflare secret. Without it, signing in by email isn't offered. */
  RESEND_API_KEY?: string
  /** Such as "Chordingly <hello@chordingly.com>", on a domain that Resend has checked. */
  EMAIL_FROM?: string
  /** Who hears about sign-ups and payments. Empty for nobody. */
  ADMIN_EMAIL?: string
  /** For the tests. */
  TEST_EMAIL_URL?: string
}

export const canEmail = (env: EmailEnv) => Boolean(env.RESEND_API_KEY && env.EMAIL_FROM)

/** One form for an address, however it was typed. Undefined when it isn't one. */
export function cleanEmail(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@<>(),;:"\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : undefined
}

export const CODE_MINUTES = 10

async function send(env: EmailEnv, to: string, subject: string, text: string) {
  const response = await fetch(env.TEST_EMAIL_URL ?? 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
  })
  if (!response.ok) throw new Error(`The email service answered ${response.status}`)
}

const FOR = {
  password: 'to confirm your email address and your password',
  keep: 'to turn on unlocking new devices by email',
  unlock: 'to open your songs on a new device',
}
export const sendCode = (env: EmailEnv, to: string, code: string, use: keyof typeof FOR = 'password') =>
  send(
    env,
    to,
    `${code} is your Chordingly code`,
    `Your Chordingly code is ${code}.\n\nType it in the app ${FOR[use]}. It works for ${CODE_MINUTES} minutes. Never give it to anyone.\n\nIf you didn't ask for it, you can ignore this email. Nothing changes without the code.`,
  )

/** Tells whoever runs Chordingly. Never a name or an address of a player. */
export async function tellAdmin(env: EmailEnv, subject: string, text: string) {
  if (canEmail(env) && env.ADMIN_EMAIL) await send(env, env.ADMIN_EMAIL, subject, text)
}
