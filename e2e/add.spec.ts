import { AxeBuilder } from '@axe-core/playwright'
import { recentSongs, expect, found, test, type Page } from './test'

const SHEET = `Tiny Sun

[Verse 1]
G          GM7      D
Sparks are climbing to the sky
Em           C
Every coal a tiny sun

[Chorus]
C            Dmm
Sing it low, sing it high
`
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function paste(page: Page, text = SHEET) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Add a Song' }).click()
  await page.getByRole('textbox', { name: 'Chords and words' }).fill(text)
  await button(page, 'Next').click()
}

async function tapTempo(page: Page) {
  const circle = page.locator('.tap-circle')
  for (let i = 0; i < 4; i++) {
    await circle.click()
    await page.waitForTimeout(400)
  }
  await expect(circle).toContainText('beats per minute')
}

test('paste, check, details, tempo, play, and it is still there next time', async ({ page, baseURL }) => {
  // No request may hold any of the song, and none may leave our own site.
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url() + (r.postData() ?? '')))

  await paste(page)
  await expect(page.getByRole('heading', { name: 'Does this look right?' })).toBeVisible()
  await expect(page.getByText('One chord needs a look. Tap it to fix.')).toBeVisible()
  await button(page, 'Dmm?').click()
  await page.getByRole('textbox', { name: 'Chord' }).fill('G')
  await button(page, 'Done').click()
  await expect(page.getByText('Tap a chord or a line to change it.')).toBeVisible()
  await button(page, 'Looks right').click()

  await expect(page.getByLabel('Title')).toHaveValue('Tiny Sun')
  await expect(page.getByLabel('Key')).toHaveValue('G')
  await page.getByLabel('Title').fill('My Campfire Song')
  await page.getByLabel('Composed by').fill('Sam')
  await button(page, 'Next').click()

  await button(page, 'Use this tempo').click()
  await expect(page.getByRole('alert').filter({ hasText: 'Tap the circle' })).toBeVisible()
  await tapTempo(page)
  await button(page, 'Use this tempo').click()

  await expect(page.getByRole('heading', { name: 'My Campfire Song' })).toBeVisible()
  await button(page, 'Play Now').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('line-now')).toContainText('climbing')
  await page.goBack()
  // The steps are gone from the back button.
  await page.goBack()
  await expect(await recentSongs(page)).toContainText('My Campfire Song')

  await page.goto('/')
  await page.getByRole('searchbox').fill('campfire')
  await found(page).click()
  await button(page, 'Play Now').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')

  for (const request of requests) {
    // Apart from asking for the list of songs by players.
    expect(request.startsWith(baseURL!) || request === 'http://localhost:8787/songs', request).toBe(true)
    expect(request).not.toMatch(/sparks|climbing|campfire/i)
  }
})

test('chords can be moved and deleted, and lines changed', async ({ page }) => {
  await paste(page)
  await button(page, 'GM7').click()
  await button(page, 'Move left').click()
  await button(page, 'Move left').click()
  // Now over the "e" that ends "are".
  await expect(page.getByRole('button', { name: 'GM7, above are' })).toBeVisible()
  await button(page, 'Remove chord').click()
  await expect(page.getByRole('button', { name: /^GM7, above/ })).toHaveCount(0)

  await page.getByText('coal').click()
  await button(page, 'Remove').click()
  await expect(page.getByText('coal')).toHaveCount(0)

  // Going back and on again keeps the fixes, as the text is the same.
  await page.goBack()
  await button(page, 'Next').click()
  await expect(page.getByText('coal')).toHaveCount(0)
})

test('a line that was read as something else can be put right', async ({ page }) => {
  await paste(page, '[Verse]\nG\nSparks are climbing\n\nSlow part\n\nG  D\nGo on\n\nEm Hm C')
  await page.getByText('Slow part').click()
  await button(page, 'Make it a heading').click()
  await expect(page.getByRole('heading', { name: 'Slow part' })).toBeVisible()
  await button(page, 'Make it a line').click()
  await expect(page.getByRole('heading', { name: 'Slow part' })).toHaveCount(0)
  await button(page, 'Done').click()
  await expect(page.getByText('Slow part')).toBeVisible()
})

