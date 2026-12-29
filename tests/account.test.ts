import { describe, expect, it } from 'vitest'
import type { Item, SyncRequest } from '../src/account/protocol'
import { comeBack, sync, type Records, type SyncState } from '../src/account/sync'
import { makeCheck, makeCode, opens, openVault, readCode } from '../src/account/vault'

const song = (words: string) => ({ title: 'Mine', lyric: words })

/** Does what the real server does, without looking inside. */
function fakeServer(page = 100) {
  const items = new Map<string, Item>()
  let rev = 0
  return {
    items,
    down: false,
    async send(this: { down: boolean }, { cursor, changes }: SyncRequest) {
      if (this.down) throw new Error('offline')
      const accepted: Record<string, number> = {}
      for (const { id, data, base } of changes) {
        if ((items.get(id)?.rev ?? 0) !== base) continue
        items.set(id, { id, data, rev: ++rev })
        accepted[id] = rev
      }
      const newer = [...items.values()].filter((i) => i.rev > cursor).sort((a, b) => a.rev - b.rev)
      const some = newer.slice(0, page)
      const more = some.length < newer.length
      return { accepted, items: some.filter((i) => !(i.id in accepted)), cursor: more ? some.at(-1)!.rev : rev, more }
    },
  }
}

let clock = 1000
async function device(server: ReturnType<typeof fakeServer>, code: string) {
  const data: Record<string, unknown> = {}
  let state: SyncState | undefined
  let meanwhile = () => {}
  const records: Records = {
    read: async () => structuredClone(data),
    async write(changes) {
      meanwhile()
      meanwhile = () => {}
      const written = []
      for (const { name, was, json } of changes) {
        if ((name in data ? JSON.stringify(data[name]) : '') !== was) continue
        if (json) data[name] = JSON.parse(json)
        else delete data[name]
        written.push(name)
      }
      return written
    },
    loadState: async () => structuredClone(state),
    saveState: async (next) => void (state = structuredClone(next)),
  }
  const vault = await openVault(code)
  return {
    data,
    comeBack: () => void (state = comeBack(state!, data)),
    during: (work: () => void) => void (meanwhile = work),
    receive: () => sync({ vault, records, send: (r) => server.send(r), now: () => ++clock, receiveOnly: true }),
    sync: () => sync({ vault, records, send: (r) => server.send(r), now: () => ++clock }),
  }
}
async function two(page?: number) {
  const server = fakeServer(page)
  const code = makeCode()
  return { server, a: await device(server, code), b: await device(server, code) }
}

describe('recovery code', () => {
  it('can be read back however it was typed', () => {
    const code = makeCode()
    expect(code).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{2}$/)
    expect(readCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).toBe(code)
    expect(readCode(code.replaceAll('0', 'o').replaceAll('1', 'l'))).toBe(code)
    expect(readCode(code.slice(1))).toBeUndefined()
    expect(readCode(`U${code.slice(1)}`)).toBeUndefined()
    expect(makeCode()).not.toBe(code)
  })
  it('opens only its own vault', async () => {
    const [mine, other] = [await openVault(makeCode()), await openVault(makeCode())]
    const check = await makeCheck(mine)
    expect([await opens(mine, check), await opens(other, check)]).toEqual([true, false])
  })
})

describe('locking', () => {
  it('hides everything, and notices data moved to another place', async () => {
    const vault = await openVault(makeCode())
    const id = await vault.id('songs/my-1')
    const locked = await vault.lock(id, song('Sparks é 🔥'))
    expect(id + locked + atob(locked.replace(/-/g, '+').replace(/_/g, '/'))).not.toMatch(/songs|my-1|Sparks|Mine/)
    expect(await vault.lock(id, song('Sparks é 🔥'))).not.toBe(locked)
    expect(await vault.unlock(id, locked)).toEqual(song('Sparks é 🔥'))
    await expect(vault.unlock(await vault.id('songs/my-2'), locked)).rejects.toThrow()
  })
})

