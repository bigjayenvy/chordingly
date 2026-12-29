import { hasAccounts, useAccount } from '../account/useAccount'
import { FREE_FOR_ALL } from './limits'

/** Only in the tests' own build, to see what the limits look like. */
const testLimits = () => Boolean(import.meta.env.VITE_TEST_LIMITS) && localStorage.getItem('limits') === 'on'

/** Whether this player may use what is part of premium. */
export function usePremium(): boolean {
  const { state, premium } = useAccount()
  // Accounts come first, as there is no other way to have premium.
  if (!hasAccounts) return true
  if (state === 'loading' || state === 'out') return FREE_FOR_ALL && !testLimits()
  // Not known yet, or no signal. Better to allow too much for a moment.
  return premium !== false
}
