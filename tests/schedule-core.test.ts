// Chạy: npm test   (node --experimental-strip-types --test tests/)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  addDays,
  buildSchedule,
  DEFAULT_PERIOD_TIMES,
  classSubjects,
  detectSheets,
  filterView,
  lecturerNames,
  lecturerSubjects,
  summarizeDay,
  subjectStats,
  toCsv,
  safeCell,
  viewForClass,
  viewForLecturer,
  icsEscape,
  icsFold,
  monthMatrix,
  monthsOf,
  parseTimeRange,
  subjectProgress,
  toIcs,
  weekdayIndex,
  weekStartOf,
  type ScheduleData,
  type SheetInput,
} from '../app/utils/schedule-core.ts'

const dir = dirname(fileURLToPath(import.meta.url))
const sheets: SheetInput[] = JSON.parse(readFileSync(join(dir, 'fixtures/real.json'), 'utf-8')).sheets
const expected: Record<string, string> = JSON.parse(readFileSync(join(dir, 'fixtures/expected-cells.json'), 'utf-8'))
const byName = (n: string) => sheets.find((s) => s.name === n) as SheetInput

const det = detectSheets(sheets)
const data: ScheduleData = buildSchedule(byName(det.grids[0]!.name), byName(det.catalogs[0]!.name), '2026-10-11T00:00:00Z')

test('nhận diện đúng sheet lịch và sheet danh mục (bỏ qua các sheet mẫu cũ)', () => {
  assert.equal(det.grids[0]!.name, 'd20 (ĐB7)')
  assert.equal(det.catalogs[0]!.name, 'Danh mục ĐB7')
  assert.equal(det.catalogs.length, 1)
})

test('thông tin chung và phạm vi ngày', () => {
  assert.deepEqual(data.classes, ['ĐB7A', 'ĐB7B', 'ĐB7C', 'ĐB7D', 'ĐB7E'])
  assert.deepEqual(data.periods, ['1-2', '3-4', '5-6', '7-8', '9'])
  assert.equal(data.days.length, 196)
  assert.equal(data.meta.firstDate, '2026-08-31')
  assert.equal(data.meta.lastDate, '2027-03-14')
  assert.match(data.meta.semester, /2026\s*-\s*2027/)
  assert.match(data.meta.unit, /Tiểu đoàn 20/)
  assert.equal(weekdayIndex(data.meta.firstDate), 0) // thứ Hai
})

test('không có cảnh báo lệch ngày hay mã môn thiếu trong danh mục', () => {
  assert.deepEqual(data.warnings, [])
})

test('mọi ô (lớp, ngày, tiết) khớp 100% với đáp án tính độc lập', () => {
  const got: Record<string, string> = {}
  for (const s of data.sessions) got[`${s.cls}|${s.date}|${s.period}`] = s.raw
  assert.equal(Object.keys(got).length, Object.keys(expected).length)
  const diff: string[] = []
  for (const k of Object.keys(expected)) if (got[k] !== expected[k]) diff.push(`${k}: ${got[k]} ≠ ${expected[k]}`)
  assert.deepEqual(diff.slice(0, 5), [])
})

test('danh mục: ĐB7B có 16 môn; 6331 có GV1/GV2 đúng theo từng lớp', () => {
  assert.equal(classSubjects(data, 'ĐB7B').length, 16)
  const b = classSubjects(data, 'ĐB7B').find((s) => s.code === '6331')!
  assert.equal(b.name, 'Nghiệp vụ VTĐ (Phần 1)')
  assert.deepEqual(b.lecturers, ['Hoàng Anh'])
  assert.deepEqual(b.assistants, ['Hưng', 'Tuấn'])
  const a = classSubjects(data, 'ĐB7A').find((s) => s.code === '6331')!
  assert.deepEqual(a.lecturers, ['Quang Dũng'])
})

test('môn học chung khối ĐB7AB áp dụng cho cả A và B', () => {
  const s = classSubjects(data, 'ĐB7A').find((x) => x.code === '5133')!
  assert.deepEqual(s.classes, ['ĐB7A', 'ĐB7B'])
  assert.ok(classSubjects(data, 'ĐB7B').some((x) => x.code === '5133'))
  assert.ok(!classSubjects(data, 'ĐB7C').find((x) => x.code === '5133')!.classes.includes('ĐB7A'))
})

