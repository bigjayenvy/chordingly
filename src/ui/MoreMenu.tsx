import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

/** Three dots with what is needed less often. It closes on Escape, on a choice, and on a tap elsewhere. */
export function MoreMenu({ about, children }: { /** What it is for, such as a song's title. */ about: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => !box.current!.contains(event.target as Node) && setOpen(false)
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      box.current!.querySelector('button')!.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div className="more-menu" ref={box}>
      <button type="button" className="icon-button" aria-label={`More for ${about}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="more" />
      </button>
      {open && <div className="more-list">{children(() => setOpen(false))}</div>}
    </div>
  )
}
