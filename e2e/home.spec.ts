import { expect, openIncluded, test } from './test'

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
  const list = page.getByRole('region', { name: 'Songs to start with' })
  await expect(list.getByRole('link')).toHaveText([/^Amazing Grace/, /^Auld Lang Syne/, /^Red River Valley/])
  await list.getByRole('link', { name: 'Amazing Grace' }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
})

test('Recent comes first after playing, newest at the top', async ({ page }) => {
  await page.goto('/')
  // Only looking at a song does not make it recent.
  await openIncluded(page, 'Auld Lang Syne')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)

  for (const name of ['Red River Valley', 'Amazing Grace']) {
    await openIncluded(page, name)
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
    await page.goBack()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Recent'])
  }
  await page.reload()
  await expect(page.getByRole('region', { name: 'Recent' }).locator('.song .label')).toHaveText([
    'Amazing Grace',
    'Red River Valley',
  ])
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
  const search = page.getByRole('searchbox', { name: 'Search a song' })
  await search.pressSequentially('burn')
  await expect(search).toBeFocused()
  const found = page.getByRole('region', { name: 'Songs found' }).getByRole('link')
  await expect(found).toHaveText([/^Auld Lang Syne/])
  await page.getByRole('link', { name: 'Auld Lang Syne' }).click()
  await page.goBack()
  await expect(search).toHaveValue('burn')
  // The list follows what is typed, and the keyboard walks through it.
  await search.fill('a')
  await expect(found).toHaveCount(3)
  await search.press('ArrowDown')
  await expect(found.first()).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(search).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(found).toHaveCount(0)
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
