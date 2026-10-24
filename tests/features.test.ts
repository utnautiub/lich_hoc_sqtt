// Kiểm thử các chức năng tiện ích: buổi tiếp theo, kỳ thi/sự kiện sắp tới, chia sẻ, bộ lọc nhanh.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  addDays,
  buildSchedule,
  buildScheduleSet,
  detectSchedules,
  detectSheets,
  dayLoads,
  diffDays,
  formatDayText,
  heatLevel,
  heatmapDayDetails,
  periodLength,
  minutesOf,
  nextUp,
  rangePreset,
  sessionOrdinal,
  summarizeDay,
  upcomingEvents,
  upcomingExams,
  viewForClass,
  type SheetInput,
} from '../app/utils/schedule-core.ts'

const dir = dirname(fileURLToPath(import.meta.url))
const sheets: SheetInput[] = JSON.parse(readFileSync(join(dir, 'fixtures/real.json'), 'utf-8')).sheets
const expected: Record<string, string> = JSON.parse(readFileSync(join(dir, 'fixtures/expected-cells.json'), 'utf-8'))
const det = detectSheets(sheets)
const data = buildSchedule(sheets.find((s) => s.name === det.grids[0]!.name)!, sheets.find((s) => s.name === det.catalogs[0]!.name)!, '2026-10-16T00:00:00Z')
const view = viewForClass(data, 'ĐB7B')
const TIMES = { '1-2': '07:30–09:10', '3-4': '09:20–11:00', '5-6': '13:30–15:10', '7-8': '15:20–17:00', '9': '19:00–20:30' }

test('buổi tiếp theo (đã nhập giờ): trước giờ, đang học, sau giờ, qua ngày', () => {
  const day = '2026-09-08'
  const items = summarizeDay(data, view, day).items
  assert.ok(items.length >= 2)
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!
    const [s, e] = TIMES[it.period as keyof typeof TIMES].split('–').map(minutesOf) as [number, number]
    const before = nextUp(view, day, s - 5, TIMES)!
    assert.equal(before.session.period, it.period)
    assert.equal(before.minutesUntil, 5)
    assert.equal(before.ongoing, false)
    assert.equal(before.timeKnown, true)
    const during = nextUp(view, day, s + 1, TIMES)!
    assert.equal(during.session.period, it.period)
    assert.equal(during.ongoing, true)
    assert.equal(during.minutesUntil, 0)
    const after = nextUp(view, day, e, TIMES)!
    assert.ok(!(after.date === day && after.session.period === it.period))
  }
  // quá giờ của tiết cuối trong ngày → buổi kế tiếp thuộc ngày sau
  const lastEnd = Math.max(...items.map((it) => minutesOf(TIMES[it.period as keyof typeof TIMES].split('–')[1]!)))
  const later = nextUp(view, day, lastEnd + 1, TIMES)!
  assert.ok(later.date > day)
  assert.equal(later.minutesUntil, diffDays(day, later.date) * 1440 + minutesOf(TIMES[later.session.period as keyof typeof TIMES].split('–')[0]!) - (lastEnd + 1))
})

test('buổi tiếp theo (chưa nhập giờ): không đoán giờ, coi các tiết hôm nay là chưa qua', () => {
  const r = nextUp(view, '2026-09-08', 20 * 60, {})!
  assert.equal(r.date, '2026-09-08')
  assert.equal(r.timeKnown, false)
  assert.equal(r.minutesUntil, null)
  assert.equal(r.session.period, '1-2')
})

test('buổi tiếp theo: hôm nay nghỉ lễ → ngày có học gần nhất; hết lịch → null', () => {
  const r = nextUp(view, '2026-09-02', 600, TIMES)!
  const first = view.find((v) => v.kind === 'subject' && v.date >= '2026-09-02')!
  assert.equal(r.date, first.date)
  assert.ok(r.date > '2026-09-02')
  assert.equal(nextUp(view, '2030-01-01', 600, TIMES), null)
})

test('kỳ thi sắp tới khớp đáp án độc lập (hậu tố K), gộp tiết liền nhau', () => {
  const today = '2026-09-01'
  const exp = new Map<string, Set<string>>()
  for (const [k, raw] of Object.entries(expected)) {
    const [cls, date, period] = k.split('|') as [string, string, string]
    if (cls !== 'ĐB7B' || date < today || !/^\d{4}K$/.test(raw)) continue
    const key = `${date}|${raw.slice(0, 4)}`
    if (!exp.has(key)) exp.set(key, new Set())
    exp.get(key)!.add(period)
  }
  assert.ok(exp.size > 0, 'file thật có buổi K')
  const got = upcomingExams(view, today, 999)
  assert.equal(got.length, exp.size)
  for (const g of got) assert.deepEqual(new Set(g.periods), exp.get(`${g.date}|${g.code}`), g.date)
  assert.deepEqual([...got].sort((a, b) => (a.date < b.date ? -1 : 1)), got) // đã sắp xếp theo ngày
  assert.equal(got[0]!.daysLeft, diffDays(today, got[0]!.date))
  assert.equal(upcomingExams(view, today, 2).length, Math.min(2, exp.size))
  assert.equal(upcomingExams(view, '2030-01-01').length, 0)
})

