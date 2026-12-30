import { AxeBuilder } from '@axe-core/playwright'
import { chooseTheme, expect, test, type Page } from './test'
import { savedSet } from './saved'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const titles = (page: Page) => page.locator('.set-songs a .label')
const SONGS = ['Amazing Grace', 'Auld Lang Syne', 'Red River Valley']

/** A set of the three included songs, on its own page. */
async function makeSet(page: Page) {
  await page.goto('/')
  await link(page, 'Set-lists').click()
  await link(page, 'Make a set-list').click()
  await page.getByLabel('Name of the set').fill('Friday at the beach')
  await button(page, 'Make the set').click()
  await expect(page.getByText('No songs yet. Add the first one.')).toBeVisible()
  await link(page, 'Add songs').click()
  for (const name of SONGS) await page.getByRole('button', { name }).click()
  await expect(page.getByText('Added', { exact: true })).toHaveCount(3)
  await button(page, 'Done').click()
  await expect(titles(page)).toHaveText(SONGS)
}

async function startSet(page: Page) {
  await page.clock.install({ time: 0 })
  await makeSet(page)
  await page.clock.pauseAt(60_000)
  await button(page, 'Start set').click()
  await expect(page.locator('.player')).toBeVisible()
  await page.clock.runFor(50)
}
async function pass(page: Page, ms: number) {
  await page.clock.fastForward(ms)
  await page.clock.runFor(50)
}

test('makes a set, and it is still there next time', async ({ page }) => {
  await makeSet(page)
  await expect(page.getByText(/^3 songs, \d+ minutes$/)).toBeVisible()
  await expect.poll(() => savedSet(page)).toHaveLength(3)
  await page.goto('/#/sets')
  await page.getByRole('link', { name: 'Friday at the beach' }).click()
  await expect(titles(page)).toHaveText(SONGS)
  await button(page, 'Rename').click()
  await page.getByLabel('Name of the set').fill('Saturday')
  await button(page, 'Save name').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Saturday')
  await button(page, 'Delete set').click()
  await button(page, 'Delete').click()
  await expect(link(page, 'Make a set-list')).toBeVisible()
  await expect(page.getByText('Saturday')).toHaveCount(0)
})

test('songs can be dragged, or moved with the keyboard', async ({ page }) => {
  await makeSet(page)
  const handle = page.getByRole('button', { name: /^Move Amazing Grace/ })
  const from = (await handle.boundingBox())!
  const to = (await page.locator('.set-songs li').last().boundingBox())!
  await page.mouse.move(from.x + 20, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(from.x + 20, to.y + to.height - 5, { steps: 5 })
  await page.mouse.up()
  await expect(titles(page)).toHaveText(['Auld Lang Syne', 'Red River Valley', 'Amazing Grace'])

  await handle.focus()
  await page.keyboard.press('ArrowUp')
  await expect(titles(page)).toHaveText(['Auld Lang Syne', 'Amazing Grace', 'Red River Valley'])
  await expect(handle).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: 'Amazing Grace is now number 2.' })).toHaveCount(1)
})

test('key, capo, tempo and note belong to the set, not the song', async ({ page }) => {
  await makeSet(page)
  await page.getByRole('link', { name: /Amazing Grace/ }).click()
  await page.getByRole('combobox', { name: 'Key', exact: true }).selectOption('D')
  await page.getByLabel('Capo').selectOption('2')
  await button(page, 'Faster').click()
  await page.getByLabel('Your note').fill('Mia starts alone.')
  await button(page, 'Later').click()
  await expect(page.getByText('Number 2 of 3')).toBeVisible()
  await button(page, 'Back').click()
  await expect(page.getByText('Key of D, capo 2, 82 BPM')).toBeVisible()
  await expect.poll(() => savedSet(page)).toEqual(['auld-lang-syne', 'amazing-grace', 'red-river-valley'])
  await expect(titles(page).nth(1)).toHaveText('Amazing Grace')

  await page.goto('/#/song/amazing-grace')
  await expect(page.getByText('80 BPM')).toBeVisible()
  await expect(page.locator('.rows dd').first()).toHaveText('G')
})