test('học viên ĐB7B: ngày lễ và ngày học thực tế', () => {
  const v = viewForClass(data, 'ĐB7B')
  const hol = summarizeDay(data, v, '2026-09-02')
  assert.equal(hol.events[0]!.text, 'QUỐC KHÁNH')
  assert.equal(hol.events[0]!.allDay, true)
  assert.equal(hol.items.length, 0)

  const open = summarizeDay(data, v, '2026-09-07')
  assert.equal(open.events[0]!.text, 'NHẬP HỌC')
  assert.equal(open.events[0]!.allDay, true)

  const d = summarizeDay(data, v, '2026-09-08') // thứ Ba
  assert.equal(d.weekday, 'Thứ Ba')
  assert.equal(d.week, 'TUẦN 37')
  assert.equal(d.inRange, true)
  assert.equal(d.items[0]!.period, '1-2')
  assert.equal(d.items[0]!.code, '3332')
  assert.equal(d.items[0]!.suffix, 'H')
  assert.equal(d.items[0]!.subjectName, 'Thể thao quân sự')
})

test('nhắc "ngày mai": 11/10/2026 (Chủ nhật) → ngày mai là thứ Hai 12/10 và khớp đáp án độc lập', () => {
  const today = '2026-10-11'
  const tomorrow = addDays(today, 1)
  assert.equal(tomorrow, '2026-10-12')
  assert.equal(weekdayIndex(tomorrow), 0)
  const v = viewForClass(data, 'ĐB7B')
  const t = summarizeDay(data, v, tomorrow)
  for (const it of t.items) assert.equal(it.code! + it.suffix!, expected[`ĐB7B|${tomorrow}|${it.period}`])
  const expectCount = Object.keys(expected).filter((k) => k.startsWith(`ĐB7B|${tomorrow}|`) && /^\d{4}/.test(expected[k]!)).length
  assert.equal(t.items.length, expectCount)
})

test('ngoài phạm vi lịch được đánh dấu inRange=false', () => {
  const v = viewForClass(data, 'ĐB7B')
  assert.equal(summarizeDay(data, v, '2026-08-01').inRange, false)
  assert.equal(summarizeDay(data, v, '2027-04-01').inRange, false)
  assert.equal(weekStartOf(data, '2027-04-01'), null)
  assert.equal(weekStartOf(data, '2026-10-14'), '2026-10-12')
})

test('thống kê môn: số tiết đã xếp lịch cộng đúng theo độ dài ô', () => {
  const v = viewForClass(data, 'ĐB7B')
  const st = subjectStats(v, '6131')
  const manual = Object.entries(expected)
    .filter(([k, raw]) => k.startsWith('ĐB7B|') && raw.startsWith('6131'))
    .reduce((n, [k]) => n + (k.endsWith('|9') ? 1 : 2), 0)
  assert.equal(st.scheduledPeriods, manual)
  assert.ok(st.first! <= st.last!)
})

test('giảng viên: danh sách và các buổi dạy khớp danh mục', () => {
  const names = lecturerNames(data).map((x) => x.name)
  assert.ok(names.includes('Quang Dũng'))
  assert.ok(names.includes('Ngọc Tú'))

  const subs = lecturerSubjects(data, 'Quang Dũng')
  assert.deepEqual(subs.map((x) => `${x.subject.code}:${x.role}`), ['6331:GV1'])
  const v = viewForLecturer(data, 'Quang Dũng')
  assert.ok(v.length > 0)
  for (const x of v) {
    assert.equal(x.code, '6331')
    assert.deepEqual(x.classes, ['ĐB7A']) // chỉ lớp A, vì lớp B do giảng viên khác phụ trách
    assert.equal(expected[`ĐB7A|${x.date}|${x.period}`], '6331' + x.suffix)
  }
})

