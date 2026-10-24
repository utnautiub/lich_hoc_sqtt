import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('interactive usage guide covers all three roles and all spotlight targets exist', async () => {
  const guide = await read('../app/components/GuideTour.vue')
  const files = await Promise.all([
    '../app/components/HomeHero.vue',
    '../app/components/NextUpCard.vue',
    '../app/components/FocusDay.vue',
    '../app/components/CalendarTab.vue',
    '../app/components/SessionTable.vue',
    '../app/components/SubjectList.vue',
    '../app/components/MakeupSessions.vue',
    '../app/components/SemesterHeatmap.vue',
    '../app/components/SettingsPanel.vue',
    '../app/components/BattalionDashboard.vue',
    '../app/components/Panel.vue',
    '../app/components/AccordionCard.vue',
  ].map(read))
  const allVue = files.join('\n')
  for (const role of ['student', 'lecturer', 'cadre']) assert.match(guide, new RegExp(`\\b${role}\\b`))
  const targets = new Set([
    ...[...guide.matchAll(/target: '([^']+)'/g)].map((m) => m[1]!),
    ...[...guide.matchAll(/fallback: \[([^\]]+)\]/g)].flatMap((m) => [...m[1]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!)),
  ])
  const wiredTargets = new Set([
    ...[...allVue.matchAll(/data-tour="([^"]+)"/g)].map((m) => m[1]!),
    ...[...allVue.matchAll(/tour-id="([^"]+)"/g)].map((m) => m[1]!),
  ])
  for (const target of targets) assert.ok(wiredTargets.has(target), `missing DOM or component target: ${target}`)
  assert.match(await read('../app/components/Panel.vue'), /:data-tour="tourId"/)
  assert.match(await read('../app/components/AccordionCard.vue'), /:data-tour="tourId"/)
  assert.match(guide, /scrollIntoView/)
  assert.match(guide, /boxShadow: '0 0 0 9999px/)
  assert.match(guide, /localStorage\.setItem\(seenKey\(\), '1'\)/)
  assert.match(guide, /Bỏ qua hướng dẫn/)
  assert.match(guide, /Quay lại/)
  assert.match(guide, /Tiếp theo/)
})

test('guide can be reopened from student/lecturer header, settings and battalion dashboard', async () => {
  const page = await read('../app/pages/index.vue')
  const header = await read('../app/components/AppHeader.vue')
  const settings = await read('../app/components/SettingsPanel.vue')
  const cadre = await read('../app/components/BattalionDashboard.vue')
  assert.match(page, /GuideTour role="cadre"/)
  assert.match(page, /<GuideTour :role="mode"/)
  assert.match(header, /aria-label="Hướng dẫn sử dụng"/)
  assert.match(settings, /Hướng dẫn sử dụng/)
  assert.match(cadre, /@click="emit\('guide'\)"/)
})
