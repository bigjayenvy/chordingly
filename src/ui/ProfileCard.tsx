import { useState, type ReactNode } from 'react'
import { LONGEST_NAME, readPhoto, type Profile } from '../account/useProfile'
import type { Theme } from '../theme/theme'
import { Problem, TextField } from './AddSong'
import { Icon } from './Icon'
import { ThemeSwitch } from './ThemeSwitch'

type Props = {
  profile: Profile
  onProfile: (next: Profile) => Promise<void>
  theme: Theme
  onTheme: (theme: Theme) => void
  /** Who is signed in, and how syncing goes. */
  children: ReactNode
}

export function ProfileCard({ profile, onProfile, theme, onTheme, children }: Props) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')

  const save = (next: Profile) =>
    onProfile(next).then(
      () => true,
      () => {
        setProblem("We couldn't save that. Close the app, open it and try again.")
        return false
      },
    )

  async function choose(file?: File) {
    if (!file) return
    setProblem('')
    const photo = await readPhoto(file).catch(() => undefined)
    if (!photo) return setProblem("We can't read that picture. Try another one, such as a JPEG or PNG.")
    await save({ ...profile, photo })
  }

  return (
    <section className="card profile" aria-label="Your profile">
      <div className="profile-top">
        {profile.photo ? (
          <img className="photo" src={profile.photo} alt="Your photo" />
        ) : (
          <span className="photo">
            <Icon name="account" />
          </span>
        )}
        <div>
          <p className="heading">{profile.name || 'Your name'}</p>
          {children}
        </div>
      </div>
      {editing ? (
        <form
          className="step"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            setProblem('')
            void save({ ...profile, name: name.trim().slice(0, LONGEST_NAME) }).then((ok) => ok && setEditing(false))
          }}
        >
          <TextField name="Your name" placeholder="What should we call you?" value={name} onChange={setName} />
          <div className="controls-main">
            <label className="button label file">
              <Icon name="camera" /> {profile.photo ? 'Change photo' : 'Add a photo'}
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  void choose(event.target.files?.[0])
                  // So the same picture can be chosen again.
                  event.target.value = ''
                }}
              />
            </label>
            {profile.photo && (
              <button type="button" className="button label" onClick={() => void save({ name: profile.name })}>
                Remove photo
              </button>
            )}
          </div>
          <p className="small muted">Only you see your name and photo. They sync locked, like your songs.</p>
          <button className="button main label">Save profile</button>
        </form>
      ) : (
        <button
          type="button"
          className="link label back"
          onClick={() => {
            setName(profile.name)
            setEditing(true)
          }}
        >
          <Icon name="edit" /> Edit profile
        </button>
      )}
      <Problem>{problem}</Problem>
      <ThemeSwitch theme={theme} onChange={onTheme} />
    </section>
  )
}