test('a line is edited as it looks, with chords to tap and to drag', async ({ page }) => {
  await paste(page, '[Verse]\nG           D\nLanterns on the water\nNobody hurries this late tonight')
  await page.getByText('Lanterns').click()
  const editor = page.getByRole('group', { name: 'Editing line' })
  const chord = (name: string) => editor.getByRole('button', { name, exact: true })
  await expect(chord('G, above Lanterns')).toBeVisible()

  // Dragged to another word, and it is no tap.
  const from = (await chord('D, above the').boundingBox())!
  const letter = (await chord('G, above Lanterns').boundingBox())!
  const step = (from.x - letter.x) / 12
  await page.mouse.move(from.x + 5, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(from.x + 5 + step * 2, from.y + 20)
  await page.mouse.move(from.x + 5 + step * 4, from.y + 20, { steps: 3 })
  await page.mouse.up()
  await expect(chord('D, above water')).toBeVisible()
  await expect(editor.getByRole('textbox', { name: 'Chord' })).toHaveCount(0)

  // A tap above a word adds one there, and a choice names it.
  await editor.getByTestId('chord-track').click({ position: { x: step * 10.5, y: 20 } })
  await expect(editor.getByRole('textbox', { name: 'Chord' })).toBeFocused()
  await chord('Change to G').click()
  await expect(chord('G, above on')).toBeVisible()
  await expect(editor.getByRole('textbox', { name: 'Chord' })).toHaveCount(0)
  // With the arrow keys, letter by letter.
  await chord('G, above on').press('ArrowRight')
  await expect(chord('G, above on')).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await button(page, 'Done').click()

  // Choices alone go above one word after the other.
  await page.getByText('Nobody').click()
  for (const name of ['Add G', 'Add D']) await chord(name).click()
  await expect(chord('G, above Nobody')).toBeVisible()
  await expect(chord('D, above hurries')).toBeVisible()
  await button(page, 'Done').click()
  await expect(page.locator('.check-line [data-chord]')).toHaveText(['G', 'G', 'D', 'G', 'D'])
})

test('a line can be changed with only a keyboard', async ({ page }) => {
  await paste(page, 'G\nSparks are\n')
  await button(page, 'G').focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('group', { name: 'Editing line' })).toBeVisible()
})

test('says what to do when something is missing', async ({ page }) => {
  await paste(page, '  ')
  await expect(page.getByRole('alert')).toHaveText('Paste a song in the box first.')
  await page.getByRole('textbox').fill('e|---0---3---|\nB|---1---0---|')
  await button(page, 'Next').click()
  await expect(page.getByRole('alert')).toContainText("We couldn't read that guitar tab")
  await page.getByRole('textbox').fill('G\n<b>Sparks</b> are\n')
  await button(page, 'Next').click()
  await expect(page.locator('.check-card')).toContainText('<b>Sparks</b>')
  await button(page, 'Looks right').click()
  await button(page, 'Next').click()
  await expect(page.getByText('Give it a title, so you can find it again.')).toBeVisible()
  await expect(page.getByLabel('Title')).toBeFocused()
})

test('a song that is not finished is still there after closing the app', async ({ page }) => {
  await paste(page, '{title: Paper Boats}\n[G]Lanterns on the [D]water')
  await button(page, 'Looks right').click()
  await page.getByLabel('Composed by').fill('Sam Rivera')
  // Closed at once, without waiting for it to be saved.
  await page.reload()
  await expect(page.getByLabel('Composed by')).toHaveValue('Sam Rivera')
  await page.goto('/')
  await page.reload()
  await page.getByRole('link', { name: 'Continue writing Paper Boats' }).click()
  await expect(page.getByLabel('Composed by')).toHaveValue('Sam Rivera')
  await button(page, 'Next').click()
  for (let i = 0; i < 3; i++) await button(page, 'Faster').click()
  await page.reload()
  await button(page, 'Use this tempo').click()
  await expect(page.getByRole('heading', { name: 'Paper Boats' })).toBeVisible()
  // It is a song now, and only once.
  await page.goto('/')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Add a Song' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Continue writing/ })).toHaveCount(0)
  await page.goto('/#/songs/own')
  await expect(page.getByText('1 song', { exact: true })).toBeVisible()
})

test('a half typed part is kept, and an unfinished song can make room for a new one', async ({ page }) => {
  await page.goto('/#/add')
  await page.getByRole('radio', { name: 'Start from scratch' }).check()
  await button(page, 'Verse 1').click()
  await page.getByLabel('Lyrics').fill('Lanterns on the water')
  await page.getByLabel('Chords for: Lanterns on the water').fill('G D')
  await page.reload()
  await expect(page.getByLabel('Lyrics')).toHaveValue('Lanterns on the water')
  await expect(page.getByLabel('Chords for: Lanterns on the water')).toHaveValue('G D')
  await button(page, 'Add Verse 1').click()
  await button(page, 'Chorus').click()
  await page.getByLabel('Lyrics').fill('Shine')
  await page.reload()
  await expect(page.getByLabel('Lyrics')).toHaveValue('Shine')
  await button(page, 'Go back').click()
  await button(page, 'New words').click()
  await page.getByLabel('New words').fill('Paper boats at midnight')
  await page.reload()
  await expect(page.getByLabel('New words')).toHaveValue('Paper boats at midnight')
  await button(page, 'Add Verse 2').click()
  await expect(page.getByText('Added Verse 2. What comes next?')).toBeVisible()
  // A cancelled part is not brought back.
  await button(page, 'Bridge').click()
  await page.getByLabel('Lyrics').fill('No')
  await button(page, 'Go back').click()
  await page.goto('/')
  await page.getByRole('link', { name: 'Add a Song' }).click()
  const note = page.getByRole('region', { name: 'Unfinished song' })
  await expect(note).toContainText("Your last song isn't finished yet")
  await expect(page.getByText('So far: Verse 1 → Verse 2')).toBeVisible()
  await note.getByRole('button', { name: 'Continue writing' }).click()
  await expect(page.getByRole('heading', { name: 'Your song so far' })).toBeVisible()
  await page.goBack()
  await note.getByRole('button', { name: 'Delete draft' }).click()
  await expect(button(page, 'Keep it')).toBeFocused()
  await button(page, 'Delete').click()
  await expect(note).toHaveCount(0)
  await expect(page.getByRole('radio', { name: 'Paste a song' })).toBeChecked()
  await page.reload()
  await expect(page.locator('textarea')).toHaveValue('')
  await expect(note).toHaveCount(0)
})

