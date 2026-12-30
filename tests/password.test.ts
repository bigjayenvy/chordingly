import { describe, expect, it } from 'vitest'
import { stretch, whyNot } from '../src/account/password'

describe('a password', () => {
  it('must be long enough and not the first thing anybody tries', () => {
    for (const bad of ['', 'short', 'password', 'Password1!', 'qwerty123', '11111111', '12345678', 'samrivera1']) {
      expect(whyNot(bad, 'samrivera@example.com'), bad).toBeTruthy()
    }
    for (const good of ['three warm coals', 'Tr0ub4dor&3', 'samrivera plays guitar', 'passwords are dull']) {
      expect(whyNot(good, 'samrivera@example.com'), good).toBeUndefined()
    }
  })
  it('gives the server the same for one person only, and never the password', async () => {
    const mine = await stretch('three warm coals', 'Sam@Example.com ')
    expect(mine).toMatch(/^[\w-]{43}$/)
    expect(await stretch('three warm coals', 'sam@example.com')).toBe(mine)
    expect(await stretch('three warm coals', 'kit@example.com')).not.toBe(mine)
    expect(await stretch('three warm coal', 'sam@example.com')).not.toBe(mine)
  })
})
