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
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c0-3.500 3-6 7.500-6s7.500 2.500 7.500 6',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  fire: 'M12 3c.500 3.500 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500.300 1.500 1 2 1.500 2 1-2 .500-5 1.500-8z',
  sync: 'M5 11a7 7 0 0 1 12-4l2 2M19 5v4h-4M19 13a7 7 0 0 1-12 4l-2-2M5 19v-4h4',
  lock: 'M7 11h10v8H7zM9 11V8a3 3 0 0 1 6 0v3',
  camera: 'M4 8h4l1.500-2.500h5L16 8h4v10.500H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  song: 'M9 18a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 9 18zM9 18V6l9-2v11M18 15a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 18 15z',
  clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4.500l3 2',
  leave: 'M10 5H5v14h5M10 12h10M16.500 8.500 20 12l-3.500 3.500',
  link: 'M10 14a4 4 0 0 0 6 .500l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.500l-3 3a4 4 0 0 0 5.700 5.700L12 17',
  person: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.200 18.800C7 16.800 9.200 15.500 12 15.500s5 1.300 5.800 3.300',
  crown: 'M4 8.500l4 3.500 4-6 4 6 4-3.500-1.500 9.500h-13z',
  playLine: 'M8 5.500v13l10.500-6.500z',
  star: 'M12 4l2.500 5.100 5.600.800-4 4 .900 5.600-5-2.700-5 2.700.900-5.600-4-4 5.600-.800z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.200 16.200 21 21',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  cloud: 'M7 18.500a4 4 0 0 1-.500-8 5.500 5.500 0 0 1 10.600-1.200A4.600 4.600 0 0 1 17 18.500z',
  shield: 'M12 3.500l7 2.500v5.500c0 4.300-3 7.500-7 9-4-1.500-7-4.700-7-9V6z',
  done: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.200l2.800 2.800L16 9.500',
  menu: 'M4 7h16M4 12h16M4 17h16',
  mail: 'M4 6h16v12H4zM4.5 6.5 12 13l7.5-6.5',
  bulb: 'M9 17.500a6 6 0 1 1 6 0v1.500H9zM10 21.500h4',
  close: 'M6.500 6.500l11 11M17.500 6.500l-11 11',
  check: 'M6 12.500l4 4 8-9',
  eye: 'M3 12c2-4 5.300-6 9-6s7 2 9 6c-2 4-5.300 6-9 6s-7-2-9-6zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  phone: 'M8 3.500h8v17H8zM11 17.500h2',
  tablet: 'M5 3.500h14v17H5zM11 17.500h2',
  laptop: 'M5 6h14v10H5zM2.500 19h19',
  edit: 'M5 19l1-4L16 5l3 3L9 18z',
  publish: 'M12 16V5M7.500 9.500 12 5l4.500 4.500M5 19h14',
  download: 'M12 5v11M7.500 11.500 12 16l4.500-4.500M5 19h14',
  delete: 'M5 7h14M9.500 7V5h5v2M7 7l1 12h8l1-12',
  mute: 'M12 4a2.500 2.500 0 0 1 2.500 2.500V11M9.500 9.500V11a2.500 2.500 0 0 0 4 2M6.500 11a5.500 5.500 0 0 0 9 4.200M12 16.500V20M5 5l14 14',
}
export type IconName = keyof typeof PATHS

/** On whatever is part of premium. The link or button says so with `aria-description={IN_PREMIUM}`. */
export const PremiumMark = () => (
  <span className="premium-mark">
    <Icon name="crown" />
  </span>
)
export const IN_PREMIUM = 'Part of premium'

export function Icon({ name, filled = name === 'play' }: { name: IconName; filled?: boolean }) {
  return (
    <svg className={filled ? 'icon filled' : 'icon'} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
