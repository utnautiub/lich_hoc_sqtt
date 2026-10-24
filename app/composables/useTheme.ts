import { nextTheme } from '~/utils/theme'
export type ThemePref = 'light' | 'warm' | 'dark' | 'system'
export type FontScale = 'sm' | 'md' | 'lg'

const KEY = 'lichhoc:theme'
const KEY_SCALE = 'lichhoc:scale'
const SCALE_PCT: Record<FontScale, string> = { sm: '93.75%', md: '100%', lg: '112.5%' }
const BAR: Record<string, string> = { light: '#f7f5f0', warm: '#f3e9d2', dark: '#1d2230' }

/** Giao diện: Sáng / Dịu mắt (kem ấm) / Tối / Theo hệ thống, và cỡ chữ 3 mức. Lưu trong localStorage. */
export function useTheme() {
  const pref = useState<ThemePref>('lichhoc-theme', () => 'system')
  const scale = useState<FontScale>('lichhoc-scale', () => 'md')
  const isDark = useState<boolean>('lichhoc-theme-dark', () => false)

  function apply() {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    isDark.value = pref.value === 'dark' || (pref.value === 'system' && mq.matches)
    const root = document.documentElement
    root.classList.toggle('dark', isDark.value)
    root.classList.toggle('warm', pref.value === 'warm')
    root.style.fontSize = SCALE_PCT[scale.value]
    const key = isDark.value ? 'dark' : pref.value === 'warm' ? 'warm' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[key] as string)
  }

  function init() {
    try {
      const v = localStorage.getItem(KEY)
      if (v === 'light' || v === 'warm' || v === 'dark' || v === 'system') pref.value = v
      const z = localStorage.getItem(KEY_SCALE)
      if (z === 'sm' || z === 'md' || z === 'lg') scale.value = z
    } catch {
      /* bỏ qua */
    }
    apply()
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (pref.value === 'system') apply()
    })
  }

  function set(p: ThemePref) {
    pref.value = p
    try {
      localStorage.setItem(KEY, p)
    } catch {
      /* bỏ qua */
    }
    apply()
  }

  function setScale(z: FontScale) {
    scale.value = z
    try {
      localStorage.setItem(KEY_SCALE, z)
    } catch {
      /* bỏ qua */
    }
    apply()
  }

  /** Nút đổi nhanh: sáng → kem → tối → sáng; nếu đang tự động thì chuyển sang kem. */
  function toggle() {
    set(nextTheme(pref.value))
  }

  return { pref, scale, isDark, init, set, setScale, toggle }
}