test('giảng viên dạy khối chung: hai lớp học cùng tiết được gộp thành một dòng', () => {
  const v = viewForLecturer(data, 'Ngọc Tú') // 7131 khối ĐB7AB
  assert.ok(v.length > 0)
  assert.ok(v.some((x) => x.classes.length === 2))
  const dup = new Set<string>()
  for (const x of v) {
    const k = `${x.date}|${x.period}|${x.code}${x.suffix}`
    assert.ok(!dup.has(k), 'trùng dòng ' + k)
    dup.add(k)
  }
})

test('bộ lọc: theo môn, loại tiết, khoảng ngày, từ khóa không dấu', () => {
  const v = viewForClass(data, 'ĐB7B')
  const base = { q: '', code: 'all', suffixes: [] as string[], from: '', to: '', includeEvents: false }
  const all = filterView(v, base)
  assert.ok(all.every((x) => x.kind === 'subject'))

  const h = filterView(v, { ...base, suffixes: ['H'] })
  assert.ok(h.length > 0 && h.every((x) => x.suffix === 'H'))

  const one = filterView(v, { ...base, code: '6131' })
  assert.ok(one.length > 0 && one.every((x) => x.code === '6131'))

  const range = filterView(v, { ...base, from: '2026-10-12', to: '2026-10-18' })
  assert.ok(range.length > 0 && range.every((x) => x.date >= '2026-10-12' && x.date <= '2026-10-18'))

  const kw = filterView(v, { ...base, q: 'truyen song' }) // không dấu → "Truyền sóng - Anten"
  assert.ok(kw.length > 0 && kw.every((x) => x.code === '6131'))
})

test('xuất CSV chặn formula injection và escape đúng', () => {
  assert.equal(safeCell('=1+1'), "'=1+1")
  assert.equal(safeCell('+84'), "'+84")
  assert.equal(safeCell('@x'), "'@x")
  assert.equal(safeCell('Logic học'), 'Logic học')
  assert.equal(toCsv([['a,b', 'c"d', '=SUM(A1)']]), '"a,b","c""d",\'=SUM(A1)')
})

test('giờ học tự nhập được đọc đúng nhiều kiểu gõ', () => {
  assert.deepEqual(parseTimeRange('07:30–09:10'), { start: '07:30', end: '09:10' })
  assert.deepEqual(parseTimeRange('7h30 - 9h10'), { start: '07:30', end: '09:10' })
  assert.deepEqual(parseTimeRange('13h-14h30'), { start: '13:00', end: '14:30' })
  assert.equal(parseTimeRange('abc'), null)
  assert.equal(parseTimeRange('25:00-26:00'), null)
})

test('lịch tháng: 10/2026 bắt đầu thứ Hai, số buổi khớp đáp án độc lập', () => {
  assert.equal(monthsOf(data).length, 8) // 31/08/2026 … 14/03/2027 → tháng 8/2026 đến 3/2027
  assert.deepEqual(monthsOf(data)[0], { year: 2026, month: 8 })
  assert.deepEqual(monthsOf(data)[7], { year: 2027, month: 3 })
  const v = viewForClass(data, 'ĐB7B')
  const weeks = monthMatrix(data, v, 2026, 10)
  assert.ok(weeks.every((w) => w.length === 7))
  assert.equal(weekdayIndex(weeks[0]![0]!.date), 0)
  assert.equal(weeks[0]![0]!.inMonth, false) // 28/9 thuộc tháng 9
  const cells = weeks.flat().filter((c) => c.inMonth)
  assert.equal(cells.length, 31)
  const total = cells.reduce((n, c) => n + c.sessions, 0)
  const manual = Object.entries(expected).filter(([k, raw]) => k.startsWith('ĐB7B|2026-10-') && /^\d{4}/.test(raw)).length
  assert.equal(total, manual)
})

test('tiến độ môn học: đã qua + còn lại = tổng, ngày kế tiếp đúng', () => {
  const v = viewForClass(data, 'ĐB7B')
  const sub = classSubjects(data, 'ĐB7B').find((s) => s.code === '6131')!
  const p = subjectProgress(v, '6131', sub.classes, '2026-10-11')
  const manual = Object.entries(expected).filter(([k, raw]) => k.startsWith('ĐB7B|') && raw.startsWith('6131'))
  assert.equal(p.total, manual.length)
  assert.equal(p.done, manual.filter(([k]) => k.split('|')[1]! < '2026-10-11').length)
  assert.equal(p.done + p.remaining, p.total)
  const after = manual.map(([k]) => k.split('|')[1]!).filter((x) => x >= '2026-10-11').sort()
  assert.equal(p.next, after[0])
})

