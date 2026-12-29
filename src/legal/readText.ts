// Reads the few kinds of Markdown our own legal texts use, so they can be
// swapped for an approved text without touching the app.

export type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }

export function readText(markdown: string): Block[] {
  return markdown
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part): Block => {
      const lines = part.split('\n')
      if (part.startsWith('## ')) return { kind: 'heading', text: part.slice(3) }
      if (lines.every((line) => /^[-*] /.test(line))) return { kind: 'list', ordered: false, items: lines.map((line) => line.slice(2)) }
      if (lines.every((line) => /^\d+\. /.test(line))) {
        return { kind: 'list', ordered: true, items: lines.map((line) => line.replace(/^\d+\. /, '')) }
      }
      if (lines.length > 2 && lines.every((line) => line.startsWith('|'))) {
        const [head, , ...rows] = lines.map((line) => line.slice(1, -1).split('|').map((cell) => cell.trim()))
        return { kind: 'table', head: head!, rows }
      }
      return { kind: 'text', text: lines.join(' ') }
    })
}

export type Piece = { text: string; bold?: boolean; href?: string }

/** Bold words and links to our own pages. Anything else stays plain text. */
export function readPieces(text: string): Piece[] {
  return text
    .split(/(\*\*.+?\*\*|\[[^\]]+\]\(#\/[\w-]+\))/)
    .filter(Boolean)
    .map((piece) => {
      const link = piece.match(/^\[([^\]]+)\]\((#\/[\w-]+)\)$/)
      if (link) return { text: link[1]!, href: link[2]! }
      return piece.startsWith('**') && piece.endsWith('**') ? { text: piece.slice(2, -2), bold: true } : { text: piece }
    })
}
