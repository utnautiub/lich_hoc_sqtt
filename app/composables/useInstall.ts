/** PWA install prompt, offline-cache preparation button and readiness diagnostics. */
export function useInstall() {
  const deferred = useState<any>('lichhoc-install-evt', () => null)
  const standalone = useState<boolean>('lichhoc-standalone', () => false)
  const ios = useState<boolean>('lichhoc-ios', () => false)
  const online = useState<boolean>('lichhoc-online', () => true)
  const offlineReady = useState<boolean>('lichhoc-offline-ready', () => false)
  const serviceWorkerSupported = useState<boolean>('lichhoc-sw-supported', () => false)
  const cacheBusy = useState<boolean>('lichhoc-cache-busy', () => false)
  const cacheProgress = useState<number>('lichhoc-cache-progress', () => 0)
  const cacheMessage = useState<string>('lichhoc-cache-message', () => '')
  const cacheSucceeded = useState<boolean>('lichhoc-cache-success', () => false)
  const cachedAssetCount = useState<number>('lichhoc-cache-asset-count', () => 0)

  type CacheStats = { entries: number; hasShell: boolean }

  async function inspectOfflineCache(): Promise<CacheStats> {
    if (typeof window === 'undefined' || !('caches' in window)) return { entries: 0, hasShell: false }
    const names = (await caches.keys()).filter((name) => /precache/i.test(name))
    let entries = 0
    let hasShell = false
    for (const name of names) {
      const cache = await caches.open(name)
      const requests = await cache.keys()
      entries += requests.length
      if (requests.some((request) => {
        try {
          const url = new URL(request.url)
          return url.origin === location.origin && (url.pathname.endsWith('/index.html') || url.pathname === '/')
        } catch {
          return false
        }
      })) hasShell = true
    }
    return { entries, hasShell }
  }

  async function refreshOfflineStatus() {
    if (typeof window === 'undefined') return
    online.value = navigator.onLine
    serviceWorkerSupported.value = 'serviceWorker' in navigator
    if (!serviceWorkerSupported.value || !('caches' in window)) {
      offlineReady.value = false
      cachedAssetCount.value = 0
      return
    }
    try {
      const [registration, stats] = await Promise.all([
        navigator.serviceWorker.getRegistration('/'),
        inspectOfflineCache(),
      ])
      cachedAssetCount.value = stats.entries
      offlineReady.value = !!registration?.active && !!navigator.serviceWorker.controller && stats.hasShell && stats.entries > 0
    } catch {
      offlineReady.value = false
    }
  }

  function waitForActiveWorker(registration: ServiceWorkerRegistration, timeoutMs = 45_000): Promise<void> {
    return new Promise((resolve, reject) => {
      const start = Date.now()
      const timer = window.setInterval(() => {
        const worker = registration.installing
        if (!worker && !registration.waiting && registration.active?.state === 'activated') {
          window.clearInterval(timer)
          resolve()
          return
        }
        if (worker?.state === 'redundant' && !registration.active) {
          window.clearInterval(timer)
          reject(new Error('Service Worker không kích hoạt được. Hãy tải lại trang khi có mạng.'))
          return
        }
        if (Date.now() - start > timeoutMs) {
          window.clearInterval(timer)
          reject(new Error('Chờ Service Worker quá lâu. Hãy kiểm tra kết nối và thử lại.'))
        }
      }, 150)
    })
  }

  function waitForController(timeoutMs = 8_000): Promise<void> {
    if (navigator.serviceWorker.controller) return Promise.resolve()
    return new Promise((resolve) => {
      let done = false
      let timer = 0
      const finish = () => {
        if (done) return
        done = true
        window.clearTimeout(timer)
        navigator.serviceWorker.removeEventListener('controllerchange', finish)
        resolve()
      }
      timer = window.setTimeout(finish, timeoutMs)
      navigator.serviceWorker.addEventListener('controllerchange', finish)
    })
  }

  /** Register/update the production worker and verify that its precache contains the app shell. */
  async function prepareOffline(): Promise<boolean> {
    if (typeof window === 'undefined') return false
    if (cacheBusy.value) return false

    cacheBusy.value = true
    cacheProgress.value = 4
    cacheSucceeded.value = false
    cacheMessage.value = 'Đang kiểm tra khả năng lưu offline…'

    try {
      if (!('serviceWorker' in navigator) || !('caches' in window)) {
        throw new Error('Trình duyệt này không hỗ trợ Service Worker/Cache Storage. Hãy dùng Chrome, Edge hoặc Safari mới qua HTTPS.')
      }
      if (!window.isSecureContext && !['localhost', '127.0.0.1'].includes(location.hostname)) {
        throw new Error('Cache offline cần HTTPS hoặc localhost. Hãy mở ứng dụng qua địa chỉ bảo mật.')
      }

      const currentStats = await inspectOfflineCache()
      if (!navigator.onLine) {
        if (currentStats.hasShell && currentStats.entries > 0) {
          const registration = await navigator.serviceWorker.getRegistration('/')
          offlineReady.value = !!registration?.active && !!navigator.serviceWorker.controller
          cachedAssetCount.value = currentStats.entries
          cacheProgress.value = 100
          cacheSucceeded.value = true
          cacheMessage.value = `Đã có ${currentStats.entries} tài nguyên trong cache. Đang ngoại tuyến nên không thể tải thêm phiên bản mới.`
          return offlineReady.value
        }
        throw new Error('Bạn đang mất mạng và ứng dụng chưa có cache đầy đủ. Kết nối mạng một lần rồi bấm nút này để chuẩn bị offline.')
      }

      cacheProgress.value = 15
      cacheMessage.value = 'Đang đăng ký Service Worker của bản production…'
      let registration = await navigator.serviceWorker.getRegistration('/')
      if (!registration) {
        try {
          registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
        } catch (error) {
          const detail = error instanceof Error ? ` Chi tiết: ${error.message}` : ''
          throw new Error(`Không đăng ký được Service Worker. Hãy chạy npm run generate rồi mở bản production qua HTTPS/localhost; npm run dev không bật Service Worker.${detail}`)
        }
      }
      await waitForActiveWorker(registration)

      cacheProgress.value = 48
      cacheMessage.value = 'Đang kiểm tra/cập nhật bộ nhớ ứng dụng…'
      // If there is already a working cache but an update check fails due to a transient connection,
      // keep the existing offline copy and report it below. A missing shell is never treated as success.
      let updateError = ''
      try {
        await registration.update()
        if (registration.installing) await waitForActiveWorker(registration)
      } catch (error) {
        updateError = error instanceof Error ? error.message : 'Không kiểm tra được bản cập nhật.'
      }

      cacheProgress.value = 72
      cacheMessage.value = 'Đang xác minh trang chính và tài nguyên đã lưu…'
      await waitForController()
      await refreshOfflineStatus()
      const stats = await inspectOfflineCache()
      cachedAssetCount.value = stats.entries

      if (!stats.hasShell || stats.entries === 0) {
        throw new Error('Service Worker đã chạy nhưng chưa thấy cache trang chính. Hãy kiểm tra đang dùng bản production (npm run generate rồi npm run preview:offline), không phải npm run dev.')
      }

      cacheProgress.value = 100
      cacheSucceeded.value = true
      offlineReady.value = !!registration.active && !!navigator.serviceWorker.controller && stats.hasShell
      cacheMessage.value = offlineReady.value
        ? `Đã chuẩn bị ${stats.entries} tài nguyên. Có thể thử tắt mạng và mở lại ứng dụng.${updateError ? ' Không kiểm tra được bản cập nhật mới; bản đã cache vẫn được giữ.' : ''}`
        : `Đã tải cache gồm ${stats.entries} tài nguyên. Hãy tải lại trang một lần để Service Worker kiểm soát trang, rồi mới thử tắt mạng.${updateError ? ' Không kiểm tra được bản cập nhật mới.' : ''}`
      return offlineReady.value
    } catch (error) {
      cacheSucceeded.value = false
      cacheProgress.value = 0
      cacheMessage.value = error instanceof Error ? error.message : 'Không thể chuẩn bị cache offline.'
      await refreshOfflineStatus()
      return false
    } finally {
      cacheBusy.value = false
    }
  }

  function init() {
    standalone.value = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
    ios.value = /iphone|ipad|ipod/i.test(navigator.userAgent)
    online.value = navigator.onLine
    window.addEventListener('online', () => { online.value = true; void refreshOfflineStatus() })
    window.addEventListener('offline', () => { online.value = false })

    serviceWorkerSupported.value = 'serviceWorker' in navigator
    void refreshOfflineStatus()
    if (serviceWorkerSupported.value) {
      void navigator.serviceWorker.ready.then(() => refreshOfflineStatus()).catch(() => { offlineReady.value = false })
      navigator.serviceWorker.addEventListener('controllerchange', () => { void refreshOfflineStatus() })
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

  return {
    standalone, ios, online, offlineReady, serviceWorkerSupported,
    cacheBusy, cacheProgress, cacheMessage, cacheSucceeded, cachedAssetCount,
    canInstall: computed(() => !!deferred.value), init, install, prepareOffline, refreshOfflineStatus,
  }
}
