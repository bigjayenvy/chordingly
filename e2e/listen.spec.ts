import { mkdirSync, writeFileSync } from 'node:fs'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from './test'

// The browser hears a recording in place of a microphone: a quiet room, eight
// seconds of strums, then the quiet room again.
const RECORDING = 'test-results/strums.wav'
const RATE = 16_000

function record() {
  const seconds = 40
  const samples = new Int16Array(RATE * seconds)
  let seed = 7
  for (let i = 0; i < samples.length; i++) {
    const time = i / RATE
    seed = (seed * 16807) % 2147483647
    let sound = (seed / 2147483647 - 0.5) * 0.004
    if (time > 3.2 && time < 11) {
      const since = time % 0.5
      for (const pitch of [196, 247, 294, 392]) sound += 0.08 * Math.exp(-since * 3) * Math.sin(2 * Math.PI * pitch * time)
    }
    samples[i] = Math.round(sound * 32767)
  }
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + samples.byteLength, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(RATE, 24)
  head.writeUInt32LE(RATE * 2, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(samples.byteLength, 40)
  mkdirSync('test-results', { recursive: true })
  writeFileSync(RECORDING, Buffer.concat([head, Buffer.from(samples.buffer)]))
}
record()

test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${process.cwd()}/${RECORDING}`],
  },
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const player = (page: Page) => page.locator('.player')
const listenRow = (page: Page) => page.getByRole('combobox', { name: 'Pause when I stop' })
/** How many microphone tracks the page has open right now. */
const watchMicrophone = (page: Page) =>
  page.addInitScript(() => {
    const open = new Set<MediaStreamTrack>()
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (how) => {
      const stream = await ask(how)
      for (const track of stream.getTracks()) open.add(track)
      return stream
    }
    Object.assign(window, { openTracks: () => [...open].filter((t) => t.readyState === 'live').length })
  })
const openTracks = (page: Page) => page.evaluate(() => (window as unknown as { openTracks: () => number }).openTracks())

test('pauses by itself when the player stops, and lets go of the microphone', async ({ page, context }) => {
  test.setTimeout(45_000)
  await context.grantPermissions(['microphone'])
  await watchMicrophone(page)
  const sent: string[] = []
  page.on('request', (r) => r.method() !== 'GET' && sent.push(r.url()))
  await page.goto('/#/song/amazing-grace')
  await listenRow(page).selectOption('on')
  await expect(page.getByText('The microphone is on only while a song plays.')).toBeVisible()
  await expect.poll(() => openTracks(page)).toBe(0)
  await button(page, 'Play').click()
  await expect(page.locator('.player-details')).toContainText('Listening')
  await expect.poll(() => openTracks(page)).toBe(1)
  // Still going while the strums last.
  await page.waitForTimeout(10_000)
  await expect(player(page)).toHaveAttribute('data-status', 'playing')
  await expect(player(page)).toHaveAttribute('data-status', 'paused', { timeout: 12_000 })
  await expect(page.getByText('We heard you stop. Ready when you are.')).toBeVisible()
  await expect.poll(() => openTracks(page)).toBe(0)
  await expect(page.locator('.player-details')).not.toContainText('Listening')
  expect(sent).toEqual([])

  // It can be turned off right there.
  await button(page, 'Stop listening').click()
  await button(page, 'Resume').click()
  await expect(player(page)).toHaveAttribute('data-status', 'count-in')
  expect(await openTracks(page)).toBe(0)
})

test('is off until asked for, and explains a refusal', async ({ page }) => {
  await page.goto('/#/song/amazing-grace')
  await expect(listenRow(page)).toHaveValue('off')
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'))
  })
  await listenRow(page).selectOption('on')
  await expect(page.getByText("We can't use the microphone.")).toBeVisible()
  await expect(listenRow(page)).toHaveValue('off')
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await button(page, 'Play').click()
  await expect(player(page)).toHaveAttribute('data-status', 'count-in')
  await expect(page.locator('.player-details')).not.toContainText('Listening')
})
