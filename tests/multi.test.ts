// Kiểm thử với file lịch NHIỀU sheet (nhiều tiểu đoàn). Chạy: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  buildMasterCatalog,
  buildScheduleSet,
  combineScheduleSets,
  classSubjects,
  findMakeupCandidates,
  detectSchedules,
  detectSheets,
  lecturerNames,
  masterToRows,
  mergedSchedule,
  normName,
  packSet,
  resolveClasses,
  subjectOf,
  unpackSet,
  viewForClass,
  viewForLecturer,
  type ScheduleSet,
  type SheetInput,
} from '../app/utils/schedule-core.ts'

const dir = dirname(fileURLToPath(import.meta.url))
const sheets: SheetInput[] = JSON.parse(readFileSync(join(dir, 'fixtures/multi.json'), 'utf-8')).sheets
const expected: Record<string, { cells: number; sha1: string; perClass: Record<string, number>; blocks: number }> = JSON.parse(
  readFileSync(join(dir, 'fixtures/expected-multi.json'), 'utf-8'),
)

const detected = detectSchedules(sheets)
const set: ScheduleSet = buildScheduleSet(
  sheets,
  detected.filter((d) => d.catalogs.length).map((d) => ({ grid: d.grid, catalogs: d.catalogs })),
  '2026-10-16T00:00:00Z',
)
const sched = (grid: string) => set.schedules.find((s) => s.meta.gridSheet === grid)!

test('màn hình nhập hỗ trợ nhiều workbook và kiểm tra lỗi độc lập theo từng file', () => {
  const upload = readFileSync(join(dir, '../app/components/UploadPanel.vue'), 'utf-8')
  assert.match(upload, /type="file" multiple/)
  assert.match(upload, /async function handleFiles/)
  assert.match(upload, /for \(const entry of added\)/)
  assert.match(upload, /status: 'invalid'/)
  assert.match(upload, /combineScheduleSets/)
  assert.match(upload, /Không có chế độ tự ánh xạ file sai cấu trúc/)
  assert.match(upload, /Kiểm tra trước khi áp dụng/)
})

test('gộp nhiều workbook: bỏ bản lịch trùng khớp hoàn toàn, giữ nguồn file', () => {
  const first: ScheduleSet = {
    version: 2,
    schedules: set.schedules.map((schedule) => ({ ...schedule, meta: { ...schedule.meta, sourceFile: 'lich-tieu-doan-20.xlsx' } })),
  }
  const second: ScheduleSet = {
    version: 2,
    schedules: set.schedules.map((schedule) => ({ ...schedule, meta: { ...schedule.meta, sourceFile: 'ban-sao-lich-tieu-doan-20.xlsx' } })),
  }
  const merged = combineScheduleSets([first, second])
  assert.equal(merged.set.schedules.length, set.schedules.length)
  assert.equal(merged.duplicates.length, set.schedules.length)
  assert.equal(merged.conflicts.length, 0)
  assert.equal(merged.set.schedules[0]!.meta.sourceFile, 'lich-tieu-doan-20.xlsx')
  assert.equal(merged.duplicates[0]!.duplicateSourceFile, 'ban-sao-lich-tieu-doan-20.xlsx')
})

test('gộp nhiều workbook: lịch cùng định danh nhưng dữ liệu khác phải giữ cả hai và báo xung đột', () => {
  const original = set.schedules[0]!
  const first = { ...original, meta: { ...original.meta, sourceFile: 'lich-goc.xlsx' } }
  const changed = {
    ...original,
    meta: { ...original.meta, sourceFile: 'lich-cap-nhat.xlsx' },
    sessions: original.sessions.map((session, index) => index === 0 ? { ...session, raw: `${session.raw}-changed` } : session),
  }
  const merged = combineScheduleSets([
    { version: 2, schedules: [first] },
    { version: 2, schedules: [changed] },
  ])
  assert.equal(merged.set.schedules.length, 2)
  assert.equal(merged.duplicates.length, 0)
  assert.equal(merged.conflicts.length, 1)
  assert.equal(merged.conflicts[0]!.firstSourceFile, 'lich-goc.xlsx')
  assert.equal(merged.conflicts[0]!.otherSourceFile, 'lich-cap-nhat.xlsx')
})

test('bỏ qua sheet ẩn, nhận đúng 8 sheet lịch và 6 sheet danh mục (kể cả danh mục cột "Mã")', () => {
  const det = detectSheets(sheets)
  assert.equal(det.grids.length, 8)
  assert.ok(!det.grids.some((g) => g.name === 'Lich d20')) // sheet ẩn có 117 ô mã môn nhưng phải bị bỏ qua
  assert.equal(det.catalogs.length, 6)
  assert.ok(det.catalogs.some((c) => c.name === 'Danh mục QK-QL (d18)'))
})

