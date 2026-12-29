import { expect, found, test, type Page } from './test'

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
  await button(page, 'Play').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('line-now')).toContainText('climbing')
  await page.goBack()
  // The steps are gone from the back button.
  await page.goBack()
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText('My Campfire Song')

  await page.reload()
  await page.getByRole('searchbox').fill('campfire')
  await found(page).click()
  await button(page, 'Play').click()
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
  await expect(page.locator('.segment', { has: button(page, 'GM7') })).toContainText('e')
  await button(page, 'Remove').click()
  await expect(button(page, 'GM7')).toHaveCount(0)

  await page.getByText('coal').click()
  await page.getByRole('radio', { name: 'Section' }).check()
  await expect(page.getByRole('heading', { name: 'Every coal a tiny sun' })).toBeVisible()
  await page.getByRole('radio', { name: 'Lyrics' }).check()
  await button(page, 'Remove').click()
  await expect(page.getByText('coal')).toHaveCount(0)

  // Going back and on again keeps the fixes, as the text is the same.
  await page.goBack()
  await button(page, 'Next').click()
  await expect(page.getByText('coal')).toHaveCount(0)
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
  // A reload loses the draft, so start again.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Add a song' })).toBeVisible()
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
  await button(page, 'Play').click()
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
  await expect(button(page, 'Play')).toBeVisible()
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
  await button(page, 'Play').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('section')).toHaveText('Intro')
  await page.goBack()
  await button(page, 'Back').click()

  await paste(page, 'Tuning: standard\nSparks are\nto the sky\n\n[Verse]\nG\nclimbing')
  await button(page, 'Keep').click()
  await expect(page.getByText("so we won't play them")).toHaveCount(0)
  await expect(page.getByText('Sparks')).toBeVisible()

  await page.goBack()
  await page.getByRole('textbox').fill('Tuning: standard\nCapo here\nBy me\n\n[Verse]\nG\nclimbing')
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
  await button(page, 'Play').click()
  await expect(page.getByTestId('section')).toHaveText('Intro')
})

test('a line can be made longer or shorter', async ({ page }) => {
  await paste(page, '[Intro]\nG D Em D Dsus D\n[Verse]\nG D\nSparks are\nEm C\nclimbing')
  await button(page, 'Em').first().click()
  // Six chords, where a sung line has two, so it starts with twice the time.
  await expect(page.getByText('8 bars', { exact: true })).toBeVisible()
  await button(page, 'Shorter').click()
  await expect(page.getByText('7 bars', { exact: true })).toBeVisible()
  await button(page, 'Done').click()
  await page.locator('.check-line').nth(1).click()
  await expect(page.getByText('4 bars', { exact: true })).toBeVisible()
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
        : { recordings: [{ id: 'a', title: 'Tiny Sun', length: 30_000 }] }
    return route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } })
  })
  await paste(page)
  await button(page, 'Looks right').click()
  await expect(page.getByPlaceholder('Artist or band name who originally played this song')).toBeVisible()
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
  await expect(page.getByText("We couldn't look this song up.")).toBeVisible()
  await button(page, 'Try again').click()
  await expect.poll(() => asked).toBe(2)
  await expect(page.getByText("We couldn't look this song up.")).toBeVisible()
  await expect(page.getByLabel('Composed by')).toHaveValue('')
})

