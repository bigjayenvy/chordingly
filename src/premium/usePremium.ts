import { hasAccounts, useAccount } from '../account/useAccount'
import { isFreeOn } from './limits'

/** Only in the tests' own build, to see what the limits look like. */
const testLimits = () => localStorage.getItem('limits') === 'on'

/** Whether everyone still has premium. The tests choose for themselves, whatever the day. */
export const isFree = () => (import.meta.env.VITE_TEST_LIMITS ? !testLimits() : isFreeOn(Date.now()))

/** Whether this player may use what is part of premium. */
export function usePremium(): boolean {
  const { state, premium } = useAccount()
  // Accounts come first, as there is no other way to have premium.
  if (!hasAccounts) return true
  if (state === 'loading' || state === 'out') return isFree()
  // Not known yet, or no signal. Better to allow too much for a moment.
  return premium !== false
}
