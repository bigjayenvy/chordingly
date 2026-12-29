import { test as base } from '@playwright/test'

export { expect, type Page } from '@playwright/test'

/** Tests never reach the real music databases. One that needs them fakes the answers. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/brainz\.org|getsong\.co/, (route) => route.abort())
    await use(context)
  },
})
