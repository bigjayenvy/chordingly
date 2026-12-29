// Sends the code that signs someone in by email. Resend delivers it. The
// address is used for that and not kept: the server only keeps a scrambled
// form of it, to recognise the person next time.

export type EmailEnv = {
  /** From resend.com. A Cloudflare secret. Without it, signing in by email isn't offered. */
  RESEND_API_KEY?: string
  /** Such as "Chordingly <hello@chordingly.com>", on a domain that Resend has checked. */
  EMAIL_FROM?: string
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

export async function sendCode(env: EmailEnv, to: string, code: string) {
  const response = await fetch(env.TEST_EMAIL_URL ?? 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject: `${code} is your Chordingly code`,
      text: `Your code to sign in to Chordingly is ${code}.\n\nIt works for ${CODE_MINUTES} minutes. Never give it to anyone, as it opens your account.\n\nIf you didn't ask for it, you can ignore this email.`,
    }),
  })
  if (!response.ok) throw new Error(`The email service answered ${response.status}`)
}
