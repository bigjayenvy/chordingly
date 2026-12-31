import { useState } from 'react'
import { useAccount } from '../account/useAccount'
import type { Counts, Numbers } from '../published/protocol'
import { StepPage } from './AddSong'
import { Again, useAnswer } from './Publish'
import { address, goTo } from './useRoute'

const add = (all: Counts[]): Counts =>
  all.reduce((sum, one) => ({ open: sum.open + one.open, play: sum.play + one.play, listen: sum.listen + one.listen }), { open: 0, play: 0, listen: 0 })

function Figures({ counts, page }: { counts: Counts; /** An artist's page can't be played. */ page?: boolean }) {
  const shown: [string, number][] = [['Opened', counts.open], ...(page ? [] : [['Played', counts.play] as [string, number]]), ['Listen taps', counts.listen]]
  return (
    <dl className="figures">
      {shown.map(([name, value]) => (
        <div key={name}>
          <dt className="small muted">{name}</dt>
          <dd className="heading">{value.toLocaleString('en')}</dd>
        </div>
      ))}
    </dl>
  )
}

/** For an artist: how often their published songs and their page are used. */
export function NumbersPage() {
  const { state } = useAccount()
  const { answer, failed, again } = useAnswer<Numbers>('/numbers', state !== 'out' && state !== 'loading')
  const [span, setSpan] = useState<'month' | 'all'>('month')
  const back = () => goTo({ screen: 'account' })
  const intro = 'How often people open and play your published songs.'
  if (state === 'out') {
    return (
      <StepPage title="Your numbers" intro={intro} back={back}>
        <a className="button main label" href={address({ screen: 'account' })}>
          Sign in first
        </a>
      </StepPage>
    )
  }
  if (!answer) {
    return (
      <StepPage title="Your numbers" intro={intro} back={back}>
        {failed ? <Again onAgain={again} /> : <p className="body muted">One moment…</p>}
      </StepPage>
    )
  }
  const songs = [...answer.songs].sort((a, b) => b[span].play - a[span].play || b[span].open - a[span].open)
  return (
    <StepPage title="Your numbers" intro={intro} back={back}>
      {!songs.length ? (
        <>
          <p className="body">Publish a song first. Its numbers show here.</p>
          <a className="button main label" href={address({ screen: 'my-artist' })}>
            Publish your first song
          </a>
        </>
      ) : (
        <>
          <div className="segments" role="radiogroup" aria-label="From when">
            {([['month', 'Last 30 days'], ['all', 'All time']] as const).map(([value, name]) => (
              <label key={value} className="segment-option label">
                <input type="radio" name="span" checked={span === value} onChange={() => setSpan(value)} />
                {name}
              </label>
            ))}
          </div>
          {songs.length > 1 && (
            <section className="publish-card" aria-labelledby="all-songs">
              <h2 className="label" id="all-songs">All your songs</h2>
              <Figures counts={add(songs.map((song) => song[span]))} />
            </section>
          )}
          {answer.page && (
            <section className="publish-card" aria-labelledby="your-page">
              <h2 className="label" id="your-page">Your artist page</h2>
              <Figures counts={answer.page[span]} page />
            </section>
          )}
          {songs.map((song) => (
            <section key={song.id} className="publish-card" aria-labelledby={song.id}>
              <h2 className="label" id={song.id}>{song.title}</h2>
              <Figures counts={song[span]} />
            </section>
          ))}
          <div className="small muted step">
            <p>
              <strong>Opened</strong> is someone looking at the page. <strong>Played</strong> is someone playing the song, also when they follow you with Share and Play.{' '}
              <strong>Listen taps</strong> are taps on Spotify, Apple Music or YouTube.
            </p>
            <p>Each phone counts once a day. Your own visits don't count while you're signed in, and nobody can see who the others were. Counting began at the start of 2027.</p>
          </div>
        </>
      )}
    </StepPage>
  )
}