test('says so when the song cannot be saved', async ({ page }) => {
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new Error('blocked')
    }
  })
  await paste(page, '{title: Mine}\n{tempo: 100}\n[G]Sparks')
  await button(page, 'Looks right').click()
  await button(page, 'Next').click()
  await button(page, 'Use this tempo').click()
  await expect(page.getByText("We couldn't save this song.")).toBeVisible()
})

test('every step fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await paste(page)
  await button(page, 'Dmm?').click()
  await fits()
  await button(page, 'Looks right').click()
  await fits()
  await button(page, 'Next').click()
  await expect(page.getByRole('heading', { name: 'Tap along' })).toBeVisible()
  await fits()
})

async function addSong(page: Page) {
  await paste(page, '{title: Mine}\n{tempo: 100}\n{key: G}\n[G]Sparks are [D]climbing')
  await button(page, 'Looks right').click()
  await button(page, 'Next').click()
  await button(page, 'Use this tempo').click()
  await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible()
}

test('a saved song can be edited, without touching a song being added', async ({ page }) => {
  await addSong(page)
  await button(page, 'Edit song').click()
  await button(page, 'D').click()
  await page.getByRole('textbox', { name: 'Chord' }).fill('Em')
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Song details' }).click()
  await page.getByLabel('Title').fill('Ours')
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Tempo' }).click()
  await button(page, 'Faster').click()
  await button(page, 'Done editing').click()
  await expect(page.getByRole('heading', { name: 'Ours' })).toBeVisible()
  await expect(page.getByText('102 BPM')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ours' })).toBeVisible()
  await button(page, 'Play Now').click()
  await expect(button(page, 'Em').first()).toBeVisible()
  await page.goBack()
  await button(page, 'Back').click()
  await page.getByRole('searchbox').fill('Ours')
  await expect(found(page)).toHaveCount(1)
  // The list goes away with a tap anywhere else.
  await page.locator('main').click({ position: { x: 5, y: 5 } })
  await expect(found(page)).toHaveCount(0)
  await page.getByRole('link', { name: 'Add a Song' }).click()
  await expect(page.getByRole('textbox')).toHaveValue('')
})

test('a saved song can be deleted, after asking', async ({ page }) => {
  await addSong(page)
  await button(page, 'Delete song').click()
  await expect(button(page, 'Keep it')).toBeFocused()
  await button(page, 'Keep it').click()
  await button(page, 'Delete song').click()
  await button(page, 'Delete').click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.getByText('Mine')).toHaveCount(0)
})

test('included songs cannot be edited or deleted', async ({ page }) => {
  await page.goto('/#/song/amazing-grace')
  await expect(button(page, 'Play Now')).toBeVisible()
  await expect(button(page, 'Edit song')).toHaveCount(0)
  await expect(button(page, 'Delete song')).toHaveCount(0)
  await page.goto('/#/edit/amazing-grace/check')
  await expect(page.getByRole('heading', { name: 'Edit song' })).toHaveCount(0)
})

test('notes above the song are not played, unless you say so', async ({ page }) => {
  await paste(page, 'Title: Mine\nTuning: E A D G B ECapo:\nAcoustic version\n\n[Intro]\nG D Em D\n[Verse]\nG\nSparks are')
  await expect(page.getByText("so we won't play them")).toBeVisible()
  await button(page, 'Looks right').click()
  await button(page, 'Next').click()
  await button(page, 'Faster').click()
  await button(page, 'Use this tempo').click()
  await button(page, 'Play Now').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('section')).toHaveText('Intro')
  await page.goBack()
  await button(page, 'Back').click()

  await paste(page, 'Tuning: my own\nSparks are\nto the sky\n\n[Verse]\nG\nclimbing')
  await button(page, 'Keep').click()
  await expect(page.getByText("so we won't play them")).toHaveCount(0)
  await expect(page.getByText('Sparks')).toBeVisible()

  await page.goBack()
  await page.getByRole('textbox').fill('Tuning: my own\nCapo here\nBy me\n\n[Verse]\nG\nclimbing')
  await button(page, 'Next').click()
  await button(page, 'Delete').click()
  await expect(page.getByText('Tuning')).toHaveCount(0)
  await expect(page.getByText('By me')).toHaveCount(0)
  await expect(page.getByText('climbing')).toBeVisible()
})

