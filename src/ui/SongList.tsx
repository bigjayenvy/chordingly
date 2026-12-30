import type { Listed } from '../published/protocol'

/**
 * Who played it first, or else who wrote it. "John Newton (words), traditional
 * tune" is just "John Newton" in a list.
 */
export function shortCredit({ composer, originalArtist }: Listed) {
  return (originalArtist ?? composer ?? '').split(' (')[0]
}