test('tự ghép mỗi sheet lịch với đúng danh mục chính', () => {
  const primary = Object.fromEntries(detected.map((d) => [d.grid, d.catalogs[0]]))
  assert.deepEqual(primary, {
    'ĐH32 (d28) ': 'Danh mục ĐH32 (d28)',
    'DH30-1 (d26)': 'Danh mục ĐH30 (d26)',
    'DH30-2 (d26)': 'Danh mục ĐH30 (d26)',
    'DH31-1 (d30)': 'Danh mục ĐH31 (d30)',
    'DH31-2 (d30)': 'Danh mục ĐH31 (d30)',
    'QK-QL (d18)': 'Danh mục QK-QL (d18)',
    'CN1 (d20)': 'Danh mục CN1 (d20)',
    'TCM (d20)': 'Danh mục TCM (d20)',
  })
  // lớp TCM nằm ở danh mục riêng nên được bổ sung vào hai lịch ĐH30-2, ĐH31-2
  assert.ok(detected.find((d) => d.grid === 'DH31-2 (d30)')!.catalogs.includes('Danh mục TCM (d20)'))
  assert.ok(detected.find((d) => d.grid === 'DH30-2 (d26)')!.catalogs.includes('Danh mục TCM (d20)'))
})

test('mọi ô (lớp, ngày, tiết, nội dung) của cả 8 sheet khớp 100% đáp án tính độc lập (SHA-1)', () => {
  for (const [grid, exp] of Object.entries(expected)) {
    const s = sched(grid)
    const lines = s.sessions.map((x) => `${x.cls}|${x.date}|${x.period}|${x.raw}`).sort()
    assert.equal(lines.length, exp.cells, `${grid}: số ô`)
    assert.equal(createHash('sha1').update(lines.join('\n'), 'utf8').digest('hex'), exp.sha1, `${grid}: nội dung`)
    assert.equal(s.days.length, exp.blocks * 28, `${grid}: số ngày`)
    assert.equal(s.meta.firstDate, '2026-08-03')
    const perClass: Record<string, number> = {}
    for (const x of s.sessions) perClass[x.cls] = (perClass[x.cls] ?? 0) + 1
    assert.deepEqual(perClass, exp.perClass, `${grid}: số ô theo lớp`)
  }
})

test('không có cảnh báo lệch ngày ở bất kỳ sheet nào', () => {
  for (const s of set.schedules) assert.deepEqual(s.warnings.filter((w) => w.startsWith('Cột')), [], s.meta.gridSheet)
})

test('các điểm thiếu thật trong file nguồn được báo đúng (không đoán, không lọt)', () => {
  const missing = (grid: string) => sched(grid).warnings.filter((w) => w.startsWith('Mã môn có trong lịch'))
  for (const g of ['ĐH32 (d28) ', 'DH30-1 (d26)', 'DH31-1 (d30)', 'CN1 (d20)']) assert.deepEqual(missing(g), [], g)
  assert.deepEqual(missing('DH31-2 (d30)'), ['Mã môn có trong lịch nhưng không có trong danh mục: 8362 (ĐH31PKA), 8362 (ĐH31PKB), 8362 (ĐH31HQ), 6362 (ĐH31TCM).'])
  assert.deepEqual(missing('DH30-2 (d26)'), ['Mã môn có trong lịch nhưng không có trong danh mục: 9263 (ĐH30PKB).'])
  assert.deepEqual(missing('QK-QL (d18)'), ['Mã môn có trong lịch nhưng không có trong danh mục: 5863 (QK20), 2231 (QL18), 2231 (QK23).'])
  assert.deepEqual(missing('TCM (d20)'), ['Mã môn có trong lịch nhưng không có trong danh mục: 6362 (ĐH31TCM).'])
})