test('a song saved with its notes starts at the first real section', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('chordingly')
        open.onsuccess = () => {
          const line = (lyric: string, name?: string) => ({ lyric, chords: name ? [{ name, at: 0 }] : [] })
          const sections = [
            { name: 'Song', lines: [line('Tuning: standard')] },
            { name: 'Intro', lines: [line('', 'G')] },
          ]
          const base = { rights: 'private', capo: 0, bpm: 90, beatsPerBar: 4, barsPerLine: 4, pickupBeats: 0 }
          const tx = open.result.transaction('songs', 'readwrite')
          tx.objectStore('songs').put({ id: 'my-old', title: 'Old', ...base, sections }, 'my-old')
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
  )
  await page.reload()
  await page.getByRole('searchbox').fill('Old')
  await found(page).filter({ hasText: /^Old$/ }).click()
  await button(page, 'Play Now').click()
  await expect(page.getByTestId('section')).toHaveText('Intro')
})

test('a line can be made longer or shorter', async ({ page }) => {
  await paste(page, '[Intro]\nG D Em D Dsus D\n[Verse]\nG D\nSparks are\nEm C\nclimbing')
  await button(page, 'Em').first().click()
  // Six chords, where a sung line has two, so it starts with twice the time.
  await expect(page.locator('.stepper [role=status]')).toHaveText('8 bars')
  await button(page, 'Shorter').click()
  await expect(page.locator('.stepper [role=status]')).toHaveText('7 bars')
  await button(page, 'Done').click()
  await page.locator('.check-line').nth(1).click()
  await expect(page.locator('.stepper [role=status]')).toHaveText('4 bars')
})

test('a title and artist fill in the composer and tempo, and send nothing else', async ({ page }) => {
  const sent: string[] = []
  await page.route(/https:\/\/((music|acoustic)brainz\.org|api\.getsong\.co)\//, (route) => {
    const url = decodeURIComponent(route.request().url())
    sent.push(url)
    const json = url.includes('getsong')
      ? { search: [{ title: 'Tiny Sun', time_sig: '3/4', tempo: '96', artist: { name: 'The Embers' } }] }
      : url.includes('acousticbrainz')
      ? { a: { 0: { rhythm: { bpm: 184 } } } }
      : url.includes('/recording/a')
        ? { relations: [{ work: { relations: [{ type: 'composer', artist: { name: 'Kit Coal' } }] } }] }
        : { recordings: [{ id: 'a', title: 'Tiny Sun', length: 30_000, 'artist-credit': [{ name: 'The Embers', artist: { name: 'The Embers' } }] }] }
    return route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } })
  })
  await paste(page)
  await button(page, 'Looks right').click()
  await expect(page.getByPlaceholder('Artist or band')).toBeVisible()
  await page.getByLabel('Originally played by').fill('The Embers')
  await expect(page.getByLabel('Composed by')).toHaveValue('Kit Coal')
  await expect(page.getByText('the tempo (96 BPM), the time signature (3/4)')).toBeVisible()
  await expect(page.getByLabel('Time signature')).toHaveValue('3')
  await button(page, 'Next').click()
  await expect(page.locator('.tap-circle')).toContainText('96')
  await expect(page.getByText('We found this tempo for you.')).toBeVisible()
  expect(sent).toHaveLength(4)
  expect(sent.join()).not.toMatch(/sparks|climbing|coal a|GM7/i)
})

test('a lookup that fails leaves the form as it was', async ({ page }) => {
  let asked = 0
  page.on('request', (r) => (asked += Number(r.url().includes('brainz'))))
  await paste(page)
  await button(page, 'Looks right').click()
  await page.getByLabel('Originally played by').fill('The Embers')
  await expect(page.getByText("The song database didn't answer.")).toBeVisible()
  await button(page, 'try again').click()
  await expect.poll(() => asked).toBe(2)
  await expect(page.getByText("The song database didn't answer.")).toBeVisible()
  await expect(page.getByLabel('Composed by')).toHaveValue('')
})

test('a song pasted with stars around its chords plays chords and words as one line', async ({ page }) => {
  await paste(page, 'Lanterns\n\n**[Chorus]**\n***E G#m7***\nLanterns drifting over the quiet water\n***C#m7 Bsus4 A***\nNobody hurries tonight')
  await expect(page.getByText('*')).toHaveCount(0)
  await expect(page.locator('.check-line')).toHaveCount(2)
  for (const name of ['Looks right', 'Next']) await button(page, name).click()
  await tapTempo(page)
  await button(page, 'Use this tempo').click()
  await button(page, 'Play Now').click()
  const first = page.getByTestId('line-now')
  await expect(first).toContainText('G#m7')
  await expect(first).toContainText('quiet')
})

test('Next waits while the song is looked up, but never for long', async ({ page }) => {
  await page.clock.install()
  let answer = () => {}
  await page.route(/brainz\.org/, async (route) => {
    await new Promise<void>((resolve) => (answer = resolve))
    await route.abort().catch(() => {})
  })
  await paste(page)
  await button(page, 'Looks right').click()
  const next = button(page, 'Next')
  await expect(next).toBeEnabled()
  await page.getByLabel('Originally played by').fill('The Embers')
  await expect(next).toBeDisabled()
  await page.clock.runFor(2_000)
  await expect(page.getByText('Looking this song up…')).toBeVisible()
  await expect(next).toBeDisabled()
  await page.clock.runFor(10_000)
  await expect(page.getByText('Still looking. You can go on')).toBeVisible()
  await expect(next).toBeEnabled()
  answer()
})

