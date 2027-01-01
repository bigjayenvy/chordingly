import { randomUUID } from 'node:crypto'
import { googleSignsIn } from './google'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** Every button with too little room beside its words, or words that don't fit. */
const cramped = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.button, .section-button, .theme-option, .segment-option')].flatMap((el) => {
      const box = el.getBoundingClientRect()
      if (!box.width || !el.textContent) return []
      const range = document.createRange()
      range.selectNodeContents(el)
      // It lies over the whole button, unseen.
      if (el.matches('.segment-option') && el.querySelector('input')) range.setStartAfter(el.querySelector('input')!)
      if (el.matches('.file')) range.setEndBefore(el.querySelector('input')!)
      const words = range.getBoundingClientRect()
      const beside = Math.min(words.left - box.left, box.right - words.right)
      const above = Math.min(words.top - box.top, box.bottom - words.bottom)
      const wrong = beside < 11 || above < 3 || box.height < 47 || box.right > innerWidth || el.scrollWidth > el.clientWidth + 1
      return wrong ? [`${el.textContent}: ${Math.round(beside)} beside, ${Math.round(above)} above, ${Math.round(box.height)} high`] : []
    }),
  )

test('every button has room around its words', async ({ page, context }) => {
  test.slow()
  const check = async (screen: string) => {
    for (const width of [320, 390, 1000]) {
      await page.setViewportSize({ width, height: 800 })
      expect.soft(await cramped(page), `${screen} at ${width}`).toEqual([])
    }
  }
  await page.goto('/')
  await page.getByRole('searchbox').fill('zzz')
  await check('Home')
  await page.goto('/#/add')
  await button(page, 'Add from a link').click()
  await check('paste')
  await page.getByRole('radio', { name: 'Start from scratch' }).check()
  await check('from scratch')
  await button(page, 'Verse 1').click()
  await page.getByLabel('Lyrics').fill('Lanterns on the water')
  await check('typing a part')
  await page.getByRole('radio', { name: 'Paste a song' }).check()
  await page.locator('textarea').last().fill('{title: Mine}\n{key: G}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  await button(page, 'Next').click()
  await button(page, 'Add a part').click()
  await check('adding a part')
  await button(page, 'D').click()
  await check('check')
  await button(page, 'Looks right').click()
  await check('details')
  await button(page, 'Next').click()
  await check('tempo')
  await button(page, 'Use this tempo').click()
  await check('song ready')
  await button(page, 'Delete song').click()
  await check('delete')
  await page.getByRole('link', { name: 'Add to set' }).click()
  await page.getByLabel('Name of the set').fill('Friday')
  await check('add to set')
  await button(page, 'Make a new set').click()
  await expect(button(page, 'Start set')).toBeVisible()
  await check('set')
  await page.goto('/#/play/amazing-grace')
  await expect(button(page, 'Play')).toBeVisible()
  await check('player')
  await page.goto('/#/together/amazing-grace')
  await expect(button(page, 'Make a link')).toBeVisible()
  await check('together')
  await googleSignsIn(context, randomUUID())
  await page.goto('/#/account')
  await check('signed out')
  await button(page, 'Continue with Google').click()
  await button(page, 'Turn on sync').click()
  await button(page, 'Pair Device').click()
  await button(page, 'Edit profile').click()
  await page.locator('.photo-change input').setInputFiles('public/icon-192.png')
  await expect(button(page, 'Remove photo')).toBeVisible()
  await check('account')
  await button(page, 'Sign out').click()
  await check('sign out')
})
