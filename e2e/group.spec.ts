import { AxeBuilder } from '@axe-core/playwright'
import type { Browser } from '@playwright/test'
import { expect, test, type Page } from './test'

// Two or more devices on the real group server. These run in real time.

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const player = (page: Page) => page.locator('.player')
const heading = (page: Page) => page.getByRole('heading', { level: 1 })

async function makeLink(page: Page, name = 'Sam') {
  await link(page, 'Play together').click()
  await page.getByLabel('Your name').fill(name)
  await button(page, 'Make a link').click()
  await expect(page.getByText('Nobody following yet')).toBeVisible()
  return `/#/join/${(await page.locator('.join-link').textContent())!.split('/').at(-1)}`
}
async function join(browser: Browser, address: string) {
  const page = await (await browser.newContext()).newPage()
  await page.goto(address)
  return page
}

test('a friend follows a song, a pause, a jump, a new speed and the other view', async ({ page, browser }) => {
  // Everything that leaves either device.
  const sent: string[] = []
  const listen = (p: Page) =>
    p.on('websocket', (ws) => {
      ws.on('framesent', (f) => sent.push(String(f.payload)))
      ws.on('framereceived', (f) => sent.push(String(f.payload)))
    })
  listen(page)
  await page.goto('/#/song/tiny-sun')
  const address = await makeLink(page)
  const friend = await (await browser.newContext()).newPage()
  listen(friend)
  await friend.goto(address)
  await expect(heading(friend)).toHaveText("You're in.")
  await expect(friend.getByText('Waiting for Sam to start Tiny Sun')).toBeVisible()
  await expect(friend.getByText('Composed by:')).toBeVisible()
  await expect(page.getByText('1 person following')).toBeVisible()

  await button(page, 'Start for everyone').click()
  await expect(player(friend)).toHaveAttribute('data-status', 'count-in')
  await expect(friend.getByTestId('first-line')).toContainText('climbing')
  await expect(player(friend)).toHaveAttribute('data-status', 'playing')
  await expect(friend.locator('.controls')).toHaveCount(0)
  // A tap can't stop anyone.
  await friend.locator('.stage').click({ position: { x: 5, y: 5 } })
  await friend.keyboard.press('Space')
  await expect(player(friend)).toHaveAttribute('data-status', 'playing')

  await page.keyboard.press('PageDown')
  await expect(friend.getByText('Sam paused the song.')).toBeVisible()
  await button(page, 'Chorus').click()
  await expect(friend.getByTestId('section')).toHaveText('Paused at Chorus')
  await button(page, 'Faster').click()
  await expect(friend.locator('.player-details')).toContainText('94 BPM')
  const other = (await button(page, 'Sheet View').isVisible()) ? 'Sheet View' : 'Campfire View'
  await button(page, other).click()
  await expect(friend.locator(other === 'Sheet View' ? '.sheet-view' : '.campfire')).toBeVisible()

  await button(page, 'Stop').click()
  await expect(heading(friend)).toHaveText("You're in.")
  await button(page, 'Stop sharing').click()
  await expect(heading(friend)).toHaveText("That's it for now.")

  expect(sent.length).toBeGreaterThan(10)
  expect(sent.join()).not.toMatch(/spark|climb|sing|coal|GM7|lyric|chord|Tiny Sun/i)
  await friend.context().close()
})

test('two screens change line within a tenth of a second, also for a late joiner', async ({ page, browser }) => {
  test.slow()
  await page.goto('/#/song/tiny-sun')
  const address = await makeLink(page)
  const early = await join(browser, address)
  await expect(heading(early)).toHaveText("You're in.")
  await button(page, 'Start for everyone').click()
  await expect(player(page)).toHaveAttribute('data-status', 'playing')
  const late = await join(browser, address)
  const pages = [page, early, late]
  for (const p of pages) await expect(player(p)).toHaveAttribute('data-status', 'playing')
  // One computer, so one clock. A line lasts 10 seconds.
  const changes = await Promise.all(
    pages.map((p) =>
      p.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const line = () => document.querySelector('[data-testid=line-now]')?.textContent
            const first = line()
            const look = () => (line() !== first ? resolve(Date.now()) : requestAnimationFrame(look))
            look()
          }),
      ),
    ),
  )
  expect(Math.max(...changes) - Math.min(...changes)).toBeLessThan(100)
  await early.context().close()
  await late.context().close()
})

test('a lost signal is explained, and the screen catches up', async ({ page, browser }) => {
  test.slow()
  await page.goto('/#/song/tiny-sun')
  const address = await makeLink(page)
  // Each connection can be cut from here.
  const friend = await (await browser.newContext()).newPage()
  let cut = () => {}
  let open = true
  await friend.routeWebSocket(/\/room\//, (ws) => {
    if (!open) return void ws.close()
    ws.connectToServer()
    cut = () => void ws.close()
  })
  await friend.goto(address)
  await button(page, 'Start for everyone').click()
  await expect(player(friend)).toHaveAttribute('data-status', 'playing')
  open = false
  cut()
  await expect(friend.getByText('Your signal dropped.')).toBeVisible()
  // The song goes on meanwhile, by the phone's own clock.
  await expect(player(friend)).toHaveAttribute('data-status', 'playing')
  await page.keyboard.press('PageDown')
  open = true
  await expect(friend.getByText('Sam paused the song.')).toBeVisible({ timeout: 10_000 })
  await friend.context().close()
})