test('nhận diện khối học nhiều kiểu viết', () => {
  const k32 = ['ĐH32LQA', 'ĐH32LQD', 'ĐH32LQB', 'ĐH32LQC', 'ĐH32LQE', 'ĐH32LQF', 'ĐH32LQG', 'ĐH32LQHQ', 'ĐH32PKA', 'ĐH32PKB']
  assert.deepEqual(resolveClasses('ĐH32LQA,D', k32), ['ĐH32LQA', 'ĐH32LQD'])
  assert.deepEqual(resolveClasses('ĐH32LQB,C', k32), ['ĐH32LQB', 'ĐH32LQC'])
  assert.deepEqual(resolveClasses('ĐH32LQG,HQ', k32), ['ĐH32LQG', 'ĐH32LQHQ'])
  assert.deepEqual(resolveClasses('ĐH32HQ', k32), ['ĐH32LQHQ']) // danh mục viết ĐH32HQ, lịch ghi ĐH32LQHQ
  assert.deepEqual(resolveClasses('ĐH32PKA,B', k32), ['ĐH32PKA', 'ĐH32PKB'])
  const k31 = ['ĐH31LQF', 'ĐH31LQG', 'ĐH31PKA', 'ĐH31PKB', 'ĐH31HQ', 'ĐH31TCM']
  assert.deepEqual(resolveClasses('ĐH31HQ+TCM', k31), ['ĐH31HQ', 'ĐH31TCM'])
  assert.deepEqual(resolveClasses('ĐH31TCM, HQ', k31), ['ĐH31TCM', 'ĐH31HQ'])
  assert.deepEqual(resolveClasses('ĐH31LQFG', k31), ['ĐH31LQF', 'ĐH31LQG'])
  assert.deepEqual(resolveClasses('ĐH31LQAH', k31), []) // lớp A, H thuộc sheet lịch khác
  const k30 = ['ĐH30LQG', 'ĐH30LQH', 'ĐH30PKA', 'ĐH30PKB', 'ĐH30TCM']
  assert.deepEqual(resolveClasses('ĐH30PKB+TCM', k30), ['ĐH30PKB', 'ĐH30TCM'])
  assert.deepEqual(resolveClasses('ĐH30LQGH', k30), ['ĐH30LQG', 'ĐH30LQH'])
  assert.deepEqual(resolveClasses('QL15, QK20', ['QL15', 'QK20', 'QL16']), ['QL15', 'QK20'])
  assert.deepEqual(resolveClasses('CN1ABC', ['CN1A', 'CN1B', 'CN1C']), ['CN1A', 'CN1B', 'CN1C'])
  // hai tiểu đoàn dùng chung một sheet: "TCM" phải gắn đúng với ĐH30 hoặc ĐH31
  assert.deepEqual(resolveClasses('ĐH30PKB+TCM', ['ĐH31TCM', 'ĐH30TCM']), ['ĐH30TCM'])
})

test('chuẩn hóa tên giảng viên viết "V.Đông" / "V. Đông" / thừa khoảng trắng', () => {
  assert.equal(normName('V.Đông'), 'V. Đông')
  assert.equal(normName(' K.Hoà '), 'K. Hoà')
  assert.equal(normName('Thành Nhân '), 'Thành Nhân')
  assert.equal(normName('Đ. Hiệp'), 'Đ. Hiệp')
})

test('môn chia phần 1/2 cùng một mã: gộp tên và giảng viên cho lớp', () => {
  const s = sched('ĐH32 (d28) ')
  const sub = subjectOf(s, '3335', 'ĐH32LQA')!
  assert.equal(sub.name, 'Thể thao QS 2')
  assert.deepEqual(new Set(sub.lecturers), new Set(['V. Tôn', 'V. Tuấn'])) // cả hai giảng viên của hai phần
  // danh sách môn của lớp vẫn liệt kê riêng từng phần
  assert.equal(classSubjects(s, 'ĐH32LQA').filter((x) => x.code === '3335').length, 2)
})

test('danh mục kiểu "Mã" + "Đối tượng" (QK-QL) đọc đúng GV và lớp', () => {
  const s = sched('QK-QL (d18)')
  const sub = subjectOf(s, '3162', 'QL15')!
  assert.equal(sub.lecturers[0], 'V. Sơn')
  assert.equal(sub.assistants[0], 'V. Đông')
  assert.deepEqual(subjectOf(s, '5864', 'QK20')!.classes, ['QK20'])
})

test('mã thiếu trong danh mục của lịch được gợi ý tên từ danh mục khác (chỉ khi mọi nơi cùng tên)', () => {
  const s = sched('QK-QL (d18)')
  const v = viewForClass(s, 'QL18').find((x) => x.code === '2231')!
  assert.ok(v.subjectName && v.subjectName.length > 3)
  assert.equal(v.lecturers, undefined) // không bịa giảng viên
  const v2 = viewForClass(sched('DH31-2 (d30)'), 'ĐH31PKA').find((x) => x.code === '8362')!
  assert.equal(v2.subjectName, undefined) // không danh mục nào có mã này → không đoán
})