test('changing the key of a saved song moves its chords, unless it was a mistake', async ({ page }) => {
  await page.goto('/#/add')
  await page.getByRole('textbox').fill('{title: Mine}\n{key: G}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  const chords = page.locator('[data-chord]')
  const change = async (key: string, move: boolean) => {
    await button(page, 'Edit song').click()
    await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Song details' }).click()
    await page.getByRole('combobox', { name: 'Key', exact: true }).selectOption(key)
    await page.getByRole('checkbox', { name: /^Move all the chords/ }).setChecked(move)
    await button(page, 'Done editing').click()
    await expect(page.locator('.tiles dd').first()).toHaveText(key)
    await button(page, 'Edit song').click()
    await expect(chords.first()).toBeVisible()
    const names = await chords.allTextContents()
    await button(page, 'Back').click()
    return names
  }
  expect(await change('A', true)).toEqual(['A', 'E'])
  expect(await change('D', false)).toEqual(['A', 'E'])
})

test('a link to a song file fills the box, and a web page is never read', async ({ page }) => {
  const cors = { 'access-control-allow-origin': '*' }
  let asked = 0
  await page.route('https://files.example.com/**', (route) => {
    asked++
    const at = route.request().url()
    if (at.endsWith('.cho')) return route.fulfill({ body: '{title: Shared}\n[G]Sparks are [D]climbing', contentType: 'text/plain', headers: cors })
    if (at.endsWith('gone')) return route.fulfill({ status: 404, headers: cors })
    return route.fulfill({ body: '<!doctype html><p>G D</p>', contentType: 'text/html', headers: cors })
  })
  await page.goto('/#/add')
  await button(page, 'Add from a link').click()
  const link = page.getByLabel('Link to a song file')
  const get = button(page, 'Get the song')
  await link.fill('nonsense')
  await get.click()
  await expect(page.getByText("That doesn't look like a link.")).toBeVisible()
  expect(asked).toBe(0)
  await link.fill('https://files.example.com/gone')
  await get.click()
  await expect(page.getByText("We couldn't find a file at that link.")).toBeVisible()
  await link.fill('https://files.example.com/song')
  await get.click()
  await expect(page.getByText("That's a web page, and we can only read files.")).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open the page' })).toHaveAttribute('href', 'https://files.example.com/song')
  await link.fill('files.example.com/song.cho')
  await link.press('Enter')
  await expect(page.getByText("Got it. It's in the box below.")).toBeVisible()
  await button(page, 'Next').click()
  await button(page, 'Looks right').click()
  await expect(page.getByLabel('Title')).toHaveValue('Shared')
})

test('how to make a line slower or faster shows on each visit, until it is turned off', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.getItem('kept') || (localStorage.removeItem('chordingly-bars-guide'), sessionStorage.setItem('kept', 'yes')))
  await page.goto('/')
  const guide = page.getByRole('dialog', { name: 'How to make a line slower or faster' })
  await page.getByRole('link', { name: 'Add a Song' }).click()
  await expect(guide).toBeVisible()
  await expect(guide.getByRole('heading')).toBeFocused()
  await expect(guide.locator('.named')).toHaveText(['G', 'C'])
  // It blinks until someone tries.
  const hint = guide.getByText('Try it here')
  await expect(hint).toHaveCSS('animation-name', 'blink')
  await guide.getByRole('button', { name: 'Longer' }).click()
  await expect(hint).toHaveCSS('animation-name', 'none')
  await expect(guide.getByRole('status')).toHaveText('5 bars')
  await expect(guide.getByText('Slower', { exact: true })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await button(page, 'Got it').click()
  await expect(guide).toHaveCount(0)

  // Not again on the way through the steps.
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 120}\n[G]Sparks are [D]climbing\n[G]Home')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(guide).toHaveCount(0)
  // Editing is another visit, and so is adding the next song.
  await button(page, 'Edit song').click()
  await expect(guide).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
  await page.goto('/#/add')
  await expect(guide).toBeVisible()
  await guide.getByRole('checkbox', { name: 'Do not show again' }).check()
  await button(page, 'Got it').click()
  await page.goto('/')
  await page.getByRole('link', { name: 'Add a Song' }).click()
  await expect(page.locator('textarea')).toBeVisible()
  await expect(guide).toHaveCount(0)

  // It can still be asked for, without losing anything, and turned on again.
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 120}\n[G]Sparks are [D]climbing\n[G]Home')
  await button(page, 'How to make a line slower or faster').click()
  await expect(guide.getByRole('checkbox')).toBeChecked()
  await guide.getByRole('checkbox').uncheck()
  await button(page, 'Got it').click()
  await expect(page.locator('textarea')).toHaveValue(/Sparks/)
  await page.reload()
  await expect(guide).toBeVisible()
  await button(page, 'Got it').click()
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 120}\n[G]Sparks are [D]climbing\n[G]Home')
  await button(page, 'Next').click()

  // Each line says how long it lasts, beside its words and not between them.
  const [words, bars] = await Promise.all(['.check-line > div', '.line-bars'].map((part) => page.locator(part).first().boundingBox()))
  expect(words!.x + words!.width).toBeLessThanOrEqual(bars!.x)
  // One row of chords and one of words.
  expect(words!.height).toBeLessThan(70)
  await expect(page.locator('.line-bars')).toHaveText(['4 bars', '4 bars'])
  await page.locator('.check-line').first().click()
  await button(page, 'Shorter').click()
  await page.getByRole('group', { name: 'Editing line' }).getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('.line-bars')).toHaveText(['3 bars', '4 bars'])
  await button(page, 'Looks right').click()
  await button(page, 'Back').click()
  await expect(guide).toHaveCount(0)
})