test('the leader can reload and still lead', async ({ page, browser }) => {
  await page.goto('/#/song/tiny-sun')
  const friend = await join(browser, await makeLink(page))
  await expect(heading(friend)).toHaveText("You're in.")
  await page.reload()
  await expect(page.getByText('1 person following')).toBeVisible()
  await button(page, 'Start for everyone').click()
  await expect(player(friend)).toBeVisible()
  await friend.context().close()
})

test('a set moves everyone on together, and an added song stays private', async ({ page, browser }) => {
  await page.goto('/#/add')
  await page.getByRole('textbox').fill('{title: Secret Tune}\n{tempo: 100}\n[G]Whisper [D]quietly')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(link(page, 'Add to set')).toBeVisible()
  await expect(link(page, 'Play together')).toHaveCount(0)
  await page.goto('/#/new-set')
  await page.getByLabel('Name of the set').fill('Friday')
  await button(page, 'Make the set').click()
  await link(page, 'Add songs').click()
  for (const name of ['Amazing Grace', 'Secret Tune', 'Tiny Sun']) await page.getByRole('button', { name }).click()
  await button(page, 'Done').click()
  const address = await makeLink(page)
  await expect(page.getByText('One song in this set was added by you')).toBeVisible()
  const friend = await join(browser, address)
  await expect(friend.getByText('Waiting for Sam to start Amazing Grace')).toBeVisible()
  await button(page, 'Start for everyone').click()
  await expect(player(friend)).toBeVisible()
  const next = async () => {
    await expect(player(page)).toHaveAttribute('data-status', 'count-in')
    await page.keyboard.press('PageDown')
    await button(page, 'Next song').click()
  }
  await next()
  await expect(heading(friend)).toHaveText('Sam is playing a song of their own.')
  await button(page, 'Play').click()
  await expect(player(page)).toBeVisible()
  await expect(heading(friend)).toHaveText('Sam is playing a song of their own.')
  await expect(friend.getByText(/Secret|Whisper/)).toHaveCount(0)
  await next()
  await expect(friend.getByText('Next up')).toBeVisible()
  await expect(heading(friend)).toHaveText('Tiny Sun')
  await button(page, 'Play').click()
  await expect(player(friend)).toBeVisible()
  await next()
  await expect(heading(friend)).toHaveText("That's the set. Nice one.")
  await button(page, 'See the whole set').click()
  await expect(button(page, 'Start set')).toBeVisible()
  await friend.context().close()
})

test('only the leader is listened to', async ({ page, browser }) => {
  await page.goto('/#/song/tiny-sun')
  const address = await makeLink(page)
  const friend = await join(browser, address)
  await expect(heading(friend)).toHaveText("You're in.")
  const code = address.split('/').at(-1)!
  const answers = await friend.evaluate(async (code) => {
    const ask = (messages: unknown[]) =>
      new Promise<string[]>((resolve) => {
        const heard: string[] = []
        const ws = new WebSocket(`ws://localhost:8787/room/${code}`)
        ws.onopen = () => messages.forEach((m) => ws.send(JSON.stringify(m)))
        ws.onmessage = (e) => heard.push(JSON.parse(e.data).type)
        setTimeout(() => (ws.close(), resolve(heard)), 600)
      })
    const shared = { stage: 'end' }
    return [
      await ask([{ type: 'follow' }, { type: 'share', shared }, { type: 'end' }]),
      await ask([{ type: 'lead', secret: 'a wrong secret, long enough', name: 'Eve' }, { type: 'share', shared }, { type: 'end' }]),
    ]
  }, code)
  expect(answers).toEqual([['room'], ['taken']])
  await expect(heading(friend)).toHaveText("You're in.")
  await friend.context().close()
})

test('a link to no group says so', async ({ page }) => {
  await page.goto('/#/join/zzzzzz')
  await expect(heading(page)).toHaveText("That's it for now.")
  await link(page, 'Go to Chordingly').click()
  await expect(page.getByRole('searchbox')).toBeVisible()
})

for (const theme of ['Campfire', 'Daylight']) {
  test(`group screens have no known accessibility problems in ${theme}`, async ({ page, browser }) => {
    const check = async (p: Page, screen: string) => {
      const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
      const { violations } = await new AxeBuilder({ page: p }).withTags(tags).analyze()
      expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`)), screen).toEqual([])
    }
    await page.goto('/')
    await page.getByRole('radio', { name: theme }).check()
    await page.goto('/#/song/tiny-sun')
    const address = await makeLink(page)
    await check(page, 'together')
    const friend = await (await browser.newContext()).newPage()
    await friend.goto('/')
    await friend.getByRole('radio', { name: theme }).check()
    await friend.goto(address)
    await expect(heading(friend)).toHaveText("You're in.")
    await check(friend, 'waiting')
    await button(page, 'Start for everyone').click()
    await expect(player(friend)).toHaveAttribute('data-status', 'playing')
    await page.keyboard.press('PageDown')
    await expect(friend.getByText('Sam paused the song.')).toBeVisible()
    await check(friend, 'following')
    await friend.context().close()
  })
}