test('xuất .ics: thời gian cấu hình thành sự kiện có giờ; tiết chưa đặt giờ được gộp cả ngày', () => {
  assert.equal(icsEscape('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne')
  const folded = icsFold('X:' + 'Học viên '.repeat(30))
  for (const l of folded.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75)
  assert.equal(folded.replace(/\r\n /g, ''), 'X:' + 'Học viên '.repeat(30))

  const v = viewForClass(data, 'ĐB7B')
  const times = { '1-2': '07:30–09:10' }
  const from = '2026-10-12'
  const ics = toIcs(data, v, { calName: 'Lịch ĐB7B', from, alarmEve: true, times, stamp: '20261011T120000Z' })
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'))
  for (const l of ics.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75, 'dòng quá dài: ' + l)
  const selected = v.filter((item) => item.kind === 'subject' && item.date >= from)
  const timedKeys = new Set(selected.filter((item) => times[item.period as keyof typeof times]).map((item) => `${item.date}|${item.period}`))
  const allDayDates = new Set(selected.filter((item) => !times[item.period as keyof typeof times]).map((item) => item.date))
  const expectedEvents = timedKeys.size + allDayDates.size
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, expectedEvents)
  assert.equal((ics.match(/END:VEVENT/g) ?? []).length, expectedEvents)
  assert.equal((ics.match(/TRIGGER:-PT4H/g) ?? []).length, allDayDates.size)
  assert.equal((ics.match(/TRIGGER:-PT11H30M/g) ?? []).length, timedKeys.size)
  assert.ok(ics.includes('DTSTART:20261012T003000Z'))
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261012'))
  assert.ok(!ics.includes('DTSTART;VALUE=DATE:20261011'))
  assert.ok(ics.replace(/\r\n /g, '').includes('Tiết 1-2 (07:30–09:10)'))
})

test('xuất lịch dùng mặc định giờ học chuẩn và xuất mỗi nhóm ngày/tiết thành sự kiện có giờ', () => {
  assert.deepEqual(DEFAULT_PERIOD_TIMES, {
    '1-2': '06:45–08:20',
    '3-4': '08:25–10:00',
    '5-6': '10:05–11:40',
    '7-8': '13:45–15:20',
    '9': '15:25–16:10',
  })
  const v = viewForClass(data, 'ĐB7B').filter((item) => item.kind === 'subject' && item.date >= '2026-10-12')
  const ics = toIcs(data, v, { calName: 'Lịch ĐB7B', from: '2026-10-12', alarmEve: false, times: DEFAULT_PERIOD_TIMES, stamp: '20261011T120000Z' })
  const keys = new Set(v.map((item) => `${item.date}|${item.period}`))
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, keys.size)
  assert.equal((ics.match(/DTSTART;VALUE=DATE:/g) ?? []).length, 0)
  assert.ok(ics.includes('DTSTART:20261011T234500Z'))
  assert.ok(ics.includes('DTEND:20261012T012000Z'))
})


test('xuất lịch học bù vẫn dùng giờ chuẩn và ghi rõ lớp tiếp nhận', () => {
  const base = viewForClass(data, 'ĐB7B').find((item) => item.kind === 'subject' && item.date >= '2026-10-12' && item.period === '1-2')!
  const makeup = { ...base, classes: ['ĐB7B'], isMakeup: true, makeupClass: 'ĐB7A', makeupUnit: 'Tiểu đoàn 20' }
  const ics = toIcs(data, [makeup], { calName: 'Lịch ĐB7B', from: '2026-10-12', alarmEve: false, times: DEFAULT_PERIOD_TIMES, stamp: '20261011T120000Z' })
  assert.ok(ics.includes('DTSTART:20261011T234500Z'))
  assert.ok(ics.replace(/\r\n /g, '').includes('HỌC BÙ TẠI LỚP ĐB7A'))
})
