import { expect, it } from 'vitest'
import { describeDevice } from '../src/account/devices'
import { timeAgo } from '../src/ui/SongCards'

it.each([
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, 'iPhone', 'phone'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5, 'iPad', 'tablet'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0, 'Mac', 'laptop'],
  ['Mozilla/5.0 (Linux; Android 15; K) Chrome/140 Mobile Safari', 5, 'Android phone', 'phone'],
  ['Mozilla/5.0 (Linux; Android 15; K) Chrome/140 Safari', 5, 'Android tablet', 'tablet'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, 'Windows PC', 'laptop'],
])('knows what kind of device %s is', (agent, touches, name, kind) => {
  expect(describeDevice(agent, touches)).toEqual({ name, kind })
})

it('says how long ago in a few letters', () => {
  const ago = (minutes: number) => timeAgo(0, minutes * 60_000)
  expect([0, 5, 130, 1500, 4400, 20_000].map(ago)).toEqual(['just now', '5m ago', '2h ago', '1d ago', '3d ago', '1w ago'])
})
