/** PWA install prompt and live offline-readiness diagnostics. */
export function useInstall() {
  const deferred = useState<any>('lichhoc-install-evt', () => null)
  const standalone = useState<boolean>('lichhoc-standalone', () => false)
  const ios = useState<boolean>('lichhoc-ios', () => false)
  const online = useState<boolean>('lichhoc-online', () => true)
  const offlineReady = useState<boolean>('lichhoc-offline-ready', () => false)
  const serviceWorkerSupported = useState<boolean>('lichhoc-sw-supported', () => false)

  function init() {
    standalone.value = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
    ios.value = /iphone|ipad|ipod/i.test(navigator.userAgent)
    online.value = navigator.onLine
    window.addEventListener('online', () => { online.value = true })
    window.addEventListener('offline', () => { online.value = false })

    serviceWorkerSupported.value = 'serviceWorker' in navigator
    if (serviceWorkerSupported.value) {
      // Activated means the Workbox install/precache phase has completed successfully.
      const checkRegistration = async () => {
        try {
          const registration = await navigator.serviceWorker.getRegistration()
          offlineReady.value = !!registration?.active
        } catch {
          offlineReady.value = false
        }
      }
      void checkRegistration()
      void navigator.serviceWorker.ready.then((registration) => {
        offlineReady.value = !!registration.active
      }).catch(() => {
        offlineReady.value = false
      })
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        offlineReady.value = true
      })
    } else {
      offlineReady.value = false
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      deferred.value = e
    })
    window.addEventListener('appinstalled', () => {
      deferred.value = null
      standalone.value = true
    })
  }

  async function install(): Promise<boolean> {
    const e = deferred.value
    if (!e) return false
    e.prompt()
    const r = await e.userChoice
    deferred.value = null
    return r?.outcome === 'accepted'
  }

  return { standalone, ios, online, offlineReady, serviceWorkerSupported, canInstall: computed(() => !!deferred.value), init, install }
}
