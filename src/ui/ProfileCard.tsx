import { useState, type ReactNode } from 'react'
import { ACCENTS, LONGEST_NAME, readPhoto, type Accent, type Profile } from '../account/useProfile'
import type { Theme } from '../theme/theme'
import { Problem, TextField } from './AddSong'
import { Icon } from './Icon'

type Props = {
  profile: Profile
  onProfile: (next: Profile) => Promise<void>
  theme: Theme
  onTheme: (theme: Theme) => void
  editing: boolean
  onEdit: () => void
  onDone: () => void
  /** Who is signed in, and how syncing goes. */
  children: ReactNode
}

const ACCENT_NAMES: Record<Accent, string> = { pine: 'Pine', amber: 'Amber', coral: 'Coral', blue: 'Blue', violet: 'Violet' }

export function ProfileCard({ profile, onProfile, theme, onTheme, editing, onEdit, onDone, children }: Props) {
  const [name, setName] = useState(profile.name)
  const [problem, setProblem] = useState('')

  async function choose(file?: File) {
    if (!file) return
    setProblem('')
    const photo = await readPhoto(file).catch(() => undefined)
    if (!photo) return setProblem("We can't read that picture. Try another one, such as a JPEG or PNG.")
    await onProfile({ ...profile, photo })
  }

  return (
    <section className="profile" aria-label="Your profile">
      <div className="profile-top">
        <div className="photo-box">
          {profile.photo ? (
            <img className="photo" src={profile.photo} alt="Your photo" />
          ) : (
            <span className="photo">
              <Icon name="person" />
            </span>
          )}
          <label className="photo-change">
            <Icon name="camera" />
            <input
              type="file"
              accept="image/*"
              aria-label={profile.photo ? 'Change photo' : 'Add a photo'}
              onChange={(event) => {
                void choose(event.target.files?.[0])
                // So the same picture can be chosen again.
                event.target.value = ''
              }}
            />
          </label>
        </div>
        <div>
          <p className="heading profile-name">{profile.name || 'Your name'}</p>
          {children}
        </div>
        <button type="button" className="icon-button" aria-label="Edit profile" aria-expanded={editing} onClick={onEdit}>
          <Icon name="edit" />
        </button>
      </div>
      <Problem>{problem}</Problem>
      {editing && (
        <form
          className="step profile-edit"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void onProfile({ ...profile, name: name.trim().slice(0, LONGEST_NAME) }).then(onDone)
          }}
        >
          <TextField name="Your name" placeholder="What should we call you?" value={name} onChange={setName} />
          <p className="small muted">Only you see your name and photo. They sync locked, like your songs.</p>
          <div className="controls-main">
            {profile.photo && (
              <button type="button" className="button label" onClick={() => void onProfile({ ...profile, photo: undefined })}>
                Remove photo
              </button>
            )}
            <button className="button main label">Save profile</button>
          </div>
        </form>
      )}
      <div className="profile-look">
        <fieldset className="accents">
          <legend className="small muted">Personalize Accent</legend>
          {ACCENTS.map((accent) => (
            <label key={accent} className="accent" data-accent={accent}>
              <input
                type="radio"
                name="accent"
                aria-label={ACCENT_NAMES[accent]}
                checked={(profile.accent ?? 'pine') === accent}
                onChange={() => void onProfile({ ...profile, accent })}
              />
              <Icon name="check" />
            </label>
          ))}
        </fieldset>
        <label className="theme-choice small">
          <span className="muted">Theme:</span>
          <select className="label" value={theme} onChange={(event) => onTheme(event.target.value as Theme)}>
            <option value="dark">Campfire</option>
            <option value="light">Daylight</option>
          </select>
        </label>
      </div>
    </section>
  )
}
