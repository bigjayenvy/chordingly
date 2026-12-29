const KEPT = 'paypal'

/**
 * Coming back from PayPal's page: takes its answer out of the address and
 * opens Premium. What was paid is asked from the server, never read from here.
 */
export function takePayPalReturn() {
  const answer = new URLSearchParams(location.search).get('premium')
  if (answer !== 'back' && answer !== 'left') return
  sessionStorage.setItem(KEPT, answer)
  history.replaceState(null, '', '/#/premium')
}

export const cameFromPayPal = () => sessionStorage.getItem(KEPT) as 'back' | 'left' | null
export const forgetPayPal = () => sessionStorage.removeItem(KEPT)
