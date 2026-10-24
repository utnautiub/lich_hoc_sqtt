export type ThemePref = 'light' | 'warm' | 'dark' | 'system'
export type FontScale = 'sm' | 'md' | 'lg'
export type ConcreteTheme = Exclude<ThemePref, 'system'>

/** The quick theme button cycles through the three themes users can see. */
export function nextTheme(pref: ThemePref): ConcreteTheme {
  if (pref === 'system' || pref === 'light') return 'warm'
  if (pref === 'warm') return 'dark'
  return 'light'
}

export const THEME_LABELS: Record<ThemePref, string> = {
  light: 'Sáng',
  warm: 'Kem',
  dark: 'Tối',
  system: 'Tự động',
}

export function nextThemeLabel(pref: ThemePref): string {
  return THEME_LABELS[nextTheme(pref)]
}
