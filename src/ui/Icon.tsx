// Rounded lines, two pixels thick, drawn on a 24 by 24 grid. They take the
// colour of the text beside them and are never read out: the words are.

const PATHS = {
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M9 5.5v13M15 5.5v13',
  minus: 'M6 12h12',
  plus: 'M12 6v12M6 12h12',
  top: 'M6 5h12M12 19V9M7.5 13.5 12 9l4.5 4.5',
  stop: 'M7 7h10v10H7z',
  home: 'M4 11.5 12 5l8 6.5M6.5 10v8.5h11V10',
  view: 'M5 6h14M5 12h14M5 18h9',
  next: 'M6.5 5.5v13l9-6.5zM18 5.5v13',
  set: 'M5 7h9M5 12h9M5 17h5M17.5 13v7M14 16.5h7',
  together: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 11a2.5 2.5 0 1 0-1-4.8M17 14.2c2.200.500 3.500 2.300 3.500 4.800',
  edit: 'M5 19l1-4L16 5l3 3L9 18z',
  publish: 'M12 16V5M7.500 9.500 12 5l4.500 4.500M5 19h14',
  delete: 'M5 7h14M9.500 7V5h5v2M7 7l1 12h8l1-12',
  mute: 'M12 4a2.500 2.500 0 0 1 2.500 2.500V11M9.500 9.500V11a2.500 2.500 0 0 0 4 2M6.500 11a5.500 5.500 0 0 0 9 4.200M12 16.500V20M5 5l14 14',
}
export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={name === 'play' ? 'icon filled' : 'icon'} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
