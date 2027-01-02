import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function add(page: Page, title: string, song = '[Verse]\n[G]Sparks are [D]climbing') {
  await page.goto('/')
  await page.goto('/#/add')
  await page.locator('textarea').fill(`{title: ${title}}\n{artist: The Embers}\n{key: G}\n{tempo: 100}\n${song}`)
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
}

test('my songs can be searched, sorted, played and deleted from their list', async ({ page }) => {
  for (const title of ['Birch', 'Apple Tree', 'Cedar']) await add(page, title)
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Your songs' }).click()
  const titles = page.locator('.song-card .label:first-child')
  await expect(titles).toHaveText(['Apple Tree', 'Birch', 'Cedar'])
  await expect(page.getByText('3 songs')).toBeVisible()
  await button(page, 'Sort').click()
  await page.getByRole('radio', { name: 'Newest' }).check()
  await expect(titles).toHaveText(['Cedar', 'Apple Tree', 'Birch'])
  await page.getByRole('searchbox').fill('app')
  await expect(titles).toHaveText(['Apple Tree'])
  await page.getByRole('searchbox').fill('zzz')
  await expect(page.getByText('None of these songs match.')).toBeVisible()
  await page.getByRole('searchbox').fill('')

  const more = button(page, 'More for Birch')
  await more.click()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('.more-list')).toHaveCount(0)
  await expect(more).toBeFocused()
  await more.click()
  await button(page, 'Delete').click()
  await button(page, 'Keep it').click()
  await button(page, 'Delete').click()
  // The second one means it.
  await button(page, 'Delete').click()
  await expect(titles).toHaveText(['Cedar', 'Apple Tree'])
  await page.reload()
  await expect(titles).toHaveText(['Apple Tree', 'Cedar'])
  await page.getByRole('link', { name: 'Play Cedar now' }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
})

test('a title in a list is never cut off, and the lists stay in reach', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  test.slow()
  const long = ['Butterfly Carnival', 'Last Jeepney Home to Quezon City', "She'll Be Coming 'Round the Mountain When She Comes", 'Kahit Maputi Na ang Buhok Ko at Malabo Na ang Aking Mga Mata']
  for (const title of long) await add(page, title)
  for (const width of [320, 375, 393, 430]) {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/#/songs/own')
    const titles = page.locator('.song-card > a > .label')
    await expect(titles).toHaveCount(4)
    // Whole, and on two lines at most.
    const wrong = () => titles.evaluateAll((all) => all.filter((el) => el.scrollHeight > el.clientHeight + 1 || el.clientHeight > 2.2 * parseFloat(getComputedStyle(el).lineHeight)).map((el) => el.textContent))
    await expect.poll(wrong, `at ${width}`).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    // Further down, the lists are still on top, and lead back to the search.
    await page.evaluate(() => scrollTo(0, 400))
    const bar = page.getByRole('navigation', { name: 'Lists of songs' })
    await expect.poll(async () => Math.round((await bar.boundingBox())!.y)).toBe(0)
    await button(page, 'Search these songs').click()
    await expect(page.getByRole('searchbox')).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(0)
  }
  // Also in the search on Home.
  await page.goto('/')
  await page.getByRole('searchbox').fill('kahit')
  const hit = page.getByRole('region', { name: 'Songs found' }).locator('.label').filter({ hasText: 'Kahit' }).first()
  await expect(hit).toBeVisible()
  expect(await hit.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
})

const SONG = '[Verse 1]\n[G]Sparks are [D]climbing\n[Em]Over the [C]hill\n[Chorus]\n[C]Shine\n[Verse 2]\n[G]Embers are [D]falling\n[Em]Down on the [C]sill'

