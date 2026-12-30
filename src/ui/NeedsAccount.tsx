import type { ReactNode } from 'react'
import { hasAccounts, useAccount } from '../account/useAccount'
import { SignIn } from './SignIn'

/** Only in the tests' own build, where most songs are added without signing in. */
const notInTests = () => Boolean(import.meta.env.VITE_TEST_LIMITS) && localStorage.getItem('no-account') === 'on'

/** Whether someone has to sign in first. Not known for a moment after the app opens. */
export function useNeedsAccount(): boolean | undefined {
  const { state, email } = useAccount()
  if (!hasAccounts || notInTests()) return false
  if (state === 'loading' && !email) return undefined
  return state === 'out'
}

/** Around a page for people with an account. The others sign in here, and then see it. */
export function NeedsAccount({ why, children }: { why: string; children: ReactNode }) {
  const needs = useNeedsAccount()
  if (needs === undefined) return null
  return needs ? <SignIn why={why} /> : children
}
