import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The spec asks for text contrast of at least 4.5:1 in both themes.
const css = readFileSync('brand/tokens.css', 'utf8')

function colours(theme: 'dark' | 'light'): Record<string, string> {
  const block = css.match(new RegExp(`\\[data-theme="${theme}"\\]\\{([^}]*)\\}`))![1]!
  return Object.fromEntries([...block.matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]))
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

// Text colour and the backgrounds tokens.json allows it on.
const pairs: [string, string[]][] = [
  ['ink', ['ground', 'surface', 'surface-raised']],
  ['ink-muted', ['ground', 'surface', 'surface-raised']],
  ['ink-next', ['ground', 'surface']],
  ['chord', ['ground', 'surface', 'surface-raised']],
  ['alert', ['ground', 'surface']],
  ['on-ember', ['ember']],
]

describe.each(['dark', 'light'] as const)('%s theme', (theme) => {
  const c = colours(theme)
  it.each(pairs.flatMap(([text, grounds]) => grounds.map((g) => [text, g] as const)))(
    '%s on %s is readable',
    (text, ground) => {
      expect(contrast(c[text]!, c[ground]!)).toBeGreaterThanOrEqual(4.5)
    },
  )

  // The strongest mixes behind words on the account page, as in app.css.
  const mix = (a: string, b: string, part: number) =>
    '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, '0')).join('')
  it.each(Object.keys(c).filter((name) => name.startsWith('accent-')))('words stay readable on %s', (accent) => {
    expect(contrast(c['ink-muted']!, mix(c[accent]!, c.surface!, 0.2))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(c.ink!, mix(c[accent]!, c.surface!, 0.3))).toBeGreaterThanOrEqual(4.5)
  })
  it('words stay readable on the warm side of the profile', () => {
    expect(contrast(c['ink-muted']!, mix(c.ember!, c.surface!, 0.16))).toBeGreaterThanOrEqual(4.5)
  })
})
