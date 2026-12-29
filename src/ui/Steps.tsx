import type { EditStep } from './useRoute'

const STEPS: [EditStep, string][] = [
  ['check', 'Chords & lyrics'],
  ['details', 'Song details'],
  ['tempo', 'Tempo'],
]

/** Goes straight to another step. It stays in sight on a long song. */
export function Steps({ at, onJump }: { at: EditStep; onJump: (step: EditStep) => void }) {
  return (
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
  )
}
