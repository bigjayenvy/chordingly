import { AxeBuilder } from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { googleSignsIn, idToken } from './google'
import { expect, test } from './test'

const button = (name: string) => ({ name, exact: true })

for (const [name, heading] of [['about', 'About Chordingly'], ['faq', 'Questions and answers'], ['artists', 'Let your fans play your songs']] as const) {
  test(`${name} can be read without the app`, async ({ browser }) => {
    const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
    await page.goto(`/${name}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await page.context().close()
  })
  test(`${name} has no known accessibility problems`, async ({ page }) => {
    await page.goto(`/${name}`)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => v.id)).toEqual([])
    // Every picture is there.
    expect(await page.locator('img').evaluateAll((all) => all.filter((img) => !(img as HTMLImageElement).naturalWidth).length)).toBe(0)
    if (name === 'artists') return
    await page.getByRole('link', { name: 'Open Chordingly' }).click()
    await expect(page.getByRole('searchbox')).toBeVisible()
  })
}

test('an artist goes from the page to a published song without losing the way', async ({ page, context }) => {
  await googleSignsIn(context, randomUUID())
  await page.goto('/')
  await page.getByRole('link', button('For artists')).click()
  await page.getByRole('link', button('Publish your first 10 songs free')).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign up')
  await page.getByRole('button', button('Continue with Google')).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Publish your first song')
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await page.getByRole('link', button('Add a song')).click()
  await page.locator('textarea').fill('{title: Paper Boats}\n{composer: Sam Rivera}\n{tempo: 100}\n[G]Lanterns on the [D]water')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await page.getByRole('button', button(name)).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paper Boats')
  // Someone who left here finds the song waiting.
  await page.goto('/#/my-artist-page')
  await page.getByRole('link', { name: /^Paper Boats/ }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', button('Send for approval')).click()
  await page.getByRole('link', button('Your artist page')).click()
  await expect(page.getByLabel('Artist or band')).toBeVisible()
})

test('Home leads to both, also once the app is kept on the device', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r))
  })
  await expect(page.getByText('Chordingly by Big Cave Studios')).toBeVisible()
  await page.getByRole('link', button('Questions')).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Questions and answers')
  // An installed app has no Back of its own, so the page brings one.
  await page.getByRole('link', button('‹ Back')).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.getByRole('link', button('Questions')).click()
  await page.getByRole('navigation', { name: 'Back to the app' }).getByRole('link', { name: 'Home' }).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.getByRole('link', button('About')).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('About Chordingly')
})

test('a song has an address that says what it is, and links go on without loading', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => ((window as { here?: boolean }).here = true))
  await page.getByRole('searchbox').fill('bahay')
  await page.getByRole('link', { name: /^Bahay Kubo/ }).click()
  await expect(page).toHaveURL(/\/song\/chords-lyrics-bahay-kubo-by-traditional-philippines-pub$/)
  await expect(page).toHaveTitle('Bahay Kubo chords and lyrics by Traditional, Philippines | Chordingly')
  // The whole song to read, half of it at first.
  const words = page.getByRole('region', { name: 'Chords and lyrics' })
  await expect(words).toContainText('kahit munti')
  const shows = () => words.locator('.drawer').evaluate((el) => el.clientHeight / el.scrollHeight)
  await expect.poll(shows).toBeCloseTo(0.5, 1)
  await words.getByRole('button', { name: 'Show all' }).click()
  await expect.poll(shows).toBe(1)
  await words.getByRole('button', { name: 'Show less' }).click()
  await expect.poll(shows).toBeCloseTo(0.5, 1)
  await expect(words.getByRole('heading', { name: 'Chords and lyrics' })).toBeInViewport()
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.getByRole('button', button('Play Now')).click()
  await expect(page.locator('.player')).toBeVisible()
  await page.goBack()
  await page.getByRole('button', button('Back')).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  expect(await page.evaluate(() => (window as { here?: boolean }).here)).toBe(true)
  // Opened straight, and from an older link.
  await page.goto('/song/chords-lyrics-bahay-kubo-by-traditional-philippines-pub')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bahay Kubo')
  await page.goto('/#/song/amazing-grace')
  await expect(page).toHaveURL(/\/song\/chords-lyrics-amazing-grace-by-[\w-]+-pub$/)
})

test('two of my songs with one name have addresses of their own, and stay off search engines', async ({ page }) => {
  const add = async () => {
    await page.goto('/#/add')
    await page.locator('textarea').fill('{title: Ewan}\n{artist: Us}\n{tempo: 100}\n[G]Sparks are [D]climbing')
    for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await page.getByRole('button', button(name)).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ewan')
    return new URL(page.url()).pathname
  }
  const first = await add()
  expect(first).toMatch(/^\/song\/chords-lyrics-ewan-(by-us-)?per$/)
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex')
  await expect(page).toHaveTitle('Song ready - Chordingly')
  const second = await add()
  expect(second).toMatch(/^\/song\/chords-lyrics-ewan-(by-us-)?\d{17}-per$/)
  for (const one of [first, second]) {
    await page.goto(one)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ewan')
    expect(new URL(page.url()).pathname).toBe(one)
  }
})

test('search engines get the same questions that people read', async () => {
  const html = readFileSync('faq.html', 'utf8')
  const plain = (text: string) => text.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')
  const shown = [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>\s*<p>(.*?)<\/p>/g)].map(([, q, a]) => [plain(q!), plain(a!)])
  const { mainEntity } = JSON.parse(/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]!) as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] }
  expect(mainEntity.map((one) => [one.name, one.acceptedAnswer.text])).toEqual(shown)
  expect(shown.length).toBeGreaterThan(10)
})

test('the pick shows while the app loads, and then goes', async ({ page }) => {
  let go = () => {}
  const held = new Promise<void>((resolve) => (go = resolve))
  await page.route(/assets\/.*\.js$/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.getByRole('status', { name: 'Chordingly is loading' })).toBeVisible()
  go()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.locator('.splash')).toHaveCount(0)
})

test('a section can be played before the song is saved, and its bars changed', async ({ page }) => {
  await page.goto('/#/add')
  await page.locator('textarea').fill('[Verse]\n[G]Lanterns on the [D]water\n[Em]Drifting [C]slow\n[Chorus]\n[C]Shine on')
  await page.getByRole('button', button('Next')).click()
  await page.getByRole('button', button('Preview Chorus')).click()
  const preview = page.getByRole('dialog')
  await expect(preview).toContainText('Shine on')
  await expect(preview).not.toContainText('Lanterns')
  await preview.getByRole('button', button('One bar more')).click()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  // Also on a phone held sideways, where there is little room.
  await page.setViewportSize({ width: 740, height: 340 })
  await preview.getByRole('button', button('Close')).click()
  await expect(preview).toHaveCount(0)
  // The rest of the song is as it was.
  await expect(page.locator('.line-bars')).toHaveText(['4 bars', '4 bars', '5 bars'])
})

test('new people are counted once, and nobody is named', async ({ request }) => {
  const person = randomUUID()
  const enter = () => request.post('http://localhost:8787/account/sign-in', { headers: { Origin: 'http://localhost:4173' }, data: { idToken: idToken(person, 'n'), nonce: 'n' } })
  expect((await enter()).ok()).toBe(true)
  await expect
    .poll(async () => (await (await request.get('http://localhost:8790/test/mail?to=admin@bigcavestudios.com&has=Google')).json()).text ?? '')
    .toMatch(/^New accounts since the last summary: \d+\n\n[\w: \n]+$/)
})