test('a song pasted with stars around its chords plays chords and words as one line', async ({ page }) => {
  await paste(page, 'Lanterns\n\n**[Chorus]**\n***E G#m7***\nLanterns drifting over the quiet water\n***C#m7 Bsus4 A***\nNobody hurries tonight')
  await expect(page.getByText('*')).toHaveCount(0)
  await expect(page.locator('.check-line')).toHaveCount(2)
  for (const name of ['Looks right', 'Next']) await button(page, name).click()
  await tapTempo(page)
  await button(page, 'Use this tempo').click()
  await button(page, 'Play').click()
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
    await expect(page.locator('.rows dd').first()).toHaveText(key)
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

test('a section can have its own speed, in the player and after an edit', async ({ page }) => {
  await page.clock.install()
  await page.goto('/#/add')
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 120}\n[Intro]\n[G]Hum [D]along\n[Verse 1]\n[G]Sparks are [D]climbing\n[Chorus]\n[C]Sing\n[Verse 2]\n[G]Home\n[Chorus]\n[C]Sing')
  for (const name of ['Next', 'Looks right', 'Next']) await button(page, name).click()
  await page.getByText('Different speeds for sections').click()
  const speed = (name: string) => page.getByRole('textbox', { name: `${name} in BPM` })
  await expect(page.getByText('2 times')).toBeVisible()
  await expect(speed('Verse 1')).toHaveAttribute('placeholder', '120')
  await speed('Intro').fill('60')
  await speed('Chorus').fill('90')
  await speed('Chorus').press('Enter')
  await button(page, 'Use this tempo').click()
  await expect(page.getByText('120 BPM, Intro 60, Chorus 90')).toBeVisible()

  await button(page, 'Play').click()
  const details = page.locator('.player-details')
  const pass = async (ms: number) => {
    await page.clock.fastForward(ms)
    await page.clock.runFor(50)
  }
  await expect(async () => {
    await page.clock.runFor(50)
    await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in', { timeout: 100 })
  }).toPass()
  await expect(details).toContainText('60 BPM')
  // Four bars of four at 60 is 16 seconds, and at 120 it is 8.
  await pass(4_000 + 15_000)
  await expect(page.getByTestId('section')).toHaveText('Intro')
  await pass(1_500)
  await expect(page.getByTestId('section')).toHaveText('Verse 1')
  await expect(details).toContainText('120 BPM')
  await pass(8_000)
  await expect(page.getByTestId('section')).toHaveText('Chorus')
  await expect(details).toContainText('90 BPM')

  // Half as fast here makes the whole song half as fast.
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await page.getByRole('textbox', { name: 'Speed in BPM' }).fill('45')
  await page.keyboard.press('Enter')
  await page.clock.runFor(50)
  await button(page, 'Stop').click()
  await expect(page.getByText('60 BPM, Intro 30, Chorus 45')).toBeVisible()
  await button(page, 'Edit song').click()
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Tempo' }).click()
  await expect(speed('Intro')).toHaveValue('30')
  await speed('Intro').fill('')
  await speed('Intro').press('Enter')
  await button(page, 'Done editing').click()
  await expect(page.getByText('60 BPM, Chorus 45')).toBeVisible()
})

test('a speed set while playing becomes the song\'s own, without stopping it', async ({ page }) => {
  await page.clock.install()
  await addSong(page)
  await button(page, 'Play').click()
  const player = page.locator('.player')
  await expect(async () => {
    await page.clock.runFor(50)
    await expect(player).toHaveAttribute('data-status', 'count-in', { timeout: 100 })
  }).toPass()
  await page.clock.runFor(5_000)
  await expect(player).toHaveAttribute('data-status', 'playing')
  const menu = button(page, 'Menu')
  if (await menu.isVisible()) await menu.click()
  else await page.mouse.move(200, 200)
  await page.getByRole('textbox', { name: 'Speed in BPM' }).fill('72')
  await page.keyboard.press('Enter')
  await page.clock.runFor(100)
  await expect(player).toHaveAttribute('data-status', 'playing')
  await expect(page.locator('.player-details')).toContainText('72 BPM')

  const stored = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open('chordingly')
          open.onsuccess = () => {
            const read = open.result.transaction('songs').objectStore('songs').getAll()
            read.onsuccess = () => {
              open.result.close()
              resolve(read.result[0].bpm)
            }
          }
        }),
    )
  await expect.poll(stored).toBe(72)
  await page.goBack()
  await expect(page.getByText('72 BPM')).toBeVisible()
  await page.reload()
  await expect(page.getByText('72 BPM')).toBeVisible()
  await button(page, 'Edit song').click()
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Tempo' }).click()
  await expect(page.locator('.tap-circle')).toContainText('72')
})

test('words, sections and new lines can be typed, and a line can be duplicated', async ({ page }) => {
  await addSong(page)
  await button(page, 'Edit song').click()
  const line = page.locator('.check-line')
  // Beside the chords, which open on their own.
  const words = () => page.getByText('climbing').click()
  await words()
  await page.getByRole('textbox', { name: 'Words' }).fill('Small sparks are climbing')
  await expect(page.locator('.segment', { has: button(page, 'D') })).toContainText('climbing')
  await button(page, 'Duplicate').click()
  await button(page, 'Done').click()
  await expect(line).toHaveCount(2)

  await line.last().getByText('Small').click()
  await button(page, 'Add New Line').click()
  await expect(page.getByRole('textbox', { name: 'Words' })).toBeFocused()
  await page.keyboard.type('Go on')
  await page.keyboard.press('Home')
  await button(page, 'Add a chord at the cursor').click()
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
  await button(page, 'Play').click()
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