test('the bars of a line can be changed while playing, without stopping the song', async ({ page }) => {
  test.slow()
  await page.clock.install()
  await page.goto('/#/add')
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 120}\n[Verse]\n[G]Sparks are [D]climbing\n[Em]Every [C]coal\n[Chorus]\n[G]Home')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await button(page, 'Play Now').click()
  const player = page.locator('.player')
  const bars = page.getByRole('textbox', { name: 'Bars for this line' })
  const lit = (words: string) => expect(page.locator('.sheet-line.line-box')).toContainText(words)
  await expect(async () => {
    await page.clock.runFor(50)
    await expect(player).toHaveAttribute('data-status', 'count-in', { timeout: 100 })
  }).toPass()
  await page.clock.runFor(5_000)
  await expect(player).toHaveAttribute('data-status', 'playing')
  const controls = async () => {
    await page.mouse.move(200 + Math.random() * 50, 200)
  }
  // The first line has 4 bars of 2 seconds. One more keeps it for 10 seconds.
  await controls()
  await expect(bars).toHaveValue('4')
  await button(page, 'Slower').click()
  await page.clock.runFor(50)
  await expect(bars).toHaveValue('5')
  await expect(player).toHaveAttribute('data-status', 'playing')
  await page.clock.fastForward(4_000)
  await page.clock.runFor(50)
  await lit('climbing')
  await page.clock.fastForward(2_000)
  await page.clock.runFor(50)
  await lit('coal')
  // What is typed goes to the line it was started on, also when the song moves on.
  await controls()
  await bars.click()
  await page.clock.fastForward(8_000)
  await page.clock.runFor(50)
  await lit('Home')
  await bars.fill('2')
  await page.keyboard.press('Enter')
  await page.clock.runFor(50)
  await expect(player).toHaveAttribute('data-status', 'playing')
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await expect(bars).toHaveValue('4')

  // From 1 to 8, and Escape or nothing changes nothing.
  await bars.fill('9')
  await page.keyboard.press('Enter')
  await expect(bars).toHaveValue('8')
  await expect(button(page, 'Slower')).toHaveAttribute('aria-disabled', 'true')
  await bars.fill('0')
  await page.keyboard.press('Enter')
  await bars.fill('3')
  await page.keyboard.press('Escape')
  await expect(bars).toHaveValue('8')
  await button(page, 'Faster').click()
  await expect(bars).toHaveValue('7')

  // It is part of the song from now on, also after a reload and in a set.
  await button(page, 'Stop').click()
  await expect(page.getByText('120 BPM')).toBeVisible()
  await page.reload()
  await button(page, 'Edit song').click()
  await expect(page.locator('.line-bars')).toHaveText(['5 bars', '2 bars', '7 bars'])
  await button(page, 'Back').click()
  await page.getByRole('link', { name: 'Add to set' }).click()
  await page.getByLabel('Name of the set').fill('Friday')
  await button(page, 'Make a new set').click()
  await button(page, 'Start set').click()
  await expect(async () => {
    await page.clock.runFor(50)
    await expect(player).toHaveAttribute('data-status', 'count-in', { timeout: 100 })
  }).toPass()
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await expect(bars).toHaveValue('5')
  await button(page, 'Faster').click()
  await expect(bars).toHaveValue('4')
  await page.goto('/#/songs/own')
  await page.getByRole('link', { name: /^Mine/ }).click()
  await button(page, 'Edit song').click()
  await expect(page.locator('.line-bars')).toHaveText(['4 bars', '2 bars', '7 bars'])
})

test('words, sections and new lines can be typed, and a line can be duplicated', async ({ page }) => {
  await addSong(page)
  await button(page, 'Edit song').click()
  const line = page.locator('.check-line')
  // Beside the chords, which open on their own.
  const words = () => page.getByText('climbing').click()
  await words()
  await page.getByRole('textbox', { name: 'Words' }).fill('Small sparks are climbing')
  await expect(page.getByRole('button', { name: 'D, above climbing' })).toBeVisible()
  await button(page, 'Duplicate').click()
  await button(page, 'Done').click()
  await expect(line).toHaveCount(2)

  await line.last().getByText('Small').click()
  await button(page, 'Add New Line').click()
  await expect(page.getByRole('textbox', { name: 'Words' })).toBeFocused()
  await page.keyboard.type('Go on')
  await page.keyboard.press('Home')
  await button(page, 'Add chord').click()
  await expect(page.getByRole('textbox', { name: 'Chord' })).toBeFocused()
  await page.keyboard.type('Am7')
  await page.keyboard.press('Enter')
  await expect(line).toHaveCount(3)
  await expect(page.locator('.segment', { has: button(page, 'Am7') })).toContainText('Go')
  // A new line that stays empty is gone again.
  await line.last().getByText('Go').click()
  await button(page, 'Add New Line').click()
  await button(page, 'Close').click()
  await expect(line).toHaveCount(3)

  await page.getByRole('button', { name: 'Song', exact: true }).click()
  await page.getByRole('textbox', { name: 'Section name' }).fill('Last chorus')
  await button(page, 'Duplicate section').click()
  await button(page, 'Done').click()
  await expect(page.getByRole('heading', { name: 'Last chorus' })).toHaveCount(2)
  await expect(line).toHaveCount(6)
})

