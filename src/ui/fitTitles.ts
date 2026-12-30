// Titles stay on one line. One that is too wide gets smaller until it fits, and
// only what is longer than that ends in an ellipsis. See .title in app.css.

const TITLES = '.title, .heading'
/** Smaller than this is no title any more. In pixels, by the size it starts at. */
const smallest = (size: number) => Math.max(15, size * 0.55)

function fit(title: HTMLElement) {
  title.style.removeProperty('font-size')
  const room = title.clientWidth
  if (!room || title.scrollWidth <= room) return
  const size = parseFloat(getComputedStyle(title).fontSize)
  // Widths are rounded, so leave a hair.
  let next = Math.max(smallest(size), Math.floor(((size * (room - 1)) / title.scrollWidth) * 10) / 10)
  title.style.fontSize = `${next}px`
  // An icon beside it doesn't get smaller, so it may take another step or two.
  while (title.scrollWidth > room && next > smallest(size)) {
    next = Math.max(smallest(size), next - 0.5)
    title.style.fontSize = `${next}px`
  }
}

/** Fits every title there is, and each one that comes or changes. */
export function fitTitles() {
  const widths = new WeakMap<Element, number>()
  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const title = target as HTMLElement
      // Getting smaller changes its height, which is no reason to look again.
      if (widths.get(title) === title.clientWidth) continue
      widths.set(title, title.clientWidth)
      fit(title)
    }
  })
  const add = (node: Node) => {
    if (!(node instanceof Element)) return
    for (const title of [node, ...node.querySelectorAll(TITLES)]) if (title.matches(TITLES)) sizes.observe(title)
  }
  new MutationObserver((changes) => {
    for (const { type, target, addedNodes } of changes) {
      if (type === 'childList') addedNodes.forEach(add)
      const title = (target instanceof Element ? target : target.parentElement)?.closest<HTMLElement>(TITLES)
      if (title) fit(title)
    }
  }).observe(document.body, { childList: true, characterData: true, subtree: true })
  add(document.body)
  // The first ones may be drawn before the fonts are there.
  void document.fonts.ready.then(() => document.querySelectorAll<HTMLElement>(TITLES).forEach(fit))
}
