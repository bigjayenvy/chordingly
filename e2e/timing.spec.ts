import { expect, test } from '@playwright/test'

test('keeps time in the browser', async ({ page }) => {
  await page.clock.install({ time: 0 })
  await page.goto('/')
  const timing = page.getByTestId('timing')
  const line = page.getByTestId('line-now')
  await expect(line).toHaveText('Sparks are climbing to the sky')
  await page.clock.pauseAt(10_000)

  await timing.getByRole('button', { name: 'Play' }).click()
  await page.clock.runFor(100)
  await expect(timing).toContainText('Count-in')

  // At 92 BPM the count-in takes 2.6 seconds and each line 10.4.
  await page.clock.runFor(2_600)
  await expect(timing).toContainText('Playing')
  await page.clock.fastForward(10_200)
  await expect(line).toHaveText('Sparks are climbing to the sky')
  await page.clock.runFor(250)
  await expect(line).toHaveText('Every coal a tiny sun')

  await timing.getByRole('button', { name: 'Pause' }).click()
  await page.clock.fastForward(30_000)
  await expect(timing).toContainText('Paused')
  await expect(line).toHaveText('Every coal a tiny sun')

  await timing.getByRole('button', { name: 'Faster' }).click()
  await page.clock.runFor(50)
  await expect(timing).toContainText('94 BPM')
})
