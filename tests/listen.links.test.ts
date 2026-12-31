import { expect, it } from 'vitest'
import { cleanLink, cleanListen } from '../src/songs/listen'
import { counts } from '../src/published/protocol'

it('keeps the part that says which song it is, and drops what follows people', () => {
  expect(cleanLink('spotify', ' https://open.spotify.com/track/abc123?si=f00&utm_source=x ')).toBe('https://open.spotify.com/track/abc123')
  expect(cleanLink('apple', 'music.apple.com/ph/album/song/123?i=456&at=x')).toBe('https://music.apple.com/ph/album/song/123?i=456')
  expect(cleanLink('youtube', 'https://www.youtube.com/watch?v=abc&feature=share')).toBe('https://www.youtube.com/watch?v=abc')
  expect(cleanLink('youtube', 'https://youtu.be/abc?si=x')).toBe('https://youtu.be/abc')
})

it('takes no other address, however it is dressed up', () => {
  for (const bad of ['http://open.spotify.com/track/a', 'https://open.spotify.com.evil.example/track/a', 'https://evil.example/open.spotify.com', 'https://me@open.spotify.com/a', 'javascript:alert(1)', 'https://open.spotify.com/', 'https://youtu.be/abc', '', 5]) {
    expect(cleanLink('spotify', bad), String(bad)).toBeUndefined()
  }
  expect(cleanListen({ spotify: 'nonsense', youtube: 'https://youtu.be/abc', other: 'https://youtu.be/abc' })).toEqual({ youtube: 'https://youtu.be/abc' })
  expect(cleanListen({ spotify: '' })).toBeUndefined()
})

it('counts the songs that are up or waiting', () => {
  expect([{ id: 'a', waiting: false }, { waiting: true }, { id: 'a', waiting: true }, { waiting: false }].map(counts)).toEqual([true, true, true, false])
})
