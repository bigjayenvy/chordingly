import { AxeBuilder } from '@axe-core/playwright'
import { saved } from './saved'
import { expect, found, openIncluded, recentSongs, test, type Page } from './test'

// Other tests publish songs at the same time, which would show up here.
test.beforeEach(({ page }) =>
  page.route('http://localhost:8787/songs', (route) =>
    route.fulfill({ json: { songs: [] }, headers: { 'access-control-allow-origin': '*' } }),
  ),
)

test('a first visit is short, and Amazing Grace starts from the search box', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Play chords accordingly')).toBeVisible()
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
  // Everything fits without scrolling.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
  await page.getByRole('searchbox').click()
  const list = page.getByRole('region', { name: 'Songs to choose from' })
  await expect(list.getByRole('link')).toHaveText([
    /^Amazing Grace/, /^Bahay Kubo/, /^Leron, Leron Sinta/, /^Oh! Susanna/, /^Red River Valley/, 'See all songs for everyone',
  ])
  await list.getByRole('link', { name: 'Amazing Grace' }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
})

test('songs played last come first in the search list, newest at the top', async ({ page }) => {
  await page.goto('/')
  // Only looking at a song does not make it recent.
  await openIncluded(page, 'Auld Lang Syne')
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('searchbox').fill('')
  await expect(page.getByRole('list', { name: 'Songs to start with' })).toBeVisible()
  await expect(page.getByText('Recently played')).toHaveCount(0)

  for (const name of ['Red River Valley', 'Amazing Grace']) {
    await openIncluded(page, name)
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
    await page.goBack()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.locator('.song-card')).toHaveCount(0)
  }
  await page.reload()
  await expect((await recentSongs(page)).locator('.label')).toHaveText(['Amazing Grace', 'Red River Valley'])
  // Each song is listed once.
  await expect(page.getByRole('list', { name: 'Songs to start with' }).locator('.label')).toHaveText(['Bahay Kubo', 'Leron, Leron Sinta', 'Oh! Susanna'])
  await page.getByRole('link', { name: 'View all recently played' }).click()
  await expect(page.locator('.song-card .label')).toHaveText(['Amazing Grace', 'Red River Valley'])
})

test('the demo starts Tiny Sun in one tap, and Stop returns Home', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Try the demo' }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('line-now')).toContainText('climbing')
  await page.keyboard.press('PageDown')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('link', { name: 'Add a Song' })).toBeVisible()
})

test('search finds songs as you type and keeps the search when you come back', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: 'Search a song, artist or chords' })
  await search.pressSequentially('burn')
  await expect(search).toBeFocused()
  await expect(found(page)).toHaveText([/^Auld Lang Syne/])
  await page.getByRole('link', { name: 'Auld Lang Syne' }).click()
  await page.goBack()
  await expect(search).toHaveValue('burn')
  // The list follows what is typed, and the keyboard walks through it.
  await search.fill('oh')
  // Titles come before names, such as John Newton.
  await expect(found(page)).toHaveText([/^Oh My Darling/, /^Oh! Susanna/, /^Amazing Grace/])
  await search.press('ArrowDown')
  await expect(found(page).first()).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(search).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(found(page)).toHaveCount(0)
  await search.fill('red river')
  await search.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Red River Valley')
})

test('a song we do not have offers to add it or search the web', async ({ page, context }) => {
  // Never call the real search engine from a test.
  await context.route('https://www.google.com/**', (route) => route.fulfill({ body: 'results' }))
  const outside: string[] = []
  context.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) outside.push(r.url())
  })
  await page.goto('/')
  await page.getByRole('searchbox').fill('Goat on the Ferry')
  await expect(page.getByText('Not in your songs yet')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Songs found' }).getByRole('link', { name: 'Add a Song' })).toBeVisible()
  // Typing alone sends nothing anywhere.
  expect(outside).toEqual([])

  const opened = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Search the web' }).click()
  const web = await opened
  await web.waitForURL('https://www.google.com/search?q=Goat+on+the+Ferry+chords')
  await expect(page.getByRole('searchbox')).toHaveValue('Goat on the Ferry')
})

