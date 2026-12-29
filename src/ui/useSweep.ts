import { useEffect, type RefObject } from 'react'
import type { Transport } from '../player/transport'

/**
 * Fills the current line from left to right in time with the song. It writes
 * to the page directly, as React has no need to know about every frame.
 */
export function useSweep(player: RefObject<HTMLElement | null>, transport: Transport) {
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const draw = () => {
      const progress = transport.lineProgress()
      for (const el of player.current?.querySelectorAll<HTMLElement>('[data-current] [data-from]') ?? []) {
        const from = Number(el.dataset.from)
        const part = Math.min(1, Math.max(0, (progress - from) / (Number(el.dataset.to) - from)))
        // With less motion, whole words light up instead.
        const filled = `${calm.matches ? (part > 0 ? 100 : 0) : Math.round(part * 1000) / 10}%`
        if (el.style.getPropertyValue('--filled') !== filled) el.style.setProperty('--filled', filled)
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [player, transport])
}
