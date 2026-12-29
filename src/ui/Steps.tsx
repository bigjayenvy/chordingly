import { useState } from 'react'
import type { Autosave } from './useAutosave'
import type { EditStep } from './useRoute'

const STEPS: [EditStep, string][] = [
  ['check', 'Chords & lyrics'],
  ['details', 'Song details'],
  ['tempo', 'Tempo'],
]

type Props = {
  at: EditStep
  onJump: (step: EditStep) => void
  /** Only for a song that exists already. */
  autosave?: Autosave
}

/** Goes straight to another step. It stays in sight on a long song. */
export function Steps({ at, onJump, autosave }: Props) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <nav className="steps" aria-label="Steps">
        <div className="segments">
          {STEPS.map(([step, name]) => (
            <button
              key={step}
              type="button"
              className="segment-option label"
              aria-current={step === at ? 'step' : undefined}
              onClick={() => step !== at && onJump(step)}
            >
              {name}
            </button>
          ))}
        </div>
      </nav>
      {autosave && (
        <div className="autosave small">
          <p role="status" className={autosave.failed ? 'small problem' : 'small muted'}>
            {autosave.message}
          </p>
          {autosave.undo && !asking && (
            <button type="button" className="text-button" onClick={() => setAsking(true)}>
              Undo all changes
            </button>
          )}
          {autosave.undo && asking && (
            <div className="controls-main" role="group" aria-label="Undo all changes">
              <button type="button" className="button label" autoFocus onClick={() => setAsking(false)}>
                Keep changes
              </button>
              <button
                type="button"
                className="button label"
                onClick={() => {
                  setAsking(false)
                  autosave.undo!()
                }}
              >
                Undo all
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
