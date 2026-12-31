import { expect, it } from 'vitest'
import { unwrapCode, wrapCode } from '../src/account/wrap'

it('opens only with the same password, and never looks the same twice', async () => {
  const code = 'K7QM-2XVA-0000-1111-2222-3333-44'
  const wrap = await wrapCode('three warm coals', code)
  expect(JSON.stringify(wrap)).not.toContain('K7QM')
  expect(await unwrapCode('three warm coals', wrap)).toBe(code)
  expect(await unwrapCode('three warm coal', wrap)).toBeUndefined()
  expect(await unwrapCode('three warm coals', { ...wrap, data: wrap.data.slice(0, -4) + 'AAAA' })).toBeUndefined()
  expect((await wrapCode('three warm coals', code)).data).not.toBe(wrap.data)
})
