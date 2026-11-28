/**
 * crypto.randomUUID only exists on secure (https/localhost) pages, so fall back
 * for when the app is opened from a phone over the local network (http://192.168.x.x).
 */
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID()
    } catch {
      // fall through
    }
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}
