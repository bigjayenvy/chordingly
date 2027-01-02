import { useLayoutEffect, useRef, useState } from 'react'
import type { Song } from '../songs/types'
import { Icon } from './Icon'
import { SongWords } from './SongWords'

/** The whole song to read. The lower half is closed like a drawer, until it is pulled open. */
export function WordsDrawer({ song }: { song: Song }) {
  const [open, setOpen] = useState(false)
  const [height, setHeight] = useState<number>()
  const section = useRef<HTMLElement>(null)
  const words = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = words.current!
    const measure = () => setHeight(el.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  function turn() {
    setOpen(!open)
    // Closing it from the end would leave the page far below it.
    if (open && section.current!.getBoundingClientRect().top < 0) section.current!.scrollIntoView()
  }
  return (
    <section className="song-words sheet" aria-labelledby="song-words" ref={section}>
      <h2 className="heading" id="song-words">
        Chords and lyrics
      </h2>
      <div className={open ? 'drawer open' : 'drawer'} id="words-drawer" style={{ height: height && (open ? height : Math.round(height / 2)) }}>
        <div ref={words}>
          <SongWords song={song} heading="h3" />
        </div>
      </div>
      <button type="button" className="button label" aria-expanded={open} aria-controls="words-drawer" onClick={turn}>
        <Icon name={open ? 'up' : 'down'} /> {open ? 'Show less' : 'Show all'}
      </button>
    </section>
  )
}
