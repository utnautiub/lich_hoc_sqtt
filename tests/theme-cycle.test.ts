import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { nextTheme, nextThemeLabel, THEME_LABELS } from '../app/utils/theme.ts'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('quick theme control cycles through light, cream and dark', () => {
  assert.equal(nextTheme('light'), 'warm')
  assert.equal(nextTheme('warm'), 'dark')
  assert.equal(nextTheme('dark'), 'light')
  assert.equal(nextTheme('system'), 'warm')
  assert.equal(nextThemeLabel('light'), 'Kem')
  assert.equal(nextThemeLabel('warm'), 'Tối')
  assert.equal(nextThemeLabel('dark'), 'Sáng')
  assert.equal(THEME_LABELS.warm, 'Kem')
})

test('the visible theme cycle button is used in both main headers and settings names cream directly', async () => {
  const [header, cadre, settings, button] = await Promise.all([
    read('../app/components/AppHeader.vue'),
    read('../app/components/BattalionDashboard.vue'),
    read('../app/components/SettingsPanel.vue'),
    read('../app/components/ThemeCycleButton.vue'),
  ])
  assert.match(header, /<ThemeCycleButton\s*\/>/)
  assert.match(cadre, /<ThemeCycleButton\s*\/>/)
  assert.match(settings, /label: 'Kem', hint: 'Kem ngà · đỏ truyền thống · vàng tín hiệu'/)
  assert.match(button, /{{ currentLabel }}/)
  assert.match(button, /:aria-label="accessibleLabel"/)
})