test('giảng viên dạy nhiều tiểu đoàn: gộp các lịch, không trùng dòng, có đủ các đơn vị', () => {
  const m = mergedSchedule(set)
  const info = lecturerNames(m).find((l) => l.name === 'Xuân Hoà')!
  assert.ok(info.units.length >= 2, 'Xuân Hoà dạy ở ít nhất 2 tiểu đoàn: ' + info.units.join(', '))
  const v = viewForLecturer(m, 'Xuân Hoà')
  assert.ok(v.length > 0)
  const prefixes = new Set(v.flatMap((x) => x.classes.map((c) => c.slice(0, 4))))
  assert.ok(prefixes.has('ĐH30') && prefixes.has('ĐH31'), [...prefixes].join(','))
  const keys = new Set<string>()
  for (const x of v) {
    const k = `${x.date}|${x.period}|${x.code}${x.suffix}`
    assert.ok(!keys.has(k), 'trùng ' + k)
    keys.add(k)
  }
  assert.equal(m.meta.firstDate, '2026-08-03')
  assert.equal(m.meta.lastDate, '2027-03-14')
})

test('lớp TCM xuất hiện ở hai sheet lịch giống hệt nhau: giảng viên không bị trùng buổi', () => {
  const m = mergedSchedule(set)
  const names = lecturerNames(m).filter((l) => l.units.length)
  const tcm = names.find((l) => viewForLecturer(m, l.name).some((x) => x.classes.some((c) => c.endsWith('TCM'))))!
  const v = viewForLecturer(m, tcm.name).filter((x) => x.classes.some((c) => c.endsWith('TCM')))
  const keys = v.map((x) => `${x.date}|${x.period}|${x.code}${x.suffix}`)
  assert.equal(new Set(keys).size, keys.length)
})

test('đóng gói/khôi phục: giữ nguyên toàn bộ ô và nhỏ hơn nhiều lần; đọc được định dạng cũ', () => {
  const withSource: ScheduleSet = { version: 2, schedules: set.schedules.map((schedule) => ({ ...schedule, meta: { ...schedule.meta, sourceFile: 'lich-tieu-doan-20.xlsx' }, subjects: schedule.subjects.map((subject) => ({ ...subject, sourceFile: 'lich-tieu-doan-20.xlsx' })) })) }
  const json = JSON.stringify(packSet(withSource))
  assert.ok(json.length < JSON.stringify(withSource).length / 4, 'đóng gói phải nhỏ hơn ít nhất 4 lần')
  assert.ok(json.length < 2_000_000, 'phải nằm gọn trong giới hạn localStorage')
  const back = unpackSet(JSON.parse(json))!
  assert.equal(back.schedules.length, 8)
  back.schedules.forEach((b, i) => {
    const a = withSource.schedules[i]!
    assert.equal(b.meta.sourceFile, 'lich-tieu-doan-20.xlsx')
    assert.equal(b.subjects[0]?.sourceFile, 'lich-tieu-doan-20.xlsx')
    assert.deepEqual(b.sessions, a.sessions)
    assert.deepEqual(b.subjects, a.subjects)
    assert.deepEqual(b.days, a.days)
    assert.deepEqual(b.codeNames, a.codeNames)
  })
  // định dạng cũ (một lịch, chưa đóng gói) vẫn được nhận
  const old = unpackSet(JSON.parse(JSON.stringify(set.schedules[0])))!
  assert.equal(old.schedules.length, 1)
  assert.equal(old.schedules[0]!.sessions.length, set.schedules[0]!.sessions.length)
  // dữ liệu hỏng không làm ứng dụng sập
  assert.equal(unpackSet({ version: 2, schedules: [{ cells: { data: [1, 2, 3] } }] }), null)
  assert.equal(unpackSet(null), null)
  assert.equal(unpackSet('rác'), null)
})

