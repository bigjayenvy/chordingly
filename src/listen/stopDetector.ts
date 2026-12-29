// Works out from loudness alone whether the player has stopped. It would
// rather miss a stop than pause a song that is still going.

/** How far playing must stand out from the background, in decibels. */
const CLEARLY_PLAYING = 10
/** How long we must have heard playing before a silence can mean anything. */
const HEARD_FOR = 3000
/** A silence can hold a cough or a knock, but not more sound than this. */
const SHORT_NOISE = 500
const NOISE_IN_SILENCE = 0.15
const SHORTEST_QUIET = 3500
const QUIET_BARS = 2
/** The background may creep up this fast, in decibels a millisecond, as when the wind rises. */
const FLOOR_RISE = 0.05 / 1000

export class StopDetector {
  /** The background, and how loud the playing usually is. */
  #floor?: number
  #playing?: number
  #smooth?: number
  #heard = 0
  #last?: number
  #quietSince?: number
  #noise = 0
  readonly #wait: number

  constructor(barMs: number) {
    this.#wait = Math.max(SHORTEST_QUIET, QUIET_BARS * barMs)
  }

  /**
   * Takes the loudness now, in decibels, and a time in milliseconds. While
   * counting in, nobody plays, so it learns the background. Returns the time
   * the playing stopped, once that is clear.
   */
  hear(level: number, time: number, countingIn: boolean): number | undefined {
    const passed = Math.min(200, time - (this.#last ?? time))
    this.#last = time
    // Quick to rise with a strum, slower to fall between two.
    const before = this.#smooth ?? level
    const smooth = before + (level - before) * (1 - Math.exp(-passed / (level > before ? 30 : 250)))
    this.#smooth = smooth
    this.#floor = Math.min((this.#floor ?? smooth) + FLOOR_RISE * passed, smooth)
    if (countingIn) return undefined

    let playing = (this.#playing ??= smooth)
    // It sits between the background and the playing.
    const line = this.#floor + Math.max(6, (playing - this.#floor) * 0.4)
    const loud = smooth > line
    if (loud || smooth > playing - CLEARLY_PLAYING) {
      playing += (smooth - playing) * (1 - Math.exp(-passed / 4000))
      this.#playing = playing
      this.#heard += passed
    }
    // Someone who strums through the countdown leaves us without a background.
    // The first real silence gives us one.
    if (playing - this.#floor < CLEARLY_PLAYING) return void (this.#quietSince = undefined)

    if (!loud && this.#quietSince === undefined) {
      this.#quietSince = time
      this.#noise = 0
    }
    if (this.#quietSince === undefined) return undefined
    const quiet = time - this.#quietSince
    if (loud) this.#noise += passed
    if (this.#noise > Math.max(SHORT_NOISE, quiet * NOISE_IN_SILENCE)) return void (this.#quietSince = undefined)
    return this.#heard >= HEARD_FOR && quiet >= this.#wait && !loud ? this.#quietSince : undefined
  }
}