test('the bars of any part can be copied to any other, as often as needed', async ({ page }) => {
  await add(page, 'Twins', SONG)
  await button(page, 'Edit song').click()
  const bars = page.locator('.line-bars')
  await page.locator('.check-line').first().click({ position: { x: 150, y: 48 } })
  await button(page, 'Longer').click()
  await button(page, 'Longer').click()
  // One Done at a time.
  await expect(button(page, 'Done')).toHaveCount(1)
  await button(page, 'Done').click()
  await expect(bars).toHaveText(['6 bars', '4 bars', '4 bars', '4 bars', '4 bars'])
  await button(page, 'Copy bars to Verse 2').click()
  const from = page.getByRole('group', { name: 'Copy bars to Verse 2' }).getByRole('button')
  // The one with the same chords comes first.
  await expect(from).toHaveText([/^Verse 1.*Same chords$/, /^Chorus/])
  await from.first().click()
  await expect(bars).toHaveText(['6 bars', '4 bars', '4 bars', '6 bars', '4 bars'])
  await expect(page.getByText('Copied the bars of Verse 1.')).toBeVisible()
  // Again, from another part, also with other chords and fewer lines.
  await button(page, 'Copy bars to Verse 2').click()
  await from.nth(1).click()
  await expect(bars).toHaveText(['6 bars', '4 bars', '4 bars', '4 bars', '4 bars'])
  await expect(page.getByText('Chorus has one line, so the rest stays as it was.')).toBeVisible()
  // And to a part above.
  await button(page, 'Copy bars to Chorus').click()
  await page.getByRole('group', { name: 'Copy bars to Chorus' }).getByRole('button', { name: /^Verse 1/ }).click()
  await expect(bars).toHaveText(['6 bars', '4 bars', '6 bars', '4 bars', '4 bars'])
  await expect(page.getByText('All changes saved.')).toBeVisible()
  await page.reload()
  await expect(bars).toHaveText(['6 bars', '4 bars', '6 bars', '4 bars', '4 bars'])
})

