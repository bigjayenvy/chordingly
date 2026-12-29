import privacy from '../../legal/privacy.md?raw'
import terms from '../../legal/terms.md?raw'

/**
 * Turn this on once a lawyer has approved both texts and every [blank] in them
 * is filled in. Until then they are on the preview only, marked as drafts. A
 * test refuses to let it be turned on while a blank is left.
 */
export const LEGAL_READY = false

export const showLegal = LEGAL_READY || !import.meta.env.VITE_LIVE_SITE

export const LEGAL = {
  terms: { title: 'Terms of use', text: terms },
  privacy: { title: 'Privacy policy', text: privacy },
}
export type LegalPage = keyof typeof LEGAL
