// Notion and others put many files in one zip. This reads the text files in it,
// with what the browser has for that, so nothing else is needed.

const MOST_FILES = 1000
export const MOST_BYTES = 20_000_000

export type Entry = { name: string; bytes: Uint8Array<ArrayBuffer> }

export const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5)

/** The files that `wanted` says yes to. Throws when it makes no sense. */
export async function unzip(bytes: Uint8Array<ArrayBuffer>, wanted: (name: string) => boolean): Promise<Entry[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // The list of files is at the end, before a comment of any length.
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('Not a zip')
  const count = Math.min(view.getUint16(end + 10, true), MOST_FILES)
  let at = view.getUint32(end + 16, true)
  const found: Entry[] = []
  let room = MOST_BYTES
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('Broken zip')
    const method = view.getUint16(at + 10, true)
    const packed = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const start = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength))
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(name) || !wanted(name)) continue
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true)
    const data = bytes.subarray(from, from + packed)
    if (method !== 0 && method !== 8) continue
    const whole = method === 0 ? data.slice() : await inflate(data, room)
    room -= whole.length
    if (room < 0) throw new Error('Too large')
    found.push({ name, bytes: whole })
  }
  return found
}

/** Stops when there is more in it than there is room for. */
async function inflate(data: Uint8Array<ArrayBuffer>, room: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > room) {
      await reader.cancel()
      throw new Error('Too large')
    }
    parts.push(value)
  }
  const whole = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    whole.set(part, at)
    at += part.length
  }
  return whole
}