test('a whole part can be repeated, moved and deleted, also in a new song', async ({ page }) => {
  await page.goto('/#/add')
  await page.locator('textarea').fill(`{title: Parts}\n{tempo: 100}\n${SONG}`)
  await button(page, 'Next').click()
  const names = page.locator('.heading-button')
  await expect(names).toHaveText(['Verse 1', 'Chorus', 'Verse 2'])
  await expect(page.getByRole('button', { name: 'Add new after Chorus' })).toHaveText('Add new')
  await button(page, 'Add new after Chorus').click()
  // The same button takes it back.
  await expect(button(page, 'Cancel adding after Chorus')).toHaveText('Cancel')
  await button(page, 'Cancel adding after Chorus').click()
  await expect(page.locator('.add-part')).toHaveCount(0)
  await button(page, 'Add new after Chorus').click()
  await page.getByRole('group', { name: 'Chorus' }).getByRole('button', { name: 'Repeat' }).click()
  await expect(names).toHaveText(['Verse 1', 'Chorus', 'Chorus', 'Verse 2'])
  await button(page, 'Move Verse 2 up').click()
  await expect(names).toHaveText(['Verse 1', 'Chorus', 'Verse 2', 'Chorus'])
  await button(page, 'Move Verse 2 down').click()
  await expect(names).toHaveText(['Verse 1', 'Chorus', 'Chorus', 'Verse 2'])
  await expect(button(page, 'Move Verse 1 up')).toHaveCount(0)
  await expect(button(page, 'Move Verse 2 down')).toHaveCount(0)
  await button(page, 'Delete Verse 1').click()
  await expect(page.getByText('Delete Verse 1 and its 2 lines?')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await button(page, 'Keep it').click()
  await expect(names).toHaveCount(4)
  await button(page, 'Delete Verse 1').click()
  await button(page, 'Delete it').click()
  await button(page, 'Delete Verse 2').click()
  await button(page, 'Delete it').click()
  await button(page, 'Delete Chorus (2 of 2)').click()
  await button(page, 'Delete it').click()
  await expect(names).toHaveText(['Chorus'])
  await expect(page.locator('.check-line')).toHaveCount(1)
  // A song needs one.
  await expect(page.getByRole('button', { name: /^Delete/ })).toHaveCount(0)
})

test('a song is built part by part, as songs go', async ({ page }) => {
  await page.goto('/#/add')
  await page.locator('textarea').fill('{title: As Songs Go}\n{tempo: 100}\n[Intro]\nG  D\n\n[Verse 1]\n[G]Lanterns on the [D]water\n[Em]Drifting [C]slow\n\n[Refrain]\n[C]Hold on\n\n[Chorus]\n[G]Shine on [D]me')
  await button(page, 'Next').click()
  const order = page.getByRole('navigation', { name: 'The order of the song' }).getByRole('button')
  await expect(order).toHaveText(['Intro', 'Verse 1', 'Refrain', 'Chorus'])
  await button(page, 'Add a part').click()
  const end = page.getByRole('region', { name: 'Add a part' })
  const choice = (name: string) => end.getByRole('group', { name, exact: true })
  // A song has one intro.
  await expect(choice('Verse 1')).toBeVisible()
  await expect(choice('Intro')).toHaveCount(0)
  await expect(end.getByRole('button', { name: 'Intro' })).toHaveCount(0)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await choice('Verse 1').getByRole('button', { name: 'New words' }).click()
  await expect(page.getByLabel('Name of the new part')).toHaveValue('Verse 2')
  await button(page, 'Add Verse 2').click()
  await expect(page.getByText('Type the new words first.')).toBeVisible()
  await page.getByLabel('New words').fill('Letters in a bottle')
  await expect(page.getByText('Verse 1 has one line more. Without words, it is left out.')).toBeVisible()
  await page.getByLabel('New words').fill('Letters in a bottle\nGoing home')
  const look = page.getByRole('region', { name: 'How it looks' })
  await expect(look.locator('.segment-chord.named')).toHaveText(['G', 'D', 'Em', 'C'])
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await button(page, 'Add Verse 2').click()
  // It asks for the next one at once.
  await expect(page.getByText('Added Verse 2. What comes next?')).toBeVisible()
  await choice('Refrain').getByRole('button', { name: 'Repeat' }).click()
  // What was added is said where the finger is, with the order so far.
  await expect(page.getByText('Added Refrain. What comes next?')).toBeInViewport()
  await expect(page.getByText('So far: Intro → Verse 1 → Refrain → Chorus → Verse 2 → Refrain')).toBeInViewport()
  await choice('Chorus').getByRole('button', { name: 'Repeat' }).click()
  await expect(order).toHaveText(['Intro', 'Verse 1', 'Refrain', 'Chorus', 'Verse 2', 'Refrain', 'Chorus'])
  // The same refrain twice is still one choice.
  await expect(choice('Refrain')).toHaveCount(1)
  // And one that is typed from nothing.
  await end.getByRole('button', { name: 'Outro' }).click()
  await page.getByLabel('Lyrics').fill('Good night')
  await page.getByLabel('Chords for: Good night').fill('G D')
  await button(page, 'Add Outro').click()
  await expect(order).toHaveText(['Intro', 'Verse 1', 'Refrain', 'Chorus', 'Verse 2', 'Refrain', 'Chorus', 'Outro'])
  for (const name of ['Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('As Songs Go')
  await page.reload()
  await button(page, 'Edit song').click()
  await expect(order).toHaveText(['Intro', 'Verse 1', 'Refrain', 'Chorus', 'Verse 2', 'Refrain', 'Chorus', 'Outro'])
  await expect(page.locator('#part-4')).toContainText('Letters')
  await expect(page.locator('#part-4 [data-chord]')).toHaveText(['G', 'D', 'Em', 'C'])
  await expect(page.locator('#part-1')).toContainText('Lanterns')
})

test('a song can be made from nothing, one part after the other', async ({ page }) => {
  const axe = async () => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.goto('/#/add')
  await expect(page.getByRole('radio', { name: 'Paste a song' })).toBeChecked()
  // Right above the link and the box, which they change.
  const ways = page.getByRole('radiogroup', { name: 'How to add it' })
  const y = async (it: ReturnType<Page['locator']>) => (await it.boundingBox())!.y
  const [guide, choice, link] = [await y(button(page, 'How to make a line slower or faster')), await y(ways), await y(button(page, 'Add from a link'))]
  expect(guide).toBeLessThan(choice)
  expect(choice).toBeLessThan(link)
  await page.getByRole('radio', { name: 'Start from scratch' }).check()
  await expect(page.locator('textarea')).toHaveCount(0)
  await expect(ways).toBeInViewport()
  // Back again, it stays in sight, with the box below it.
  await page.getByRole('radio', { name: 'Paste a song' }).check()
  await expect(page.locator('textarea')).toBeVisible()
  await expect(ways).toBeInViewport()
  await expect(page.locator('textarea')).toBeInViewport()
  await page.getByRole('radio', { name: 'Start from scratch' }).check()
  const names = page.getByRole('group', { name: 'A new part' }).getByRole('button')
  await expect(names).toHaveText(['Intro', 'Verse 1', 'Refrain', 'Chorus', 'Interlude', 'Bridge', 'Adlib', 'Outro'])
  await axe()
  // Only chords, in as many rows as needed.
  await button(page, 'Intro').click()
  await button(page, 'Add Intro').click()
  await expect(page.getByText('Type the words or the chords of this part first.')).toBeVisible()
  await page.getByLabel('Chords of row 1').fill('G D')
  await page.getByLabel('Chords of row 2').fill('Em C')
  await button(page, 'Add Intro').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your song so far')
  // The next part is asked for at once, and there is no second intro.
  await expect(names).toHaveText(['Verse 1', 'Refrain', 'Chorus', 'Interlude', 'Bridge', 'Adlib', 'Outro'])
  await button(page, 'Verse 1').click()
  // Nothing leads away from what is being typed.
  await expect(button(page, 'Looks right')).toBeHidden()
  await page.getByLabel('Lyrics').fill('Lanterns on the water\nDrifting slow')
  await page.getByLabel('Chords for: Lanterns on the water').fill('G')
  // The chords of the song so far can be tapped.
  await page.getByRole('group', { name: 'Add to line 1' }).getByRole('button', { name: 'D', exact: true }).click()
  await expect(page.getByLabel('Chords for: Lanterns on the water')).toHaveValue('G D')
  await page.getByLabel('Chords for: Drifting slow').fill('Em Hx')
  await expect(page.getByText("We don't know Hx.")).toBeVisible()
  await page.getByLabel('Chords for: Drifting slow').fill('Em C')
  await axe()
  await button(page, 'Add Verse 1').click()
  await expect(page.getByText('Added Verse 1. What comes next?')).toBeVisible()
  await page.getByRole('region', { name: 'Add a part' }).getByRole('group', { name: 'Verse 1', exact: true }).getByRole('button', { name: 'Repeat' }).click()
  // Blocks like any other.
  await button(page, 'Delete Verse 1 (2 of 2)').click()
  await button(page, 'Delete it').click()
  await expect(page.locator('.heading-button')).toHaveText(['Intro', 'Verse 1'])
  // Back leads to where it was begun, with nothing lost.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByText('So far: Intro → Verse 1')).toBeVisible()
  await button(page, 'Go on with your song').click()
  await button(page, 'Looks right').click()
  await expect(page.getByLabel('Key')).toHaveValue('G')
  await page.getByLabel('Title').fill('From Nothing')
  await button(page, 'Next').click()
  await page.getByRole('button', { name: 'Faster' }).click()
  await button(page, 'Use this tempo').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('From Nothing')
  // The next song starts with pasting again.
  await page.goto('/#/add')
  await expect(page.getByRole('radio', { name: 'Paste a song' })).toBeChecked()
})

test('nothing hides behind the menu, however small the phone', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  await add(page, 'Mine', SONG)
  const id = await page.getByRole('button', { name: 'Edit song' }).isVisible()
  expect(id).toBe(true)
  const songPage = new URL(page.url()).pathname
  for (const [width, height] of [[375, 553], [393, 680], [320, 568]] as const) {
    await page.setViewportSize({ width, height })
    for (const place of ['/', '/#/sets', '/#/songs/own', songPage]) {
      await page.goto(place)
      const bar = page.locator('.nav-bar, .bottom-bar')
      await expect(bar).toBeVisible()
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      const room = () => page.evaluate(() => {
        const bar = document.querySelector('.nav-bar, .bottom-bar')!
        const last = [...document.querySelectorAll('main *')].filter((el) => !bar.contains(el) && el.getClientRects().length && getComputedStyle(el).position !== 'absolute' && !el.closest('.visually-hidden, .drawer > *'))
        return bar.getBoundingClientRect().top - Math.max(...last.map((el) => el.getBoundingClientRect().bottom))
      })
      await expect.poll(room, `${place} at ${width}`).toBeGreaterThanOrEqual(8)
    }
  }
})
