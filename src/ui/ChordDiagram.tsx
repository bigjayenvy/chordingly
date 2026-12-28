import type { Shape } from '../chords/shapes'

const STRING_GAP = 20
const FRET_GAP = 24
const FRETS = 4
const DOT = 9
const LEFT = 28 // Room for the fret number.
const TOP = 20 // Room for the open and muted marks.
const WIDTH = LEFT + STRING_GAP * 5 + LEFT
const HEIGHT = TOP + FRET_GAP * FRETS + DOT / 2
const STRINGS = ['low E', 'A', 'D', 'G', 'B', 'high e']

export function ChordDiagram({ shape: { frets, fingers } }: { shape: Shape }) {
  const held = frets.filter((f): f is number => !!f)
  // Start at the nut when the shape fits there.
  const first = Math.max(...held, 0) <= FRETS ? 1 : Math.min(...held)
  const x = (string: number) => LEFT + string * STRING_GAP
  const y = (fret: number) => TOP + (fret - first + 0.5) * FRET_GAP

  const barres = [1, 2, 3, 4].flatMap((finger) => {
    const strings = [...fingers.keys()].filter((i) => fingers[i] === finger)
    return strings.length > 1 ? [{ from: strings[0]!, to: strings.at(-1)!, fret: frets[strings[0]!]! }] : []
  })

  return (
    <svg className="diagram small" width={WIDTH} height={HEIGHT} role="img" aria-label={describe({ frets, fingers })}>
      {first > 1 && (
        <text x={LEFT - DOT * 2} y={y(first)} className="diagram-fret">
          {first}
        </text>
      )}
      {Array.from({ length: FRETS + 1 }, (_, i) => (
        <line
          key={i}
          x1={x(0)}
          x2={x(5)}
          y1={TOP + i * FRET_GAP}
          y2={TOP + i * FRET_GAP}
          className={i === 0 && first === 1 ? 'diagram-nut' : 'diagram-line'}
        />
      ))}
      {frets.map((fret, i) => (
        <g key={i}>
          <line x1={x(i)} x2={x(i)} y1={TOP} y2={TOP + FRETS * FRET_GAP} className="diagram-line" />
          {fret === 0 && <circle cx={x(i)} cy={TOP / 2 - 1} r={5} className="diagram-open" />}
          {fret === null && (
            <path d={`M${x(i) - 4} ${TOP / 2 - 5}l8 8m0 -8l-8 8`} className="diagram-open" />
          )}
        </g>
      ))}
      {barres.map(({ from, to, fret }) => (
        <line key={from} x1={x(from)} x2={x(to)} y1={y(fret)} y2={y(fret)} className="diagram-barre" />
      ))}
      {frets.map(
        (fret, i) =>
          !!fret && (
            <g key={i}>
              <circle cx={x(i)} cy={y(fret)} r={DOT} className="diagram-dot" />
              <text x={x(i)} y={y(fret)} className="diagram-finger">
                {fingers[i]}
              </text>
            </g>
          ),
      )}
    </svg>
  )
}

function describe({ frets, fingers }: Shape) {
  return frets
    .map((fret, i) => {
      if (fret === null) return `${STRINGS[i]} not played`
      return fret === 0 ? `${STRINGS[i]} open` : `${STRINGS[i]} fret ${fret}, finger ${fingers[i]}`
    })
    .join('. ')
}
