// Where a published song can be heard, and an artist be found. Only links to
// these places, and only the part that says what it is, so nobody is followed
// by what comes after.

export type Listen = { spotify?: string; apple?: string; youtube?: string }
export const SERVICES = [
  ['spotify', 'Spotify', 'https://open.spotify.com/track/…'],
  ['apple', 'Apple Music', 'https://music.apple.com/…'],
  ['youtube', 'YouTube', 'https://youtu.be/…'],
] as const
/** An artist's page can also lead to where they talk to their fans. */
export const LINKS = [
  ['spotify', 'Spotify', 'https://open.spotify.com/artist/…'],
  ['apple', 'Apple Music', 'https://music.apple.com/…'],
  ['youtube', 'YouTube', 'https://youtube.com/@…'],
  ['facebook', 'Facebook', 'https://facebook.com/…'],
  ['instagram', 'Instagram', 'https://instagram.com/…'],
  ['tiktok', 'TikTok', 'https://tiktok.com/@…'],
  ['x', 'X', 'https://x.com/…'],
] as const
export type Service = (typeof LINKS)[number][0]
export type Links = Partial<Record<Service, string>>

const RULES: Record<Service, { hosts: RegExp; keep: string[] }> = {
  spotify: { hosts: /^(open\.spotify\.com|spotify\.link)$/, keep: [] },
  apple: { hosts: /^((geo\.)?music\.apple\.com|itunes\.apple\.com)$/, keep: ['i'] },
  youtube: { hosts: /^((www|m|music)\.)?youtube\.com$|^youtu\.be$/, keep: ['v', 'list'] },
  facebook: { hosts: /^((www|m|web)\.)?facebook\.com$|^fb\.me$/, keep: ['id'] },
  instagram: { hosts: /^(www\.)?instagram\.com$/, keep: [] },
  tiktok: { hosts: /^((www|m|vm|vt)\.)?tiktok\.com$/, keep: [] },
  x: { hosts: /^((www|mobile)\.)?(x|twitter)\.com$/, keep: [] },
}

/** The link without what tracks people. Undefined when it isn't one to this service. */
export function cleanLink(service: Service, raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.length > 500) return undefined
  const text = raw.trim()
  let link: URL
  try {
    link = new URL(/^[a-z]+:/i.test(text) ? text : `https://${text}`)
  } catch {
    return undefined
  }
  const { hosts, keep } = RULES[service]
  if (link.protocol !== 'https:' || link.username || link.port || !hosts.test(link.hostname) || link.pathname.length < 2) return undefined
  const kept = new URLSearchParams(keep.flatMap((name) => (link.searchParams.has(name) ? [[name, link.searchParams.get(name)!]] : [])))
  return `https://${link.hostname}${link.pathname}${kept.size ? `?${kept}` : ''}`
}

/** Only good links, or nothing at all. */
export function cleanListen(raw: unknown): Listen | undefined {
  const given = (raw ?? {}) as Record<string, unknown>
  const good = SERVICES.flatMap(([service]) => {
    const link = cleanLink(service, given[service])
    return link ? [[service, link]] : []
  })
  return good.length ? (Object.fromEntries(good) as Listen) : undefined
}
