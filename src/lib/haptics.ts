/** A short buzz so a press is felt as well as seen (U8). No-op where vibration isn't supported (iOS). */
export function buzz(ms = 30): void {
  try {
    navigator.vibrate?.(ms)
  } catch {
    // some browsers throw when called without a recent user gesture
  }
}