test('a recent song can be played or starred at once, and found by its chords', async ({ page }) => {
  await page.goto('/')
  await openIncluded(page, 'Amazing Grace')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect.poll(() => saved(page, 'recent')).toMatchObject([{ id: 'amazing-grace' }])
  await page.goto('/#/songs/recent')
  const card = page.locator('.song-card')
  await expect(card).toContainText('3 chords')
  await expect(card).toContainText('Key of G • just now')

  const star = page.getByRole('button', { name: 'Star Amazing Grace' })
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Starred' }).click()
  await expect(card).toHaveCount(1)
  await expect.poll(() => saved(page, 'star:amazing-grace')).toBe(true)
  await page.reload()
  await expect(card).toHaveCount(1)
  await page.getByRole('link', { name: 'Play Amazing Grace now' }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')

  await page.goto('/#/')
  await page.getByRole('searchbox').fill('g c d')
  await expect(found(page).first()).toBeVisible()
  await expect(found(page).filter({ hasText: 'Amazing Grace' })).toHaveCount(1)
})

test('a card shows who played it first and how often you played it', async ({ page }) => {
  await page.clock.install()
  await page.goto('/#/play/amazing-grace')
  const player = page.locator('.player')
  const card = page.locator('.song-card')
  const start = async () => {
    await page.getByRole('button', { name: /^(Play|Resume|Play again)$/ }).click()
    await page.clock.runFor(4_200)
    await expect(player).toHaveAttribute('data-status', 'playing')
  }
  await start()
  // Going on after a pause is still the same time.
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await start()
  await expect.poll(() => saved(page, 'plays:amazing-grace')).toBe(1)
  await page.goto('/#/songs/recent')
  await expect(card).toContainText('Traditional')
  await expect(card).toContainText('Key of G • just now • 1 play')
  await page.goto('/#/play/amazing-grace')
  await start()
  await expect.poll(() => saved(page, 'plays:amazing-grace')).toBe(2)
  // To the end, and again.
  await page.clock.fastForward(400_000)
  await page.clock.runFor(50)
  await expect(player).toHaveAttribute('data-status', 'ended')
  await start()
  await expect.poll(() => saved(page, 'plays:amazing-grace')).toBe(3)
  await page.goto('/#/songs/recent')
  await expect(card).toContainText('3 plays')
})

test('songs for everyone can be listed, found by where they are from, and played', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').click()
  await page.getByRole('link', { name: 'See all songs for everyone' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('For everyone')
  await expect(page.locator('.song-card')).toHaveCount(15)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await page.goto('/')
  await page.getByRole('searchbox').fill('philippines')
  await expect(found(page)).toHaveText([/^Atin Cu Pung Singsing/, /^Bahay Kubo/, /^Leron, Leron Sinta/, /^Sitsiritsit/])
  await found(page).nth(1).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
})

// Safari, and every browser on an iPhone, never gives the focus to a link that
// is tapped. The search box just loses it, before the tap counts.
async function tapLikeAnIPhone(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener(
      'mousedown',
      (event) => {
        if (!(event.target as Element).closest('a, button')) return
        event.preventDefault()
        ;(document.activeElement as HTMLElement | null)?.blur()
      },
      true,
    )
  })
}

test('what is in the list below the search can be tapped on an iPhone', async ({ page, context }) => {
  await context.route('https://www.google.com/**', (route) => route.fulfill({ body: 'results' }))
  await tapLikeAnIPhone(page)
  await page.goto('/')
  const search = page.getByRole('searchbox')
  await search.fill('Goat on the Ferry')
  const opened = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Search the web' }).click()
  await opened
  await search.fill('Goat on the Ferry')
  await page.getByRole('region', { name: 'Songs found' }).getByRole('link', { name: 'Add a Song' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a song')
  await page.goto('/')
  await search.fill('grace')
  await found(page).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Amazing Grace')
})

test('above a phone keyboard there is room for the search and its buttons', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('searchbox').tap()
  await page.getByRole('searchbox').fill('Goat on the Ferry')
  // An iPhone's keyboard leaves about this much.
  for (const name of ['Add a Song', 'Search the web']) {
    const box = (await page.getByRole('region', { name: 'Songs found' }).getByRole('link', { name }).boundingBox())!
    expect(box.y + box.height).toBeLessThan(380)
  }
  // Before typing, the list is long. It scrolls by itself, and the box stays.
  await page.getByRole('searchbox').fill('')
  await page.setViewportSize({ width: 390, height: 400 })
  const list = page.getByRole('region', { name: 'Songs to choose from' })
  await expect.poll(async () => (await list.boundingBox())!.y + (await list.boundingBox())!.height).toBeLessThanOrEqual(400)
  // All of the room is used.
  expect((await list.boundingBox())!.y + (await list.boundingBox())!.height).toBeGreaterThan(360)
  await list.getByRole('link', { name: 'See all songs for everyone' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('searchbox')).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Close' }).tap()
  await expect(list).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Add a Song' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('searchbox').tap()
  await page.getByRole('searchbox').fill('Goat on the Ferry')
  await expect(page.getByRole('searchbox')).toHaveValue('Goat on the Ferry')
  // Anywhere else closes it, and the page is as it was.
  await page.mouse.click(200, 800)
  await expect(page.getByRole('region', { name: 'Songs found' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Set-lists' })).toBeVisible()
})

test('the search box follows when a phone moves the page up for its keyboard', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/')
  // What an iPhone reports: less room, and the page moved up without a word.
  await page.evaluate(() => {
    const seen = { height: 700, offsetTop: 0, pageTop: 0, addEventListener() {}, removeEventListener() {} }
    Object.defineProperty(window, 'visualViewport', { value: seen })
    ;(window as unknown as { seen: typeof seen }).seen = seen
  })
  await page.getByRole('searchbox').tap()
  const list = page.getByRole('region', { name: 'Songs to choose from' })
  const inSight = async (top: number, height: number) => {
    await page.evaluate((now) => Object.assign((window as unknown as { seen: object }).seen, now), { height, offsetTop: top, pageTop: top })
    await expect.poll(async () => Math.round((await page.getByRole('searchbox').boundingBox())!.y - top)).toBe(32)
    const below = async () => {
      const box = (await list.boundingBox())!
      return top + height - box.y - box.height
    }
    await expect.poll(below).toBeLessThan(30)
    expect(await below()).toBeGreaterThanOrEqual(0)
  }
  await inSight(0, 388)
  await inSight(114, 388)
  await inSight(0, 300)
})
