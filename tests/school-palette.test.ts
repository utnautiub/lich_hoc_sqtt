import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('school brand palette is defined consistently in both CSS entry points', async () => {
  const [theme, tailwind, config] = await Promise.all([
    read('../app/assets/css/theme.css'),
    read('../app/assets/css/tailwind.css'),
    read('../nuxt.config.ts'),
  ])
  for (const source of [theme, tailwind]) {
    assert.match(source, /--brand-red:\s*#C51F32/i)
    assert.match(source, /--signal-yellow:\s*#FFD72E/i)
    assert.match(source, /--ivory:\s*#FFF8E5/i)
    assert.match(source, /--primary:\s*var\(--brand-red\)/i)
  }
  assert.match(theme, /--background:\s*var\(--ivory\)/i)
  assert.match(theme, /--ring:\s*var\(--signal-yellow\)/i)
  assert.match(config, /localStorage\.getItem\('lichhoc:theme'\)\|\|'warm'/)
  assert.match(config, /background_color:\s*'#FFF8E5'/)
})

test('selected navigation and calendar controls use brand tokens rather than neutral black', async () => {
  const [header, bottomNav, roles, month, week, date, guide] = await Promise.all([
    read('../app/components/AppHeader.vue'),
    read('../app/components/BottomNav.vue'),
    read('../app/components/RolePicker.vue'),
    read('../app/components/MonthCalendar.vue'),
    read('../app/components/WeekTimetable.vue'),
    read('../app/components/AppDatePicker.vue'),
    read('../app/components/GuideTour.vue'),
  ])
  assert.match(header, /text-primary/)
  assert.match(bottomNav, /bg-primary/)
  assert.match(roles, /border-primary bg-accent/)
  assert.match(month, /bg-primary text-primary-foreground/)
  assert.match(week, /bg-primary text-primary-foreground/)
  assert.match(date, /bg-primary/)
  assert.match(guide, /bg-primary/)
})
