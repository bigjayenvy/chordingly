import { useEffect, useEffectEvent, useState } from 'react'
import type { Status } from '../player/transport'
import { canListen, listen } from './microphone'
import { StopDetector } from './stopDetector'

/**
 * Listens while a song plays, and calls back with how long ago the player
 * stopped. The microphone is off whenever the song isn't running.
 */
export function useListening(on: boolean, status: Status, barMs: number, onStopped: (ago: number) => void): 'off' | 'on' | 'failed' {
  const [failed, setFailed] = useState(false)
  const running = on && canListen() && (status === 'count-in' || status === 'playing')
  const heard = useEffectEvent((detector: StopDetector, level: number) => {
    const now = performance.now()
    const stopped = detector.hear(level, now, status === 'count-in')
    if (stopped !== undefined) onStopped(now - stopped)
  })
  const makeDetector = useEffectEvent(() => new StopDetector(barMs))
  useEffect(() => {
    if (!running) return
    setFailed(false)
    const detector = makeDetector()
    return listen(
      (level) => heard(detector, level),
      () => setFailed(true),
    )
  }, [running])
  return !running ? 'off' : failed ? 'failed' : 'on'
}
