// Opens a song from a link to a file, such as one a band shares. It reads only
// plain text, and never a web page: we don't take songs from chord sites.

const LONGEST = 200_000
const WAIT = 10_000

export type FromLink = { text: string } | { problem: 'address' | 'page' | 'unreachable' | 'long' }

/** Some sites show a file on a page, and keep the file itself elsewhere. */
export function fileAddress(typed: string): string | undefined {
  let url: URL
  try {
    url = new URL(/^[a-z]+:/i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' || !url.hostname.includes('.')) return undefined
  if (url.hostname === 'github.com') {
    const [, owner, repo, kind, ...rest] = url.pathname.split('/')
    if (kind === 'blob' && rest.length) return `https://raw.githubusercontent.com/${owner}/${repo}/${rest.join('/')}`
  }
  if (url.hostname === 'gist.github.com') return `https://gist.githubusercontent.com${url.pathname}/raw`
  if (/^(www\.)?dropbox\.com$/.test(url.hostname)) {
    url.hostname = 'dl.dropboxusercontent.com'
    url.searchParams.delete('dl')
  }
  return url.href
}

const isPage = (text: string) => /^\s*(<!doctype|<html|<\?xml|<head|<body)/i.test(text)

export async function readLink(typed: string): Promise<FromLink> {
  const address = fileAddress(typed)
  if (!address) return { problem: 'address' }
  try {
    const response = await fetch(address, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT) })
    if (!response.ok) return { problem: 'unreachable' }
    if (/html|xml/i.test(response.headers.get('Content-Type') ?? '')) return { problem: 'page' }
    if (Number(response.headers.get('Content-Length') ?? 0) > LONGEST) return { problem: 'long' }
    const text = await response.text()
    if (text.length > LONGEST) return { problem: 'long' }
    return isPage(text) || text.includes('\u0000') ? { problem: 'page' } : { text }
  } catch {
    // The usual answer of a web page: other sites may not read it.
    return { problem: 'page' }
  }
}
