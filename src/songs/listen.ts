// Where a published song can be heard. Only links to these three, and only the
// part that says which song it is, so nobody is followed by what comes after.

export type Listen = { spotify?: string; apple?: string; youtube?: string }
export const SERVICES = [
  ['spotify', 'Spotify', 'https://open.spotify.com/track/…'],
  ['apple', 'Apple Music', 'https://music.apple.com/…'],
  ['youtube', 'YouTube', 'https://youtu.be/…'],
] as const
export type Service = (typeof SERVICES)[number][0]

const RULES: Record<Service, { hosts: RegExp; keep: string[] }> = {
  spotify: { hosts: /^(open\.spotify\.com|spotify\.link)$/, keep: [] },
  apple: { hosts: /^((geo\.)?music\.apple\.com|itunes\.apple\.com)$/, keep: ['i'] },
  youtube: { hosts: /^((www|m|music)\.)?youtube\.com$|^youtu\.be$/, keep: ['v', 'list'] },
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
