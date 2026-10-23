/** Gợi ý cài ứng dụng lên màn hình chính (PWA). Android/Chrome/Edge có nút cài; iPhone chỉ có hướng dẫn thủ công. */
export function useInstall() {
  const deferred = useState<any>('lichhoc-install-evt', () => null)
  const standalone = useState<boolean>('lichhoc-standalone', () => false)
  const ios = useState<boolean>('lichhoc-ios', () => false)

  function init() {
    standalone.value = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
    ios.value = /iphone|ipad|ipod/i.test(navigator.userAgent)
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

  return { standalone, ios, canInstall: computed(() => !!deferred.value), init, install }
}
