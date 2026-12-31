import type { ReactNode } from 'react'
import { LEGAL, LEGAL_READY, showLegal, type LegalPage } from '../legal/legal'
import { readPieces, readText, type Block } from '../legal/readText'
import { StepPage } from './AddSong'
import { address } from './useRoute'

const Words = ({ text }: { text: string }) =>
  readPieces(text).map(({ text, bold, href }, i) => (href ? <a key={i} href={href}>{text}</a> : bold ? <b key={i}>{text}</b> : text))

function Part({ block }: { block: Block }): ReactNode {
  if (block.kind === 'heading') return <h2 className="heading">{block.text}</h2>
  if (block.kind === 'text') {
    return (
      <p>
        <Words text={block.text} />
      </p>
    )
  }
  if (block.kind === 'list') {
    const List = block.ordered ? 'ol' : 'ul'
    return (
      <List className="reasons">
        {block.items.map((item, i) => (
          <li key={i}>
            <Words text={item} />
          </li>
        ))}
      </List>
    )
  }
  // A card for each row, as three columns don't fit on a phone.
  return (
    <ul className="legal-rows">
      {block.rows.map(([first = '', ...rest], i) => (
        <li key={i}>
          <h3 className="label">
            {i === 0 && <span className="visually-hidden">{block.head[0]}: </span>}
            <Words text={first} />
          </h3>
          {rest.map((cell, c) => (
            <p key={c}>
              <span className="muted">{block.head[c + 1]}:</span> <Words text={cell} />
            </p>
          ))}
        </li>
      ))}
    </ul>
  )
}

export function LegalText({ page }: { page: LegalPage }) {
  const { title, text } = LEGAL[page]
  return (
    <StepPage title={title} intro={LEGAL_READY ? '' : "This is a draft for a lawyer to check. It isn't in force yet."}>
      <div className="legal body">
        {readText(text).map((block, i) => (
          <Part key={i} block={block} />
        ))}
      </div>
    </StepPage>
  )
}

const TermsLink = () => <a href={address({ screen: 'terms' })}>terms of use</a>

/** At the bottom of Home. */
export function LegalLinks() {
  return (
    <p>
      {/* Pages of their own, outside the app, so that searches find them. */}
      <a href="/about">About</a> · <a href="/artists">For artists</a> · <a href="/faq">Questions</a>
      {showLegal && (
        <>
          {' '}
          · <a href={address({ screen: 'terms' })}>Terms of use</a> ·{' '}
          <a href={address({ screen: 'privacy' })}>Privacy policy</a>
        </>
      )}
    </p>
  )
}

/** Next to the button that makes an account. */
export function AgreeBySigningIn() {
  if (!showLegal) return null
  return (
    <p className="body muted agree">
      By continuing, you agree to our <a href={address({ screen: 'terms' })}>Terms of Use</a> and{' '}
      <a href={address({ screen: 'privacy' })}>Privacy Policy</a>.
    </p>
  )
}

/** Next to the promises a writer makes. */
export function MoreInTerms() {
  if (!showLegal) return null
  return (
    <p className="body muted">
      Our <TermsLink /> say more about this.
    </p>
  )
}
