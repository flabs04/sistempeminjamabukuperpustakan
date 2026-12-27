const MUTED_KEY = "scan-muted"

export function isScanMuted(): boolean {
  return typeof window !== "undefined" && window.localStorage.getItem(MUTED_KEY) === "1"
}

export function setScanMuted(muted: boolean): void {
  window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0")
}

let audio: AudioContext | undefined

/** A high beep for success, a low double beep for failure. Always pair it with something visible. */
export function scanFeedback(ok: boolean): void {
  if (isScanMuted()) {
    return
  }
  try {
    audio ??= new AudioContext()
    void audio.resume()
    for (const start of ok ? [0] : [0, 0.18]) {
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.frequency.value = ok ? 1200 : 300
      gain.gain.value = 0.08
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start(audio.currentTime + start)
      oscillator.stop(audio.currentTime + start + 0.12)
    }
  } catch {
    // Sound is a bonus; a browser that refuses it must not break the scan.
  }
}