test('sự kiện lớn sắp tới: gộp ngày liên tiếp, giữ nghỉ Tết (biểu ngữ 1 tiết), bỏ sự kiện nhỏ rời rạc', () => {
  const ev = upcomingEvents(data, view, '2026-09-01', 99)
  assert.ok(ev.length > 0)
  assert.ok(ev.some((e) => e.text === 'QUỐC KHÁNH'))
  const tet = ev.find((e) => e.text.startsWith('NGHỈ TẾT'))
  assert.ok(tet && tet.days === 14, 'đợt nghỉ Tết 14 ngày phải được gộp thành một đợt (dù chỉ chiếm một hàng tiết)')
  assert.equal(diffDays(tet!.from, tet!.to) + 1, tet!.days)
  assert.ok(ev.some((e) => e.text.startsWith('HỌC KỲ 2')))
  for (const e of ev) {
    // mọi ngày trong đợt phải thật sự có sự kiện đó; đợt ngắn (<5 ngày) thì bắt buộc phủ cả ngày
    for (let i = 0; i < e.days; i++) {
      const s = summarizeDay(data, view, addDays(e.from, i))
      const hit = s.events.find((x) => x.text === e.text)
      assert.ok(hit, `${e.text} ${addDays(e.from, i)}`)
      if (e.days < 5) assert.ok(hit!.allDay, `${e.text} phải phủ cả ngày`)
    }
  }
  // sự kiện nhỏ rời rạc không được lọt vào danh sách
  for (const small of ['CC', 'KHÁM SỨC KHỎE', 'GDNH', 'KG']) assert.ok(!ev.some((e) => e.text === small), small)
  assert.deepEqual([...ev].sort((a, b) => (a.from < b.from ? -1 : 1)).map((e) => e.from), ev.map((e) => e.from))
  assert.equal(upcomingEvents(data, view, '2026-09-01', 2).length, 2)
})

test('văn bản chia sẻ một ngày', () => {
  const t = formatDayText(data, summarizeDay(data, view, '2026-09-08'), { '1-2': '07:30–09:10' }, 'ĐB7B')
  const lines = t.split('\n')
  assert.equal(lines[0], 'ĐB7B — Thứ Ba, 08/09/2026 (TUẦN 37)')
  assert.ok(lines.some((l) => l.startsWith('• Tiết 1-2 (07:30–09:10): Thể thao quân sự [3332H]')))
  assert.ok(formatDayText(data, summarizeDay(data, view, '2026-09-02'), {}).includes('QUỐC KHÁNH'))
  assert.ok(formatDayText(data, summarizeDay(data, view, '2026-09-05'), {}).includes('Không có tiết nào'))
  assert.ok(formatDayText(data, summarizeDay(data, view, '2030-01-01'), {}).includes('ngoài phạm vi'))
})

test('buổi thứ mấy của môn', () => {
  const subs = view.filter((v) => v.kind === 'subject' && v.code === '6131')
  const first = sessionOrdinal(view, subs[0]!)
  const last = sessionOrdinal(view, subs[subs.length - 1]!)
  assert.deepEqual(first, { index: 1, total: subs.length })
  assert.deepEqual(last, { index: subs.length, total: subs.length })
  assert.equal(sessionOrdinal(view, subs[4]!).index, 5)
})

test('bộ lọc nhanh theo khoảng ngày', () => {
  const t = '2026-10-14' // thứ Tư
  assert.deepEqual(rangePreset('today', t), { from: t, to: t })
  assert.deepEqual(rangePreset('tomorrow', t), { from: '2026-10-15', to: '2026-10-15' })
  assert.deepEqual(rangePreset('thisWeek', t), { from: '2026-10-12', to: '2026-10-18' })
  assert.deepEqual(rangePreset('nextWeek', t), { from: '2026-10-19', to: '2026-10-25' })
  assert.deepEqual(rangePreset('thisMonth', t), { from: '2026-10-01', to: '2026-10-31' })
  assert.deepEqual(rangePreset('upcoming', t), { from: t, to: '' })
  assert.deepEqual(rangePreset('thisWeek', '2026-10-18'), { from: '2026-10-12', to: '2026-10-18' }) // Chủ nhật vẫn thuộc tuần đó
  assert.deepEqual(rangePreset('thisMonth', '2027-02-10'), { from: '2027-02-01', to: '2027-02-28' })
})

