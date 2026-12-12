export type SttErrorKind = 'network' | 'too_long' | 'too_short' | 'auth' | 'server'

export class SttError extends Error {
  constructor(public kind: SttErrorKind) {
    super(`speech-to-text ${kind}`)
  }
  static fromStatus(s: number): SttError {
    return new SttError(s === 400 ? 'too_long' : s === 403 ? 'auth' : 'server')
  }
}