test('the steps can be jumped between, and one step back still leads out', async ({ page }) => {
  await addSong(page)
  const step = (name: string) => page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name })
  await button(page, 'Edit song').click()
  await button(page, 'D').click()
  await page.getByRole('textbox', { name: 'Chord' }).fill('Em')
  await step('Tempo').click()
  await expect(page.getByRole('heading', { name: 'Tap along' })).toBeVisible()
  await step('Song details').click()
  await page.getByRole('combobox', { name: 'Key', exact: true }).selectOption('A')
  await step('Chords & lyrics').click()
  // The new key moved the chords, just as Next does.
  await expect(button(page, 'F#m')).toBeVisible()
  // Without a title it can't be saved, and says so.
  await step('Song details').click()
  await page.getByLabel('Title').fill('')
  await expect(page.getByText('Give the song a title to save your changes.')).toBeVisible()
  await button(page, 'Done editing').click()
  await expect(page.getByText('Give it a title, so you can find it again.')).toBeVisible()
  await page.getByLabel('Title').fill('Ours')
  await step('Tempo').click()
  await button(page, 'Done editing').click()
  await expect(page.getByRole('heading', { name: 'Ours' })).toBeVisible()
  // Not back into the steps, and not out of the app.
  await page.goBack()
  await expect(page.getByRole('navigation', { name: 'Steps' })).toHaveCount(0)
  await expect(page.getByRole('searchbox').or(page.getByRole('heading', { name: 'Ours' }))).toBeVisible()
})

test('changes to a saved song are kept without any button, and can all be undone', async ({ page }) => {
  await addSong(page)
  const edit = () => button(page, 'Edit song').click()
  await edit()
  await expect(page.getByText('Changes are saved as you make them.')).toBeVisible()
  await expect(button(page, 'Undo all changes')).toHaveCount(0)
  await button(page, 'D').click()
  await page.getByRole('textbox', { name: 'Chord' }).fill('Em')
  await expect(page.getByText('All changes saved.')).toBeVisible()
  // Straight back, with the line still open.
  await button(page, 'Back').click()
  await button(page, 'Play Now').click()
  await expect(button(page, 'Em').first()).toBeAttached()
  await page.goBack()

  // A new line, and then a removed one, also after a reload.
  await edit()
  await page.getByText('climbing').click()
  await button(page, 'Add New Line').click()
  await page.keyboard.type('Go on')
  await expect(page.getByText('All changes saved.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Go on')).toBeVisible()
  await expect(page.locator('.check-line')).toHaveCount(2)
  await page.getByText('climbing').click()
  await button(page, 'Remove').click()
  await expect(page.getByText('All changes saved.')).toBeVisible()
  await button(page, 'Undo all changes').click()
  await expect(button(page, 'Keep changes')).toBeFocused()
  await button(page, 'Undo all').click()
  await expect(page.getByText('climbing')).toBeVisible()
  await expect(button(page, 'Undo all changes')).toHaveCount(0)
  await expect(page.getByText('All changes saved.')).toBeVisible()
  await page.reload()
  await expect(page.locator('.check-line')).toHaveCount(2)
  await expect(page.getByText('climbing')).toBeVisible()
})

/** A database with one song, by Kit Coal, played by The Embers. */
async function knowsTinySun(page: Page) {
  await page.route(/(music|acoustic)brainz\.org/, (route) => {
    const url = decodeURIComponent(route.request().url())
    const json = url.includes('/recording/a')
      ? { relations: [{ work: { relations: [{ type: 'composer', artist: { name: 'Kit Coal' } }] } }] }
      : url.includes('/recording?')
        ? { recordings: [{ id: 'a', title: 'Tiny Sun', 'artist-credit': [{ name: 'The Embers', artist: { name: 'The Embers' } }] }] }
        : {}
    return route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } })
  })
}

test('a wrong composer is put right, unless the player knows better', async ({ page }) => {
  await knowsTinySun(page)
  await paste(page)
  await button(page, 'Looks right').click()
  await page.getByLabel('Composed by').fill('Billy Joel')
  await page.getByLabel('Originally played by').fill('embers')
  await expect(page.getByText('We looked this song up and changed the artist to The Embers and the composer to Kit Coal.')).toBeVisible()
  await expect(page.getByLabel('Composed by')).toHaveValue('Kit Coal')
  await expect(page.getByLabel('Originally played by')).toHaveValue('The Embers')
  await button(page, 'Use what I typed').click()
  await expect(page.getByLabel('Composed by')).toHaveValue('Billy Joel')
  await button(page, 'Next').click()
  await tapTempo(page)
  await button(page, 'Use this tempo').click()
  await expect(page.locator('.song-head')).toContainText('Billy Joel')
  // It isn't put right again behind the player's back.
  await page.waitForTimeout(4_000)
  await expect(page.locator('.song-head')).toContainText('Billy Joel')
})

