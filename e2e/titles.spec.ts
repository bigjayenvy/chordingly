import { randomUUID } from 'node:crypto'
import { googleSignsIn } from './google'
import { expect, test, type Page } from './test'

// On a phone every title and every hint in a field is one line.

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** What is wrong on this page: titles that wrap, are cut off or are tiny, and hints that don't fit. */
const wrong = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    const found: string[] = []
    for (const title of document.querySelectorAll<HTMLElement>('.title, .heading, h1, h2')) {
      const text = title.textContent!.trim()
      // Beside its picture, a song's title may take a few lines.
      if (!text || !title.clientWidth || title.closest('.visually-hidden, .song-head')) continue
      const style = getComputedStyle(title)
      const range = document.createRange()
      range.selectNodeContents(title)
      const lines = new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.bottom / parseFloat(style.fontSize))))
      if (lines.size > 1 && !title.querySelector('svg, button, img')) found.push(`wraps: ${text}`)
      if (title.scrollWidth > title.clientWidth + 1) found.push(`cut off: ${text}`)
      if (parseFloat(style.fontSize) < 15) found.push(`tiny: ${text}`)
    }
    const pen = document.createElement('canvas').getContext('2d')!
    for (const field of document.querySelectorAll<HTMLInputElement>('input[placeholder], textarea[placeholder]')) {
      if (!field.clientWidth) continue
      const style = getComputedStyle(field)
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      // Not clientWidth, which leaves the padding out for a search box.
      const room = field.offsetWidth - 2 - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      // The big box for a whole song has room for more than one line.
      if (!field.classList.contains('paste') && pen.measureText(field.placeholder).width > room) found.push(`hint: ${field.placeholder}`)
    }
    return found
  })

for (const width of [320, 375, 430]) {
  test(`titles and hints are one line on a phone ${width} wide`, async ({ page, context, isMobile }) => {
    test.skip(!isMobile)
    test.setTimeout(60_000)
    await page.setViewportSize({ width, height: 740 })
    const all: Record<string, string[]> = {}
    const look = async (name: string) => {
      const problems = await wrong(page)
      if (problems.length) all[name] = problems
    }
    await page.goto('/')
    await look('Home')
    await page.getByRole('searchbox').tap()
    await look('searching')
    for (const place of ['sets', 'new-set', 'terms', 'privacy', 'premium', 'account', 'song/when-the-saints-go-marching-in', 'song/shell-be-coming-round-the-mountain', 'play/oh-my-darling-clementine', 'together/amazing-grace', 'add-to-set/amazing-grace', 'join/abcdef']) {
      await page.goto(`/#/${place}`)
      await expect(page.locator('h1')).not.toHaveText('')
      await page.waitForTimeout(150)
      await look(place)
    }
    await page.goto('/#/account')
    await page.getByRole('radio', { name: 'Sign up' }).check()
    await look('sign up')
    await page.getByRole('radio', { name: 'Sign in' }).check()
    await button(page, 'Forgot password?').click()
    await look('forgot')

    await page.evaluate(() => localStorage.removeItem('chordingly-bars-guide'))
    await page.goto('/#/add')
    await expect(page.getByRole('dialog')).toBeVisible()
    await look('guide')
    await button(page, 'Got it').click()
    await button(page, 'Add from a link').click()
    await look('add')
    await page.locator('textarea.paste').fill('{title: Sparks}\n{tempo: 100}\n[Verse]\n[G]Sparks are [D]climbing')
    for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) {
      await button(page, name).click()
      await look(`after ${name}`)
    }
    await page.goto('/#/songs/own')
    await look('own songs')

    await googleSignsIn(context, randomUUID())
    await page.goto('/#/account')
    await button(page, 'Continue with Google').click()
    await expect(page.locator('.email')).toBeVisible()
    await look('account, new')
    await button(page, 'Edit profile').click()
    await look('edit profile')
    await button(page, 'Save profile').click()
    await button(page, 'Turn on sync').click()
    await expect(page.getByText(/^Connected/)).toBeVisible()
    await look('account')
    await page.goto('/#/songs/own')
    await page.getByRole('link', { name: 'Sparks' }).first().click()
    await page.getByRole('link', { name: 'Publish song' }).click()
    await look('publish')
    expect(all).toEqual({})
  })
}

test('only a very long name ends in dots', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  await page.goto('/#/add')
  const title = 'A very long name for a song that goes on and on until nobody remembers how it began'
  await page.locator('textarea').fill(`{title: ${title}}\n{tempo: 100}\n[G]Sparks are [D]climbing`)
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText(title)
  // Three lines beside the picture, and no more.
  expect((await heading.boundingBox())!.height).toBeLessThan(90)
  // One that is only a little too wide gets smaller, and bigger again with more room.
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/#/song/shell-be-coming-round-the-mountain')
  await expect(heading).toContainText('Mountain')
  expect(await heading.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await page.goto('/#/new-set')
  await page.getByRole('textbox').first().fill('Songs for a night by the fire')
  await page.keyboard.press('Enter')
  const size = () => heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  await expect(heading).toContainText('by the fire')
  await expect.poll(size).toBeLessThan(32)
  const before = await size()
  await page.setViewportSize({ width: 430, height: 740 })
  await expect.poll(size).toBeGreaterThan(before)
})
