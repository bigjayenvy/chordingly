import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ON_LIVE_SITE } from '../src/account/google'
import { LEGAL, LEGAL_READY } from '../src/legal/legal'
import { readPieces, readText } from '../src/legal/readText'

describe('legal texts', () => {
  it.each(Object.entries(LEGAL))('%s has no blanks left once it is in force', (_, { text }) => {
    const blanks = text.match(/\[[^\]]+\](?!\()/g) ?? []
    if (LEGAL_READY) expect(blanks).toEqual([])
    else expect(blanks.length).toBeGreaterThan(0)
  })
  it.each(Object.entries(LEGAL))('%s is all of a kind the app can show', (_, { text }) => {
    const blocks = readText(text)
    expect(blocks[0]!.kind).toBe('heading')
    const shown = JSON.stringify(blocks.map((b) => (b.kind === 'text' || b.kind === 'heading' ? readPieces(b.text).map((p) => p.text) : b)))
    // Nothing of the Markdown may be left over in a paragraph.
    for (const b of blocks) if (b.kind === 'text') expect(readPieces(b.text).map((p) => p.text).join('')).not.toMatch(/\*\*|^#|^\||\]\(/)
    expect(shown).not.toContain('lawyer')
    for (const b of blocks) if (b.kind === 'table') for (const row of b.rows) expect(row).toHaveLength(b.head.length)
  })
  it('reads bold words and links to our own pages only', () => {
    expect(readPieces('a **b** [c](#/privacy) [d](https://x.example)')).toEqual([
      { text: 'a ' }, { text: 'b', bold: true }, { text: ' ' }, { text: 'c', href: '#/privacy' }, { text: ' [d](https://x.example)' },
    ])
  })

  it('come before accounts on the live site', () => {
    if (ON_LIVE_SITE) expect(LEGAL_READY).toBe(true)
  })

  it('keeps the promise that nobody counts visitors', () => {
    expect(LEGAL.privacy.text).toContain('use analytics or tracking tools')
    // Without this Cloudflare adds a script of its own to the pages.
    const headers = readFileSync('public/_headers', 'utf8')
    expect(headers).toMatch(/^\/\n {2}Cache-Control: .*no-transform$/m)
  })

  it('never lets a missing file be remembered for long', () => {
    expect(readFileSync('public/_headers', 'utf8')).not.toMatch(/immutable|max-age=[1-9]/)
  })
})
