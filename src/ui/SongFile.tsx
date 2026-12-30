import { useState } from 'react'
import { readBackup, writeBackup } from '../songs/backup'
import { tellStored } from '../storage/db'
import { records } from '../storage/records'
import { Problem } from './AddSong'
import { Icon } from './Icon'
import { useNeedsAccount } from './NeedsAccount'
import { address } from './useRoute'

const LARGEST = 20_000_000
export const some = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`

/** Puts everything the player made in a file, among their downloads. */
export async function saveCopy() {
  const url = URL.createObjectURL(new Blob([writeBackup(await records.read())], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `chordingly-songs-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  // Some browsers only start reading it a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Everything the player made, to a file and back. `onRestored` shows what came in. */
export function SongFile({ onRestored }: { onRestored: () => void }) {
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const needsAccount = useNeedsAccount()

  async function save() {
    setProblem('')
    try {
      await saveCopy()
      setMessage('Your copy is in your downloads. Keep it somewhere safe.')
    } catch {
      setMessage('')
      setProblem("We couldn't make the file. Close the app, open it and try again.")
    }
  }

  async function open(file?: File) {
    if (!file) return
    setMessage('')
    setProblem('')
    try {
      const found = file.size <= LARGEST ? readBackup(await file.text(), await records.read()) : undefined
      if (!found) return setProblem("That isn't a file from Chordingly. Choose one you made with Save a copy.")
      const changes = Object.entries(found.add).map(([name, value]) => ({ name, was: '', json: JSON.stringify(value) }))
      await records.write(changes)
      if (changes.length) {
        tellStored('songs')
        onRestored()
      }
      const added = [found.songs && some(found.songs, 'song'), found.sets && some(found.sets, 'set-list')].filter(Boolean).join(' and ')
      setMessage(
        [
          added ? `Added ${added}.` : 'Nothing new in that file. You have it all already.',
          found.unread > 0 && `We couldn't read ${found.unread} of them.`,
        ]
          .filter(Boolean)
          .join(' '),
      )
    } catch {
      setProblem("We couldn't save what's in that file. Your browser may be in private mode, or out of space.")
    }
  }

  return (
    <section className="part">
      <h2 className="heading">A Copy of Your Songs</h2>
      <div className="panel step">
        <p className="body muted">
          Save your songs, set-lists and stars to a file. Open it on another device, or at another address of Chordingly. Nothing
          you already have there is replaced.
        </p>
        <div className="controls-main">
          <button type="button" className="button label" onClick={() => void save()}>
            <Icon name="download" /> Save a copy
          </button>
          {needsAccount ? (
            <a className="button label" href={address({ screen: 'account' })}>
              Sign in to open one
            </a>
          ) : (
            <label className="button label file">
              <Icon name="publish" /> Open a copy
              <input
                type="file"
                accept=".json,application/json"
                onChange={(event) => {
                  void open(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
            </label>
          )}
        </div>
        <p role="status" className={message ? 'body' : 'visually-hidden'}>
          {message}
        </p>
        <Problem>{problem}</Problem>
      </div>
    </section>
  )
}
