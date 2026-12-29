/** Whether this browser can listen at all. */
export const canListen = () => Boolean(globalThis.navigator?.mediaDevices?.getUserMedia) && 'AudioContext' in globalThis

const EVERY = 50

// Whatever tidies up speech also removes guitars.
const PLAIN = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

/** Asks for the microphone and lets go of it again. Throws when it's refused. */
export async function askForMicrophone() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: PLAIN })
  for (const track of stream.getTracks()) track.stop()
}

/**
 * Reports how loud it is, in decibels, twenty times a second. The sound itself
 * goes no further than this function: it is not recorded, kept or sent.
 * Returns a way to stop, which also turns the microphone off.
 */
export function listen(onLevel: (level: number) => void, onFail: () => void): () => void {
  let stopped = false
  let stop = () => {}
  void (async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: PLAIN })
    const context = new AudioContext()
    let timer = 0
    stop = () => {
      clearInterval(timer)
      for (const track of stream.getTracks()) track.stop()
      void context.close().catch(() => {})
    }
    if (stopped) return stop()
    void context.resume()
    // Takes out most of the wind below, and the hiss above.
    const low = new BiquadFilterNode(context, { type: 'highpass', frequency: 120 })
    const high = new BiquadFilterNode(context, { type: 'lowpass', frequency: 4000 })
    const meter = new AnalyserNode(context, { fftSize: 2048 })
    context.createMediaStreamSource(stream).connect(low).connect(high).connect(meter)
    const samples = new Float32Array(meter.fftSize)
    timer = window.setInterval(() => {
      if (context.state !== 'running') return
      meter.getFloatTimeDomainData(samples)
      let sum = 0
      for (const sample of samples) sum += sample * sample
      onLevel(10 * Math.log10(sum / samples.length + 1e-9))
    }, EVERY)
    stream.getTracks()[0]!.onended = () => !stopped && onFail()
  })().catch(() => !stopped && onFail())
  return () => {
    stopped = true
    stop()
  }
}