test('plays the whole set without a touch between a song and the next screen', async ({ page }) => {
  await startSet(page)
  const heading = page.getByRole('heading', { level: 1 })
  const player = page.locator('.player')
  await expect(player).toHaveAttribute('data-status', 'count-in')
  for (const [i, name] of SONGS.entries()) {
    await expect(heading).toHaveText(name)
    // Longer than any of them.
    await pass(page, 400_000)
    await expect(player).toHaveAttribute('data-status', 'ended')
    await pass(page, 2_000)
    await expect(page.getByText(`Friday at the beach, ${i + 1} of 3 done`)).toBeVisible()
    if (i === 2) break
    await expect(heading).toHaveText(SONGS[i + 1]!)
    // A page-turn pedal starts the next one.
    await page.keyboard.press('PageDown')
    await expect(player).toBeVisible()
    await page.clock.runFor(100)
    await expect(player).toHaveAttribute('data-status', 'count-in')
  }
  await expect(heading).toHaveText("That's the set. Nice one.")
  await button(page, 'See the whole set').click()
  await expect(button(page, 'Start set')).toBeVisible()
  // One step back leaves the set, not the last song.
  await button(page, 'Back').click()
  await expect(link(page, 'Make a set-list')).toBeVisible()
})

test('a song can be skipped, and a new speed stays with the set', async ({ page }) => {
  await startSet(page)
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await button(page, 'Slower').click()
  await page.clock.runFor(50)
  await expect(page.locator('.bpm input')).toHaveValue('78')
  await button(page, 'Next song').click()
  await expect(page.getByText('Friday at the beach, 1 of 3 done')).toBeVisible()
  await button(page, 'See the whole set').click()
  await expect(page.getByText('Key of G, 78 BPM')).toBeVisible()
})

test('a song can go into a set from its own page, and leaves with the song', async ({ page }) => {
  await page.goto('/#/add')
  await page.getByRole('textbox').fill('{title: Mine}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await link(page, 'Add to set').click()
  await page.getByLabel('Name of the set').fill('Duo night')
  await button(page, 'Make a new set').click()
  await expect(titles(page)).toHaveText(['Mine'])
  // A set never holds a song twice.
  await page.goto('/#/add-to-set/amazing-grace')
  await page.getByRole('button', { name: 'Duo night' }).click()
  await expect(titles(page)).toHaveText(['Mine', 'Amazing Grace'])
  await page.goto('/#/add-to-set/amazing-grace')
  await expect(page.getByText('Already in this set')).toBeVisible()
  await page.getByRole('button', { name: 'Duo night' }).click()
  await expect(titles(page)).toHaveCount(2)

  await page.getByRole('link', { name: /Amazing Grace/ }).click()
  await button(page, 'Take out of this set').click()
  await expect(titles(page)).toHaveText(['Mine'])
  await expect.poll(() => savedSet(page)).toHaveLength(1)
  await page.goto('/#/songs/own')
  await page.getByRole('link', { name: /^Mine/ }).click()
  await button(page, 'Delete song').click()
  await button(page, 'Delete').click()
  await link(page, 'Set-lists').click()
  await page.getByRole('link', { name: 'Duo night' }).click()
  await expect(page.getByText('No songs yet. Add the first one.')).toBeVisible()
})

test('a note fits on a small phone, and shows as plain text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await makeSet(page)
  await page.getByRole('link', { name: /Auld Lang Syne/ }).click()
  await page.getByLabel('Your note').fill('<b>Loud</b>\nThen quiet')
  await button(page, 'Back').click()
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(await wide()).toBeLessThanOrEqual(0)
  await page.evaluate(() => (location.hash = location.hash + '/next/auld-lang-syne'))
  await expect(page.getByText('<b>Loud</b>')).toBeVisible()
  expect(await wide()).toBeLessThanOrEqual(0)
})

for (const theme of ['Campfire', 'Daylight']) {
  test(`set screens have no known accessibility problems in ${theme}`, async ({ page }) => {
    const check = async (screen: string) => {
      const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
      const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
      expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`)), screen).toEqual([])
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await chooseTheme(page, theme)
    await makeSet(page)
    await check('set')
    const set = new URL(page.url()).hash
    await page.getByRole('link', { name: /Auld Lang Syne/ }).click()
    await page.getByLabel('Your note').fill('Slow start')
    await check('song in a set')
    for (const [step, text] of [['/next/auld-lang-syne', 'Next up'], ['/end', 'Nice one'], ['/songs', 'Tap the songs']] as const) {
      await page.goto(`/${set}${step}`)
      await expect(page.getByText(text)).toBeVisible()
      await check(step)
    }
    await page.goto('/#/add-to-set/amazing-grace')
    await expect(page.getByText('Already in this set')).toBeVisible()
    await check('add to set')
  })
}