test('các tiện ích cũng chạy được trên lịch nhiều tiểu đoàn', () => {
  const multi: SheetInput[] = JSON.parse(readFileSync(join(dir, 'fixtures/multi.json'), 'utf-8')).sheets
  const d = detectSchedules(multi)
  const set = buildScheduleSet(multi, d.map((x) => ({ grid: x.grid, catalogs: x.catalogs })))
  for (const sc of set.schedules) {
    const v = viewForClass(sc, sc.classes[0]!)
    const ev = upcomingEvents(sc, v, sc.meta.firstDate, 99)
    assert.ok(Array.isArray(ev))
    for (const e of ev) assert.ok(e.days >= 1 && e.from <= e.to)
    const n = nextUp(v, sc.meta.firstDate, 0, {})
    assert.ok(n === null || n.date >= sc.meta.firstDate)
    upcomingExams(v, sc.meta.firstDate, 99)
  }
})

test('heatmap đếm số môn duy nhất và tổng tiết thật, không đếm từng khung thành một môn', () => {
  const date = '2026-10-28'
  const sample = [
    { date, period: '1-2', classes: ['Lớp A'], kind: 'subject' as const, code: '1234', subjectName: 'Địa hình quân sự' },
    { date, period: '3-4', classes: ['Lớp A'], kind: 'subject' as const, code: '5678', subjectName: 'Logic học' },
    { date: '2026-10-29', period: '1-2', classes: ['Lớp A'], kind: 'subject' as const, code: '1234', subjectName: 'Địa hình quân sự' },
    { date: '2026-10-29', period: '3-4', classes: ['Lớp A'], kind: 'subject' as const, code: '1234', subjectName: 'Địa hình quân sự' },
  ]
  const mixed = heatmapDayDetails(sample, date)
  assert.equal(mixed.subjects, 2)
  assert.equal(mixed.periods, 4)
  assert.deepEqual(mixed.subjectsList.map((subject) => subject.periods), [2, 2])
  const oneSubject = heatmapDayDetails(sample, '2026-10-29')
  assert.equal(oneSubject.subjects, 1)
  assert.equal(oneSubject.periods, 4)
  assert.equal(oneSubject.subjectsList[0]?.periods, 4)
  assert.equal(dayLoads(sample).get(date)?.periods, 4)
  assert.equal(dayLoads(sample).get(date)?.subjects, 2)
})

test('mật độ buổi học theo ngày khớp đáp án độc lập; ngày lễ chỉ có sự kiện được đánh dấu', () => {
  const loads = dayLoads(view)
  const exp = new Map<string, number>()
  for (const [k, raw] of Object.entries(expected)) {
    const [cls, date] = k.split('|') as [string, string]
    if (cls === 'ĐB7B' && /^\d{4}/.test(raw)) exp.set(date, (exp.get(date) ?? 0) + 1)
  }
  for (const [date, n] of exp) assert.equal(loads.get(date)?.sessions, n, date)
  assert.equal([...loads.values()].reduce((n, x) => n + x.sessions, 0), [...exp.values()].reduce((a, b) => a + b, 0))
  for (const [date, load] of loads) {
    const day = view.filter((item) => item.date === date && item.kind === 'subject')
    assert.equal(load.periods, day.reduce((sum, item) => sum + periodLength(item.period), 0), `số tiết ngày ${date}`)
    assert.equal(load.subjects, heatmapDayDetails(view, date).subjects, `số môn ngày ${date}`)
  }
  const exampleDate = view.find((item) => item.kind === 'subject')!.date
  const detail = heatmapDayDetails(view, exampleDate)
  assert.equal(detail.periods, view.filter((item) => item.date === exampleDate && item.kind === 'subject').reduce((sum, item) => sum + periodLength(item.period), 0))
  assert.equal(detail.subjects, detail.subjectsList.length)
  for (const subject of detail.subjectsList) {
    assert.equal(subject.periods, subject.entries.reduce((sum, item) => sum + periodLength(item.period), 0))
  }
  const holiday = loads.get('2026-09-02')!
  assert.equal(holiday.sessions, 0)
  assert.equal(holiday.periods, 0)
  assert.equal(holiday.subjects, 0)
  assert.equal(holiday.eventOnly, true)
  assert.equal(loads.get('2026-09-05'), undefined) // thứ Bảy trống hoàn toàn
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(heatLevel), [0, 1, 2, 3, 4, 4, 4])
})
