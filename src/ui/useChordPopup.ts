import { useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent } from 'react'

export type OpenChord = {
  name: string
  /** The value of data-chord on its button. */
  id: string
  line: number
  /** Taps stay open until the next tap. Hover and focus close on leaving. */
  by: 'tap' | 'hover' | 'focus'
}

const chordAt = (target: EventTarget) => (target as Element).closest<HTMLElement>('[data-chord]')

/** Opens and closes the chord pop-up for touch, mouse and keyboard. */
export function useChordPopup() {
  const [open, setOpen] = useState<OpenChord>()
  const pointer = useRef('')

  function show(button: HTMLElement, by: OpenChord['by']) {
    setOpen({ name: button.textContent, id: button.dataset.chord!, line: Number(button.dataset.line), by })
  }

  /** Returns true when the tap was about the pop-up, and must do nothing else. */
  function handleClick(event: MouseEvent): boolean {
    const button = chordAt(event.target)
    const byMouse = event.detail > 0 && pointer.current === 'mouse'
    if (button) {
      // With a mouse, hovering has already opened it.
      if (byMouse) show(button, 'hover')
      else if (open?.id === button.dataset.chord) setOpen(undefined)
      else show(button, 'tap')
      return true
    }
    const wasTapped = open?.by === 'tap'
    setOpen(undefined)
    return wasTapped && !(event.target as Element).closest('button')
  }

  return {
    open,
    close: () => setOpen(undefined),
    handleClick,
    listeners: {
      onPointerDown: (event: PointerEvent) => {
        pointer.current = event.pointerType
      },
      onPointerOver: (event: PointerEvent) => {
        const button = event.pointerType === 'mouse' && chordAt(event.target)
        if (button) show(button, 'hover')
      },
      onPointerOut: (event: PointerEvent) => {
        if (event.pointerType === 'mouse' && chordAt(event.target)) {
          setOpen((now) => (now?.by === 'hover' ? undefined : now))
        }
      },
      onFocus: (event: FocusEvent) => {
        const button = chordAt(event.target)
        if (button?.matches(':focus-visible')) show(button, 'focus')
      },
      onBlur: (event: FocusEvent) => {
        if (chordAt(event.target)) setOpen((now) => (now?.by === 'focus' ? undefined : now))
      },
    },
  }
}
