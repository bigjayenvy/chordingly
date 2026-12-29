// A picking pattern of our own, eight notes to the bar, over G, D, Em and C.
const SHAPES = {
  G: ['E3', 'D0', 'G0', 'B0', 'e3', 'B0', 'G0', 'D0'],
  D: ['D0', 'G2', 'B3', 'e2', 'B3', 'G2', 'B3', 'G2'],
  Em: ['E0', 'D2', 'G0', 'B0', 'e0', 'B0', 'G0', 'D2'],
  C: ['A3', 'D2', 'G0', 'B1', 'e0', 'B1', 'G0', 'D2'],
}
type Name = keyof typeof SHAPES

export function tabOf(...names: Name[]) {
  const stave = ['e', 'B', 'G', 'D', 'A', 'E'].map(
    (string) => `${string}|${names.map((n) => `-${SHAPES[n].map((note) => (note[0] === string ? note[1] : '-') + '-').join('')}|`).join('')}`,
  )
  const above = '   ' + names.map((n) => n.padEnd(18)).join('').trimEnd()
  return { stave: stave.join('\n'), above }
}
const first = tabOf('G', 'D')
const second = tabOf('Em', 'C')

export const TAB_SONG = `Lantern Pattern

[Intro]
${first.above}
${first.stave}

${second.above}
${second.stave}

[Verse]
${first.above}
${first.stave}
   Lanterns  drifting over the water

${second.above}
${second.stave}
   Nobody    hurries  tonight

[Chorus]
G            D
Sing it soft and slow
`
