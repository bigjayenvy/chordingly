import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { recentSongs, expect, found, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

const ready = (page: Page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve))
  })

test('after one visit, library and saved songs open and play offline', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Add a Song' }).click()
  await page.getByRole('textbox').fill('{title: Mine}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  await button(page, 'Next').click()
  await button(page, 'Looks right').click()
  await button(page, 'Next').click()
  await button(page, 'Use this tempo').click()
  await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible()
  await ready(page)

  await context.setOffline(true)
  await page.close()
  // A new tab, as if the app were opened again in aeroplane mode.
  const again = await context.newPage()
  const failed: string[] = []
  // The list of songs by players can't be reached, which is fine.
  again.on('requestfailed', (r) => r.url().endsWith(':8787/songs') || failed.push(r.url()))
  for (const name of ['Amazing Grace', 'Mine']) {
    await again.goto('/')
    await expect(again.getByRole('img', { name: 'Chordingly' })).toBeVisible()
    await again.getByRole('searchbox').fill(name)
    await found(again).first().click()
    await button(again, 'Play Now').click()
    await expect(again.locator('.player')).toHaveAttribute('data-status', 'count-in')
  }
  // Every font, including the one only Sheet View uses, comes from the device.
  const fonts = await again.evaluate(async () => {
    const all = [...document.fonts]
    await Promise.all(all.map((font) => font.load()))
    return all.map((font) => font.status)
  })
  expect(fonts).toEqual(['loaded', 'loaded', 'loaded'])
  expect(failed).toEqual([])
})

test('only the app itself is kept for offline, never a song that was added', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  const kept = await page.evaluate(async () => {
    const names = await caches.keys()
    const urls = await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))
    return urls.flat().map((url) => new URL(url).pathname)
  })
  expect(kept).toContain('/')
  for (const path of kept)
    expect(path).toMatch(/^\/$|^\/assets\/|^\/(favicon\.svg|icon-\d+\.png|apple-touch-icon\.png|manifest\.webmanifest)$/)
})

test('a new version never interrupts a song, and shows on the next visit to Home', async ({ page }) => {
  // Our own copy of the site, so a new version can come out during the test.
  let version = ''
  const types: Record<string, string> = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' }
  const server = createServer(async (request, response) => {
    const path = request.url === '/' ? '/index.html' : request.url!
    let body: Buffer | string = await readFile(`dist${path}`)
    if (path === '/sw.js' && version) body = String(body).replace(/'[0-9a-f]{12}'/, `'${version}'`)
    if (path === '/index.html' && version) body = String(body).replace('<html', `<html data-version="${version}"`)
    response.setHeader('content-type', types[path.split('.').pop()!] ?? (path === '/index.html' ? 'text/html' : ''))
    response.end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve))
  const site = `http://localhost:${(server.address() as AddressInfo).port}/`
  const html = page.locator('html')
  try {
    await page.goto(site)
    await ready(page)
    // No reload: a tab can stay open from its very first visit.
    await page.waitForFunction(() => navigator.serviceWorker.controller)
    await page.goto(`${site}#/play/tiny-sun`)
    await expect(page.locator('.player')).toBeVisible()
    version = 'v2'
    await page.evaluate(async () => {
      const changed = new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve))
      await (await navigator.serviceWorker.ready).update()
      await changed
    })
    // The open page was not reloaded, and can still get its own files.
    await expect(html).not.toHaveAttribute('data-version')
    expect(await page.evaluate(async () => (await caches.keys()).length)).toBe(2)
    await page.evaluate(() => (location.hash = '#/'))
    await expect(html).toHaveAttribute('data-version', 'v2')
    await expect(page.getByRole('searchbox')).toBeVisible()
  } finally {
    server.closeAllConnections()
    server.close()
  }
})

test('a stuck old version can be thrown away, and the songs stay', async ({ page }) => {
  await page.goto('/#/add')
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible()
  await ready(page)
  // An old copy that would otherwise be shown for ever.
  await page.evaluate(async () => {
    for (const name of await caches.keys()) await (await caches.open(name)).put('/', new Response('<h1>Old</h1>', { headers: { 'content-type': 'text/html' } }))
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Old' })).toBeVisible()
  await page.goto('/update.html')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(await recentSongs(page)).toContainText('Mine')
  await ready(page)
  expect(await page.evaluate(async () => (await caches.match('/update.html')) === undefined)).toBe(true)
})

test('a file that is missing for a moment does not leave the page empty', async ({ page }) => {
  let missing = 2
  await page.route('**/assets/index-*.js', (route) => (missing-- > 0 ? route.fulfill({ status: 404 }) : route.continue()))
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeVisible({ timeout: 10_000 })
  expect(await page.evaluate(() => sessionStorage.getItem('load-tries'))).toBeNull()
})

test('can be installed', async ({ page }) => {
  await page.goto('/')
  const href = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = await (await page.request.get(href!)).json()
  expect(manifest).toMatchObject({ name: 'Chordingly', start_url: '/', display: 'standalone' })
  const icons = [...manifest.icons.map((icon: { src: string }) => icon.src), '/apple-touch-icon.png']
  for (const src of icons) {
    const response = await page.request.get(src)
    expect(response.headers()['content-type']).toBe('image/png')
  }
})

test.describe('keeping the screen on', () => {
  const held = (page: Page) => page.evaluate(() => (window as unknown as { held: number }).held)

  test('while playing, again when the tab returns, and not while paused', async ({ page }) => {
    await page.addInitScript(() => {
      const state = window as unknown as { held: number; hide: (hidden: boolean) => void }
      state.held = 0
      let locks: { released: boolean }[] = []
      Object.defineProperty(navigator, 'wakeLock', {
        value: {
          request: async () => {
            const lock = {
              released: false,
              release: async () => {
                if (!lock.released) state.held--
                lock.released = true
              },
            }
            state.held++
            locks.push(lock)
            return lock
          },
        },
      })
      // As a browser does: hiding the tab lets go of the lock.
      state.hide = (hidden) => {
        Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true })
        if (hidden) {
          for (const lock of locks) if (!lock.released) state.held--, (lock.released = true)
          locks = []
        }
        document.dispatchEvent(new Event('visibilitychange'))
      }
    })
    await page.goto('/')
    await page.getByRole('link', { name: 'Try the demo' }).click()
    await expect.poll(() => held(page)).toBe(1)
    const hide = (hidden: boolean) =>
      page.evaluate((h) => (window as unknown as { hide: (hidden: boolean) => void }).hide(h), hidden)
    await hide(true)
    expect(await held(page)).toBe(0)
    await hide(false)
    await expect.poll(() => held(page)).toBe(1)
    await page.keyboard.press('PageDown')
    await expect.poll(() => held(page)).toBe(0)
    await page.keyboard.press('PageDown')
    await expect.poll(() => held(page)).toBe(1)
    await page.goBack()
    await expect.poll(() => held(page)).toBe(0)
  })

  test('plays on quietly when the browser refuses', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'wakeLock', { value: { request: () => Promise.reject(new Error('no')) } }),
    )
    await page.goto('/')
    await page.getByRole('link', { name: 'Try the demo' }).click()
    await expect(page.locator('.player')).toHaveAttribute('data-status', 'playing')
    expect(errors).toEqual([])
  })
})
