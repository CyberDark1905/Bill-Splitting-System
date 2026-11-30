import { registerSW } from 'virtual:pwa-register'

/**
 * Keep installed copies up to date. Home-screen apps (especially on iPhone) are often resumed
 * rather than restarted, so they can keep running an old version for a long time. We check for
 * a new version whenever the app comes to the front (and every 30 minutes while open); with
 * registerType "autoUpdate" the page reloads itself as soon as the new version takes over.
 * Bills are saved on the phone, so a reload never loses data.
 */
export function setupUpdates(): void {
  if (!('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => undefined)
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      setInterval(check, 30 * 60 * 1000)
    },
  })
}
