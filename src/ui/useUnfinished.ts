import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_DRAFT, hasContent, isNewText } from '../songs/draft'
import { keepUnfinished, stashUnfinished, type Unfinished } from '../storage/unfinished'
import type { Route } from './useRoute'

/** Long enough that typing isn't saved letter by letter. */
const WAIT = 300

/** The song that is being added. It is kept as it changes, so closing the app loses nothing. */
export function useUnfinished(first: Unfinished, route: Route) {
  const [draft, setDraft] = useState(first.draft)
  const [reached, setReached] = useState(first.step)
  // Where to go on. Going back to the text doesn't undo how far it was.
  const at = route.screen === 'add' && route.step !== 'paste' ? route.step : reached
  if (at !== reached) setReached(at)

  const kept = useRef({ draft, at })
  const waiting = useRef<(closing?: boolean) => void>(undefined)
  useEffect(() => {
    if (kept.current.draft === draft && kept.current.at === at) return
    const save = (closing = false) => {
      waiting.current = undefined
      kept.current = { draft, at }
      const now = hasContent(draft) ? { draft, step: at } : undefined
      if (closing) stashUnfinished(now)
      void keepUnfinished(now)
    }
    waiting.current = save
    // By its place, as it may have become a song by then.
    const timer = setTimeout(() => waiting.current?.(), WAIT)
    return () => clearTimeout(timer)
  }, [draft, at])
  // A phone may close the app at any time once it is out of sight.
  useEffect(() => {
    const now = () => document.visibilityState === 'hidden' && waiting.current?.(true)
    const leaving = () => waiting.current?.(true)
    document.addEventListener('visibilitychange', now)
    addEventListener('pagehide', leaving)
    return () => {
      document.removeEventListener('visibilitychange', now)
      removeEventListener('pagehide', leaving)
    }
  }, [])

  return {
    draft,
    setDraft,
    /** Where to go on with it, when there is one. */
    step: !hasContent(draft) ? undefined : draft.rows.length && !isNewText(draft) ? at : ('paste' as const),
    /** It is a song now. The steps may still show it for a moment. */
    done: useCallback(() => {
      waiting.current = undefined
      return keepUnfinished()
    }, []),
    clear: useCallback(() => {
      setReached('check')
      setDraft(EMPTY_DRAFT)
    }, []),
  }
}