test('a saved song is looked up in the background, and can go back to what was typed', async ({ page }) => {
  await page.goto('/#/add')
  await page.getByRole('textbox').fill('{title: Tiny Sun}\n{artist: Embers}\n{composer: Billy Joel}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  await button(page, 'Next').click()
  await button(page, 'Looks right').click()
  await expect(page.getByText("The song database didn't answer.")).toBeVisible()
  for (const name of ['Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.locator('.song-head')).toContainText('Billy Joel')
  // Another day, with the database in reach.
  await knowsTinySun(page)
  await page.reload()
  await expect(page.locator('.song-head')).toContainText('Kit Coal', { timeout: 10_000 })
  await expect(page.locator('.song-head')).toContainText('The Embers')
  await expect(page.getByText('changed the artist to The Embers and the composer to Kit Coal.')).toBeVisible()
  await button(page, 'Use what I typed').click()
  await expect(page.locator('.song-head')).toContainText('Billy Joel')
  await expect(page.getByText('We looked this song up')).toHaveCount(0)
  await page.reload()
  await page.waitForTimeout(4_500)
  await expect(page.locator('.song-head')).toContainText('Billy Joel')
})

test('a song that could not be looked up gets another try a minute later', async ({ page }) => {
  await page.clock.install()
  await page.goto('/#/add')
  await page.getByRole('textbox').fill('{title: Tiny Sun}\n{artist: Embers}\n{composer: Billy Joel}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  await button(page, 'Next').click()
  await button(page, 'Looks right').click()
  await page.clock.runFor(1_500)
  await expect(page.getByText("The song database didn't answer.")).toBeVisible()
  for (const name of ['Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.locator('.song-head')).toContainText('Billy Joel')
  const failed = page.waitForEvent('requestfailed', (r) => r.url().includes('musicbrainz'))
  await page.clock.runFor(3_100)
  await failed
  await knowsTinySun(page)
  await expect(async () => {
    await page.clock.runFor(10_000)
    await expect(page.locator('.song-head')).toContainText('Kit Coal', { timeout: 200 })
  }).toPass()
})

test('a song that was imported without a tempo asks for one until it is set, and nothing offers to import', async ({ page }) => {
  await page.goto('/#/add')
  await expect(page.locator('textarea')).toBeVisible()
  await expect(page.getByText(/import/i)).toHaveCount(0)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('chordingly')
        open.onsuccess = () => {
          const song = { rights: 'private', capo: 0, bpm: 90, beatsPerBar: 4, barsPerLine: 4, pickupBeats: 0, noTempo: true, sections: [{ name: 'Song', lines: [{ lyric: 'La la', chords: [{ name: 'G', at: 0 }] }] }] }
          const tx = open.result.transaction('songs', 'readwrite')
          for (const title of ['One', 'Two']) tx.objectStore('songs').put({ id: `my-${title}`, title, ...song }, `my-${title}`)
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
  )
  await page.goto('/#/songs/own')
  await page.reload()
  await expect(page.getByText('2 songs', { exact: true })).toBeVisible()
  await expect(page.getByText(/import/i)).toHaveCount(0)
  await page.goto('/#/song/my-One')
  const note = page.getByRole('region', { name: 'Tempo' })
  await expect(note).toContainText('This song has no tempo yet')
  await note.getByRole('link', { name: 'Set the tempo' }).click()
  await button(page, 'Faster').click()
  await button(page, 'Done editing').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One')
  await expect(note).toHaveCount(0)
  await page.goto('/#/song/my-Two')
  await note.getByRole('button', { name: '90 is right' }).click()
  await expect(note).toHaveCount(0)
  // The old address leads Home.
  await page.goto('/#/import')
  await expect(page.getByRole('link', { name: 'Add a Song' })).toBeVisible()
})

test('a song says how the guitar is tuned', async ({ page, isMobile }) => {
  await paste(page, 'Title: Mine\nTempo: 100\nTuning: 1/2 step down\n\nG      D\nSparks are')
  await button(page, 'Looks right').click()
  const tuning = page.getByLabel('Tuning')
  await expect(tuning).toHaveValue('half-down')
  await tuning.selectOption('Drop D (D A D G B E)')
  await button(page, 'Next').click()
  await button(page, 'Use this tempo').click()
  const tile = page.locator('.tuning')
  await expect(tile).toHaveText(/Drop D\s*D A D G B E$/)
  await button(page, 'Play Now').click()
  await expect(page.locator('.player-details')).toContainText('Drop D')
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'playing', { timeout: 8000 })
  // The shapes are for standard tuning, so say so.
  const chord = page.locator('[data-chord]').first()
  await (isMobile ? chord.tap() : chord.hover())
  await expect(page.getByTestId('chord-popup')).toContainText('In standard tuning')
  await page.goto('/#/song/amazing-grace')
  await expect(tile).toHaveText(/Standard\s*E A D G B E$/)
})
