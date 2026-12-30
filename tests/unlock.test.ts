import { describe, expect, it } from 'vitest'
import { makeNonce, makePair, makePromise, share, shareWith } from '../src/account/unlock'

describe('unlocking a new device from another', () => {
  async function meet() {
    const [asker, helper, nonce] = [await makePair(), await makePair(), makeNonce()]
    const asked = { promise: await makePromise(asker.key, nonce), key: asker.key, nonce }
    return { asker, helper, nonce, asked }
  }

  it('shows the same number on both, and passes the code locked', async () => {
    const { asker, helper, nonce, asked } = await meet()
    const [there, here] = [await share(asker, asker.key, nonce, helper.key), (await shareWith(helper, asked))!]
    expect(there.number).toMatch(/^\d{4}$/)
    expect(here.number).toBe(there.number)
    const note = await here.seal('code', 'K7QM')
    expect(note).not.toContain('K7QM')
    expect(await there.open('code', note)).toBe('K7QM')
    // A note can't be passed off as another kind.
    await expect(there.open('about', note)).rejects.toThrow()
  })

  it('refuses a key that was not promised', async () => {
    const { helper, asked } = await meet()
    const stranger = await makePair()
    expect(await shareWith(helper, { ...asked, key: stranger.key })).toBeUndefined()
    expect(await shareWith(helper, { ...asked, nonce: makeNonce() })).toBeUndefined()
  })

  it('keeps someone in the middle from passing the code on', async () => {
    const { asker, helper, nonce } = await meet()
    const middle = await makePair()
    // The middle plays the helper to one, and the new device to the other.
    const there = await share(asker, asker.key, nonce, middle.key)
    const own = makeNonce()
    const here = (await shareWith(helper, { promise: await makePromise(middle.key, own), key: middle.key, nonce: own }))!
    await expect(there.open('code', await here.seal('code', 'K7QM'))).rejects.toThrow()
  })
})