describe('sync', () => {
  it('brings songs to a second device, and changes and deletions back', async () => {
    const { a, b } = await two()
    a.data['songs/1'] = song('one')
    a.data['songs/2'] = song('two')
    expect(await a.sync()).toBe(false)
    expect(await b.sync()).toBe(true)
    expect(b.data).toEqual(a.data)
    b.data['songs/1'] = song('one, fixed')
    delete b.data['songs/2']
    await b.sync()
    await a.sync()
    expect(a.data).toEqual({ 'songs/1': song('one, fixed') })
    expect(await a.sync()).toBe(false)
  })

  it('joins what both devices had before', async () => {
    const { a, b } = await two()
    a.data['songs/1'] = song('from a')
    a.data['settings/tempo:amazing-grace'] = 84
    b.data['songs/2'] = song('from b')
    b.data['settings/tempo:amazing-grace'] = 60
    await a.sync()
    a.data['settings/tempo:amazing-grace'] = 86
    await a.sync()
    await b.sync()
    await a.sync()
    expect(a.data).toEqual(b.data)
    // What the account held stays, and nothing is lost.
    expect(Object.keys(a.data)).toHaveLength(3)
    expect(a.data['settings/tempo:amazing-grace']).toBe(86)
  })

  it('keeps the later of two changes made offline', async () => {
    const { a, b } = await two()
    a.data['songs/1'] = song('start')
    await a.sync()
    await b.sync()
    a.data['songs/1'] = song('earlier')
    b.data['songs/1'] = song('later')
    await a.sync()
    await b.sync()
    await a.sync()
    expect([a.data['songs/1'], b.data['songs/1']]).toEqual([song('later'), song('later')])
  })

  it('never writes over a change made while it was busy', async () => {
    const { a, b } = await two()
    a.data['songs/1'] = song('start')
    await a.sync()
    await b.sync()
    a.data['songs/1'] = song('from a')
    await a.sync()
    b.during(() => (b.data['songs/1'] = song('typed just now')))
    await b.sync()
    await a.sync()
    expect([a.data['songs/1'], b.data['songs/1']]).toEqual([song('typed just now'), song('typed just now')])
  })

  it('keeps edits made while signed out, and brings back what was deleted then', async () => {
    const { a, b } = await two()
    a.data['songs/1'] = song('one')
    a.data['songs/2'] = song('two')
    await a.sync()
    await b.sync()
    b.data['songs/1'] = song('edited while signed out')
    delete b.data['songs/2']
    b.comeBack()
    await b.sync()
    await a.sync()
    expect(a.data).toEqual({ 'songs/1': song('edited while signed out'), 'songs/2': song('two') })
    expect(b.data).toEqual(a.data)
  })

  it('without premium, still gets songs and keeps its own changes for later', async () => {
    const { a, b } = await two()
    a.data['songs/1'] = song('one')
    await a.sync()
    b.data['songs/2'] = song('waits here')
    expect(await b.receive()).toBe(true)
    expect(Object.keys(b.data)).toHaveLength(2)
    await a.sync()
    expect(Object.keys(a.data)).toEqual(['songs/1'])
    await b.sync()
    await a.sync()
    expect(a.data).toEqual(b.data)
  })

  it('carries on after a failure', async () => {
    const { server, a, b } = await two()
    a.data['songs/1'] = song('one')
    server.down = true
    await expect(a.sync()).rejects.toThrow('offline')
    server.down = false
    await a.sync()
    await b.sync()
    expect(b.data).toEqual(a.data)
  })

  it('handles many songs, a page at a time', async () => {
    const { a, b } = await two(7)
    for (let i = 0; i < 130; i++) a.data[`songs/${i}`] = song(`number ${i}`)
    await a.sync()
    await b.sync()
    expect(b.data).toEqual(a.data)
  })

  it('leaves the server with nothing to read', async () => {
    const { server, a } = await two()
    a.data['songs/1'] = song('Sparks are climbing')
    await a.sync()
    expect(JSON.stringify([...server.items.values()])).not.toMatch(/songs|Sparks|Mine/)
  })

  it('skips what it cannot open', async () => {
    const { server, a, b } = await two()
    a.data['songs/1'] = song('one')
    await a.sync()
    server.items.set('odd', { id: 'odd', rev: 2, data: 'AAAA' })
    await b.sync()
    expect(b.data).toEqual(a.data)
  })
})
