import { useState } from 'react'
import { HOME, stayHere } from '../moved'
import { Problem } from './AddSong'
import { Icon } from './Icon'
import { saveCopy, some } from './SongFile'
import { useScreen } from './useScreen'

/** At the old address, for whoever still has songs there. Everyone else is sent on. */
export function Moved({ songs, sets }: { songs: number; sets: number }) {
  useScreen('Moved')
  const [state, setState] = useState<'' | 'saved' | 'failed'>('')
  const what = [songs && some(songs, 'song'), sets && some(sets, 'set-list')].filter(Boolean).join(' and ')
  return (
    <main className="page ready">
      <header>
        <h1 className="title">Chordingly has moved</h1>
        <p className="body muted">Our home is now chordingly.com. You still have {what} here, so take everything with you.</p>
      </header>
      <section className="panel step">
        <h2 className="heading">If you sync</h2>
        <p className="body muted">Sign in at chordingly.com and unlock your songs. They come along by themselves.</p>
      </section>
      <section className="panel step">
        <h2 className="heading">If you don't</h2>
        <p className="body muted">Save a copy here. At chordingly.com, choose Open a copy under Your songs.</p>
        <button type="button" className="button label" onClick={() => void saveCopy().then(() => setState('saved'), () => setState('failed'))}>
          <Icon name="download" /> Save a copy
        </button>
        <p role="status" className={state === 'saved' ? 'body' : 'visually-hidden'}>
          {state === 'saved' && 'Your copy is in your downloads.'}
        </p>
        <Problem>{state === 'failed' && "We couldn't make the file. Close the app, open it and try again."}</Problem>
      </section>
      <a className="button main label" href={`${HOME}#/songs/own`}>
        Go to chordingly.com
      </a>
      <button type="button" className="link label back" onClick={stayHere}>
        Open my songs here for now
      </button>
    </main>
  )
}