test('bảng tổng hợp mã môn: phát hiện mã trùng tên khác môn và mã thiếu danh mục', () => {
  const m = buildMasterCatalog(set)
  const byCode = new Map(m.map((e) => [e.code, e]))
  assert.equal(m.length, 81) // 80 mã trong danh mục + mã 8362 chỉ có trong lịch
  assert.deepEqual(m.filter((e) => e.conflict).map((e) => e.code), ['4135', '5632', '5864', '9362'])
  assert.equal(byCode.get('5432')!.conflict, false) // "Tư tưởng HCM" = "Tư tưởng Hồ Chí Minh": chỉ khác cách viết
  // cùng mã 4135 nhưng hai môn khác nhau, mỗi tên gắn đúng sheet dùng nó
  const c = byCode.get('4135')!
  assert.deepEqual(new Set(c.names.map((n) => n.name)), new Set(['Công nghệ thông tin', 'Xây dựng kế hoạch CĐS']))
  assert.deepEqual(c.names.find((n) => n.name === 'Xây dựng kế hoạch CĐS')!.sheets, ['CN1 (d20)'])
  // mã có trong lịch nhưng không có trong danh mục nào
  const miss = m.filter((e) => e.inGrid && !e.names.length)
  assert.deepEqual(miss.map((e) => e.code), ['8362'])
  assert.ok(miss[0]!.sessions > 0)
  // số buổi đã bỏ trùng giữa các sheet (lớp TCM nằm ở hai sheet)
  const uniq = new Set<string>()
  for (const sc of set.schedules) for (const x of sc.sessions) if (x.kind === 'subject') uniq.add(`${x.cls}|${x.date}|${x.period}|${x.raw}`)
  assert.equal(m.reduce((n, e) => n + e.sessions, 0), uniq.size)
  // xuất bảng
  const rows = masterToRows(m)
  assert.equal(rows.length, 82)
  assert.ok(rows.every((r) => r.length === 9))
  assert.equal(rows.find((r) => r[0] === '4135')![2], 'Trùng mã, khác môn')
  assert.equal(rows.find((r) => r[0] === '8362')![2], 'Thiếu trong danh mục')
})

test('tên dự phòng theo mã: so theo tên gốc; mã bị dùng cho nhiều môn thì KHÔNG dùng', () => {
  const s = sched('ĐH32 (d28) ')
  assert.equal(s.codeNames!['3335'], 'Thể thao QS 2') // hai phần P1/P2 khác tên đầy đủ nhưng cùng tên gốc
  assert.ok(/Tư tưởng/.test(s.codeNames!['5432']!)) // chỉ khác cách viết HCM
  for (const code of ['4135', '5632', '5864', '9362']) assert.equal(s.codeNames![code], undefined, code)
  assert.equal(s.codeNames!['8362'], undefined)
  // đánh dấu tên suy ra từ mã để giao diện nói rõ
  const v = viewForClass(sched('QK-QL (d18)'), 'QL18').find((x) => x.code === '2231')!
  assert.equal(v.nameGuess, true)
  const ok = viewForClass(sched('QK-QL (d18)'), 'QL15').find((x) => x.code === '3162')!
  assert.equal(ok.nameGuess, false)
})


test('gợi ý học bù chỉ lấy cùng môn, lớp khác và buổi từ ngày đã chọn trở đi', () => {
  let found: { scheduleIndex: number; cls: string; name: string; candidates: ReturnType<typeof findMakeupCandidates> } | null = null
  for (let scheduleIndex = 0; scheduleIndex < set.schedules.length && !found; scheduleIndex++) {
    const schedule = set.schedules[scheduleIndex]!
    for (const cls of schedule.classes) {
      for (const subject of classSubjects(schedule, cls)) {
        const candidates = findMakeupCandidates(set, scheduleIndex, cls, subject.code, subject.name, '2026-10-01')
        if (candidates.length) {
          found = { scheduleIndex, cls, name: subject.name, candidates }
          break
        }
      }
      if (found) break
    }
  }
  assert.ok(found, 'fixture nhiều lịch cần có môn có thể học bù ở lớp khác')
  const ownSessions = set.schedules[found!.scheduleIndex]!.sessions.filter((session) => session.cls === found!.cls)
  for (const candidate of found!.candidates) {
    assert.ok(candidate.date >= '2026-10-01')
    assert.ok(candidate.className !== found!.cls || candidate.scheduleIndex !== found!.scheduleIndex)
    assert.equal(candidate.subjectName, found!.name)
    const candidateStart = Number(candidate.period.match(/\d+/)?.[0] ?? -1)
    const candidateEnd = Number(candidate.period.match(/\d+/g)?.at(-1) ?? -1)
    assert.ok(!ownSessions.some((own) => {
      if (own.date !== candidate.date) return false
      const ownStart = Number(own.period.match(/\d+/)?.[0] ?? -1)
      const ownEnd = Number(own.period.match(/\d+/g)?.at(-1) ?? -1)
      return candidateStart >= 0 && ownStart >= 0 && candidateStart <= ownEnd && ownStart <= candidateEnd
    }), 'không gợi ý buổi trùng tiết với lịch lớp của học viên')
  }
})
