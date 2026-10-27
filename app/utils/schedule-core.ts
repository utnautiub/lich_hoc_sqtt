/**
 * schedule-core.ts — phần lõi xử lý lịch huấn luyện (thuần TypeScript, không phụ thuộc Nuxt/Vue/SheetJS).
 *
 * Đầu vào là dạng mảng 2 chiều + danh sách ô gộp (đúng dạng SheetJS trả về qua
 * `sheet_to_json(ws, { header: 1 })` và `ws['!merges']`), nên có thể kiểm thử bằng Node thuần.
 * Chỉ dùng cú pháp TypeScript "xóa được" (không enum, không parameter property) để chạy được
 * bằng `node --experimental-strip-types`.
 */

// ───────────────────────── Kiểu dữ liệu ─────────────────────────

export type Cell = string | number | boolean | null | undefined

export interface Merge {
  s: { r: number; c: number }
  e: { r: number; c: number }
}

export interface SheetInput {
  name: string
  rows: Cell[][]
  merges: Merge[]
  /** Sheet bị ẩn trong Excel — mặc định bị bỏ qua khi nhận diện. */
  hidden?: boolean
}

export interface Subject {
  id: string
  code: string
  name: string
  credits: number | null
  totalPeriods: number | null
  trainingPeriods: number | null
  lt: number | null
  tl: number | null
  thN: number | null
  thD: number | null
  bt: number | null
  chd: number | null
  selfStudy: number | null
  exam: number | null
  group: string
  classes: string[]
  lecturers: string[]
  assistants: string[]
  note: string
  /** Tiểu đoàn (lấy từ tiêu đề sheet lịch), dùng để phân biệt khi gộp nhiều lịch. */
  unit: string
  /** Tên sheet lịch mà môn này được gắn vào. */
  sheet: string
  /** Tên file Excel nguồn, có giá trị khi nhập nhiều workbook. */
  sourceFile?: string
}

export interface Session {
  date: string // YYYY-MM-DD
  period: string // '1-2' | '3-4' | '5-6' | '7-8' | '9' ...
  cls: string
  kind: 'subject' | 'event'
  raw: string
  code?: string
  suffix?: string
  text?: string
  note?: string
}

export interface DayInfo {
  date: string
  week: string
}

/** Giờ học mặc định theo thời khóa biểu chuẩn; người dùng có thể sửa hoặc để trống từng tiết. */
export const DEFAULT_PERIOD_TIMES: Record<string, string> = {
  '1-2': '06:45–08:20',
  '3-4': '08:25–10:00',
  '5-6': '10:05–11:40',
  '7-8': '13:45–15:20',
  '9': '15:25–16:10',
}

export interface ScheduleMeta {
  semester: string
  unit: string
  approvedOn: string
  gridSheet: string
  catalogSheet: string
  firstDate: string
  lastDate: string
  importedAt: string
  /** Tên file Excel nguồn, được gắn khi nhập nhiều tệp. */
  sourceFile?: string
}

export interface ScheduleData {
  version: 1
  meta: ScheduleMeta
  classes: string[]
  periods: string[]
  days: DayInfo[]
  legend: Record<string, string>
  subjects: Subject[]
  sessions: Session[]
  warnings: string[]
  /** Tên môn theo mã (từ mọi danh mục trong file) — chỉ dùng khi danh mục của lịch này thiếu mã đó. */
  codeNames?: Record<string, string>
}

export interface ViewSession {
  date: string
  period: string
  classes: string[]
  kind: 'subject' | 'event'
  code?: string
  suffix?: string
  text?: string
  note?: string
  subjectName?: string
  /** true nếu tên môn suy ra từ mã (danh mục của lịch này thiếu mã đó). */
  nameGuess?: boolean
  lecturers?: string[]
  assistants?: string[]
  roles?: Array<'GV1' | 'GV2'>
  /** Buổi học bù do học viên tự thêm; không thay đổi dữ liệu lịch gốc. */
  isMakeup?: boolean
  makeupClass?: string
  makeupUnit?: string
  makeupEntryId?: string
}

// ───────────────────────── Tiện ích chung ─────────────────────────

const CODE_RE = /^(\d{4})([A-ZĐ]*)$/
const collator = new Intl.Collator('vi')

export function norm(v: Cell): string {
  return v == null ? '' : String(v).replace(/\s+/g, ' ').trim()
}

function toNum(v: Cell): number | null {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Bỏ dấu + chữ thường, dùng để tìm kiếm không phân biệt dấu. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

function pad(n: number): string {
  return n < 10 ? '0' + n : String(n)
}

export function parseISO(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number)
  return { y: y as number, m: m as number, d: d as number }
}

export function toISO(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`
}

export function addDays(iso: string, n: number): string {
  const { y, m, d } = parseISO(iso)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return toISO(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

export function diffDays(a: string, b: string): number {
  const pa = parseISO(a)
  const pb = parseISO(b)
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000)
}

/** 0 = Thứ Hai … 6 = Chủ nhật */
export function weekdayIndex(iso: string): number {
  const { y, m, d } = parseISO(iso)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

export const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']

export function formatVN(iso: string): string {
  const { y, m, d } = parseISO(iso)
  return `${pad(d)}/${pad(m)}/${y}`
}

export function formatShort(iso: string): string {
  const { m, d } = parseISO(iso)
  return `${pad(d)}/${pad(m)}`
}

/** Ngày theo giờ địa phương của thiết bị (không dùng UTC để tránh lệch ngày). */
export function todayISO(now: Date = new Date()): string {
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/** Số tiết của một ô: '1-2' → 2, '9' → 1. */
export function periodLength(p: string): number {
  const m = /^(\d+)-(\d+)$/.exec(p)
  return m ? Number(m[2]) - Number(m[1]) + 1 : 1
}

export function periodLabel(p: string): string {
  return 'Tiết ' + p
}

// ───────────────────────── Ô gộp ─────────────────────────

/** Sao chép lưới và điền giá trị ô trái-trên của mỗi vùng gộp vào toàn bộ vùng. */
function buildGrid(input: SheetInput): Cell[][] {
  const g: Cell[][] = input.rows.map((r) => r.slice())
  for (const m of input.merges) {
    const top = g[m.s.r]?.[m.s.c]
    if (top == null || top === '') continue
    if ((m.e.r - m.s.r + 1) * (m.e.c - m.s.c + 1) > 100000) continue
    for (let r = m.s.r; r <= m.e.r; r++) {
      const row = (g[r] ??= [])
      for (let c = m.s.c; c <= m.e.c; c++) {
        if (row[c] == null || row[c] === '') row[c] = top
      }
    }
  }
  return g
}

// ───────────────────────── Nhận diện sheet ─────────────────────────

export interface DetectResult {
  grids: Array<{ name: string; codedCells: number }>
  catalogs: Array<{ name: string; subjects: number }>
}

const CODE_HEADERS = new Set(['ky hieu', 'ki hieu', 'ma', 'ma mon', 'ma hp', 'ma hoc phan'])

/** Khóa so sánh tiêu đề cột: bỏ dấu, chữ thường, gộp khoảng trắng. */
function hkey(v: Cell): string {
  return fold(norm(v)).replace(/\s+/g, ' ')
}

function isCatalogHeader(row: Cell[] | undefined): boolean {
  const keys = (row ?? []).map(hkey)
  return keys.some((k) => CODE_HEADERS.has(k)) && keys.some((k) => k.startsWith('ten '))
}

function hasLopHeader(rows: Cell[][]): boolean {
  return rows.some((row) => row.some((v) => norm(v).toUpperCase() === 'LỚP'))
}

function countCoded(rows: Cell[][]): number {
  let n = 0
  for (const row of rows) {
    for (const v of row) {
      if (v != null && CODE_RE.test(norm(v).replace(/\s+/g, '').toUpperCase())) n++
    }
  }
  return n
}

/**
 * Tìm các sheet "lưới lịch" (có hàng tiêu đề LỚP + nhiều ô mã môn) và "danh mục môn học"
 * (có hàng tiêu đề gồm cột mã/ký hiệu và cột tên). Bỏ qua sheet ẩn. Sắp xếp từ nhiều dữ liệu nhất.
 */
export function detectSheets(inputs: SheetInput[]): DetectResult {
  const grids: DetectResult['grids'] = []
  const catalogs: DetectResult['catalogs'] = []
  for (const s of inputs) {
    if (s.hidden) continue
    if (hasLopHeader(s.rows)) {
      const coded = countCoded(s.rows)
      if (coded >= 10) grids.push({ name: s.name, codedCells: coded })
    }
    if (s.rows.some(isCatalogHeader)) {
      let n = 0
      try {
        n = parseCatalogSheet(s).subjects.length
      } catch {
        n = 0
      }
      catalogs.push({ name: s.name, subjects: n })
    }
  }
  grids.sort((a, b) => b.codedCells - a.codedCells)
  catalogs.sort((a, b) => b.subjects - a.subjects)
  return { grids, catalogs }
}

// ───────────────────────── Đọc sheet lưới lịch ─────────────────────────

export interface GridResult {
  classes: string[]
  periods: string[]
  days: DayInfo[]
  sessions: Session[]
  warnings: string[]
  semester: string
  unit: string
  approvedOn: string
}

function findText(rows: Cell[][], re: RegExp, maxRows = 12): string {
  for (let r = 0; r < Math.min(rows.length, maxRows); r++) {
    for (const v of rows[r] ?? []) {
      const m = re.exec(norm(v))
      if (m) return m[0]
    }
  }
  return ''
}

export function parseGridSheet(input: SheetInput): GridResult {
  const g = buildGrid(input)
  const warnings: string[] = []
  const get = (r: number, c: number): Cell => g[r]?.[c]

  // 1) hàng tiêu đề "LỚP" và các khối (mỗi khối ≈ 4 tuần nằm ngang)
  let hr = -1
  for (let r = 0; r < g.length; r++) {
    if ((g[r] ?? []).some((v) => norm(v).toUpperCase() === 'LỚP')) {
      hr = r
      break
    }
  }
  if (hr < 0) throw new Error('Không tìm thấy hàng tiêu đề "LỚP" trong sheet lịch.')
  const starts: number[] = []
  ;(g[hr] ?? []).forEach((v, c) => {
    if (norm(v).toUpperCase() === 'LỚP') starts.push(c)
  })

  // 2) hàng ngày (nhiều ô số) và hàng tuần ("TUẦN n")
  let dayRow = -1
  for (let r = hr + 1; r <= hr + 6 && r < g.length; r++) {
    const n = (g[r] ?? []).filter((v) => {
      const x = toNum(v)
      return x != null && Number.isInteger(x) && x >= 1 && x <= 31
    }).length
    if (n >= 7) {
      dayRow = r
      break
    }
  }
  if (dayRow < 0) throw new Error('Không tìm thấy hàng ngày (số 1–31) bên dưới hàng "LỚP".')
  let weekRow = -1
  for (let r = hr; r < dayRow; r++) {
    if ((g[r] ?? []).some((v) => /^TUẦN\s*\d+/i.test(norm(v)))) {
      weekRow = r
      break
    }
  }

  // 3) các cột ngày theo từng khối
  const maxCol = Math.max(...g.map((r) => r.length))
  const dayCols: Array<{ c: number; day: number }> = []
  starts.forEach((s, bi) => {
    const end = starts[bi + 1] ?? maxCol
    for (let c = s + 2; c < end; c++) {
      const x = toNum(get(dayRow, c))
      if (x != null && Number.isInteger(x) && x >= 1 && x <= 31) dayCols.push({ c, day: x })
    }
  })
  if (!dayCols.length) throw new Error('Không có cột ngày nào trong sheet lịch.')

  // 4) neo ngày đầu tiên từ nhãn "THÁNG m - yyyy" đầu tiên (các nhãn sau có thể sai năm trong file)
  let label: RegExpExecArray | null = null
  for (const v of g[hr] ?? []) {
    label = /TH[ÁA]NG\s*(\d{1,2})\s*[-–/]\s*(\d{4})/i.exec(norm(v))
    if (label) break
  }
  if (!label) throw new Error('Không tìm thấy nhãn "THÁNG m - năm" ở đầu sheet lịch để xác định ngày bắt đầu.')
  let y = Number(label[2])
  let m = Number(label[1])
  const d0 = (dayCols[0] as { day: number }).day
  if (d0 >= 20) {
    m -= 1
    if (m === 0) {
      m = 12
      y -= 1
    }
  }
  let cur = toISO(y, m, d0)

  // 5) gán ngày liên tiếp cho từng cột, kiểm tra khớp với số ngày ghi trong ô
  const colDate = new Map<number, string>()
  const days: DayInfo[] = []
  let lastWeek = ''
  for (const { c, day } of dayCols) {
    if (parseISO(cur).d !== day) {
      let fixed = ''
      for (let k = -3; k <= 3; k++) {
        const cand = addDays(cur, k)
        if (parseISO(cand).d === day) {
          fixed = cand
          break
        }
      }
      warnings.push(`Cột ${c + 1}: ô ghi ngày ${day} nhưng suy ra ${cur}` + (fixed ? `; đã chỉnh về ${fixed}.` : '.'))
      if (fixed) cur = fixed
    }
    if (weekRow >= 0) {
      const w = /^TUẦN\s*\d+/i.exec(norm(get(weekRow, c)))
      if (w) lastWeek = norm(w[0]).toUpperCase()
    }
    colDate.set(c, cur)
    days.push({ date: cur, week: lastWeek })
    cur = addDays(cur, 1)
  }

  // 6) các hàng lớp × tiết (tên lớp + nhãn tiết ở khối đầu tiên)
  const s0 = starts[0] as number
  const rowInfo: Array<{ r: number; cls: string; period: string }> = []
  const classes: string[] = []
  const periods: string[] = []
  for (let r = dayRow + 1; r < g.length; r++) {
    const cls = norm(get(r, s0))
    const pl = norm(get(r, s0 + 1))
    if (!cls || cls.toUpperCase() === 'LỚP' || !/^\d+(\s*\.\s*\d+)?$/.test(pl)) continue
    const period = pl.replace(/\s*\.\s*/, '-')
    rowInfo.push({ r, cls, period })
    if (!classes.includes(cls)) classes.push(cls)
    if (!periods.includes(period)) periods.push(period)
  }

  // 7) các buổi học / sự kiện
  const sessions: Session[] = []
  for (const { r, cls, period } of rowInfo) {
    for (const { c } of dayCols) {
      const v = get(r, c)
      if (v == null) continue
      const t = String(v).trim()
      if (!t) continue
      const date = colDate.get(c) as string
      const cm = CODE_RE.exec(t.replace(/\s+/g, '').toUpperCase())
      if (cm) {
        sessions.push({
          date,
          period,
          cls,
          kind: 'subject',
          raw: (cm[1] as string) + (cm[2] as string),
          code: cm[1] as string,
          suffix: cm[2] as string,
        })
      } else {
        const lines = t.split(/\r?\n/).map(norm).filter(Boolean)
        sessions.push({
          date,
          period,
          cls,
          kind: 'event',
          raw: lines.join(' '),
          text: lines[0] ?? t,
          note: lines.slice(1).join(' ') || undefined,
        })
      }
    }
  }

  return {
    classes,
    periods,
    days,
    sessions,
    warnings,
    semester: findText(g, /Học kỳ\s*(?:\d+|I{1,3})\s*năm học\s*\d{4}\s*-\s*\d{4}/i),
    unit: findText(g, /Tiểu đoàn\s*\d+/i),
    approvedOn: findText(g, /Ngày\s*\d*\s*tháng\s*\d+\s*năm\s*\d{4}/i),
  }
}

// ───────────────────────── Đọc sheet danh mục môn học ─────────────────────────

export interface CatalogResult {
  subjects: Subject[]
  legend: Record<string, string>
  warnings: string[]
}

/** Tên giảng viên: gộp khoảng trắng, chuẩn hóa "V.Đông" và "V. Đông" thành một dạng "V. Đông". */
export function normName(s: string): string {
  return norm(s).replace(/\.\s*/g, '. ').replace(/\s+/g, ' ').trim()
}

function splitNames(v: Cell): string[] {
  return norm(v)
    .split(/[,;/]+/)
    .map(normName)
    .filter(Boolean)
}

interface ColMap {
  code: number
  name: number
  credits?: number
  total?: number
  training?: number
  lt?: number
  tl?: number
  thN?: number
  thD?: number
  bt?: number
  chd?: number
  selfStudy?: number
  exam?: number
  group?: number
  gv1?: number
  gv2?: number
}

/** Ánh xạ cột theo TÊN TIÊU ĐỀ (không theo vị trí cố định) vì mỗi sheet danh mục sắp xếp cột khác nhau. */
function mapColumns(row: Cell[]): ColMap | null {
  const m: Partial<ColMap> = {}
  const th: number[] = []
  row.forEach((v, c) => {
    const k = hkey(v)
    if (!k) return
    if (CODE_HEADERS.has(k)) m.code ??= c
    else if (k.startsWith('ten ')) m.name ??= c
    else if (['so tc', 'tc', 'tin chi', 'so tin chi'].includes(k)) m.credits ??= c
    else if (['so tiet', 'tong so tiet'].includes(k)) m.total ??= c
    else if (k === 'so tiet hl') m.training ??= c
    else if (['lt', 'len lop'].includes(k)) m.lt ??= c
    else if (['tl', 'tl bt', 'tl, bt', 'tl/bt'].includes(k)) m.tl ??= c
    else if (k === 'thn') m.thN ??= c
    else if (k === 'thd') m.thD ??= c
    else if (k === 'th') th.push(c)
    else if (['bt', 'bt (tn)', 'bt tn', 'bt, tn'].includes(k)) m.bt ??= c
    else if (['hoc chd', 'hoc co hd', 'hoc co huong dan'].includes(k)) m.chd ??= c
    else if (['thi (kt)', 'thi', 'kt, dg', 'kt dg'].includes(k)) m.exam ??= c
    else if (k === 'tu hoc') m.selfStudy ??= c
    else if (['khoi hoc', 'doi tuong', 'khoi'].includes(k)) m.group ??= c
    else if (k === 'giang vien 1') m.gv1 ??= c
    else if (k === 'giang vien 2') m.gv2 ??= c
  })
  if (m.code == null || m.name == null) return null
  if (m.thN == null && th.length) m.thN = th[0]
  if (m.thD == null && th.length > 1) m.thD = th[1]
  return m as ColMap
}

/** Cách đọc "khối học" khi chưa biết danh sách lớp thật: tiền tố + các chữ cái (ĐB7AB → ĐB7A, ĐB7B). */
function fallbackClasses(group: string): string[] {
  const gm = /^(.*?\d)([A-Z]+)$/.exec(group)
  return gm ? (gm[2] as string).split('').map((l) => (gm[1] as string) + l) : group ? [group] : []
}

/**
 * Chuyển chuỗi "khối học / đối tượng" thành danh sách lớp CÓ THẬT trong sheet lịch. Hỗ trợ các kiểu:
 * "ĐB7AB", "CN1ABC", "ĐH30LQAB", "ĐH31LQAH", "ĐH30TCM", "QL15, QK20", "ĐH32LQA,D".
 * Chữ cái/lớp không có trong sheet lịch này bị bỏ qua (vì thuộc sheet lịch khác).
 */
export function resolveClasses(group: string, known: string[]): string[] {
  const up = (x: string) => x.toUpperCase()
  const byUp = new Map(known.map((k) => [up(k), k]))
  const prefixes = new Set<string>()
  const bases = new Set<string>()
  for (const k of known) {
    for (let cut = 1; cut <= 3; cut++) if (k.length - cut >= 2) prefixes.add(up(k.slice(0, k.length - cut)))
    const bm = /^(.*\d)/.exec(up(k))
    if (bm) bases.add(bm[1] as string)
  }
  const prefixList = [...prefixes].sort((a, b) => b.length - a.length)
  const baseList = [...bases].sort((a, b) => b.length - a.length)
  // khớp lỏng: bỏ "LQ" (vd "ĐH32HQ" trong danh mục = lớp "ĐH32LQHQ" trong lịch); bỏ qua nếu gây nhập nhằng
  const loose = new Map<string, string | null>()
  for (const k of known) {
    const key = up(k).replace(/LQ/g, '')
    loose.set(key, loose.has(key) ? null : k)
  }
  const out: string[] = []
  const add = (k: string | undefined) => {
    if (k && !out.includes(k)) out.push(k)
  }
  let lastPrefix = ''
  let curBase = '' // tiền tố gốc của token gần nhất (vd "ĐH30" trong "ĐH30PKB+TCM") để gắn đúng cho các token viết tắt
  for (const raw of group.split(/[,;/+\s]+/)) {
    const p = up(raw.trim())
    if (!p) continue
    curBase = baseList.find((b) => p.startsWith(b)) ?? curBase
    const direct = byUp.get(p)
    if (direct) {
      add(direct)
      lastPrefix = p.slice(0, -1)
      continue
    }
    let done = false
    for (const pr of prefixList) {
      if (!p.startsWith(pr) || p.length <= pr.length) continue
      const rest = p.slice(pr.length)
      const whole = byUp.get(pr + rest)
      if (whole) {
        add(whole)
        done = true
      } else {
        const hits = [...rest].map((ch) => byUp.get(pr + ch)).filter(Boolean)
        if (hits.length) {
          hits.forEach(add)
          done = true
        }
      }
      if (done) {
        lastPrefix = pr
        break
      }
    }
    if (!done && p.length <= 4) {
      // viết tắt theo ngữ cảnh: "ĐH32LQA,D" → D tiếp nối tiền tố trước đó; "ĐH31TCM, HQ" → HQ gắn với gốc "ĐH31"
      const tries = [lastPrefix, curBase, ...baseList].filter(Boolean)
      for (const t of tries) {
        const k = byUp.get(t + p)
        if (k) {
          add(k)
          done = true
          break
        }
      }
    }
    if (!done) {
      const k = loose.get(p.replace(/LQ/g, ''))
      if (k) add(k)
    }
  }
  return out
}

export function parseCatalogSheet(input: SheetInput, knownClasses?: string[]): CatalogResult {
  const g = buildGrid(input)
  const subjects: Subject[] = []
  const legend: Record<string, string> = {}
  const warnings: string[] = []
  let map: ColMap | null = null
  for (let r = 0; r < g.length; r++) {
    const row = g[r] ?? []
    if (isCatalogHeader(row)) {
      map = mapColumns(row)
      if (map && map.group == null) warnings.push(`Danh mục "${input.name}": không có cột "KHỐI HỌC"/"Đối tượng" nên không biết môn nào của lớp nào.`)
      continue
    }
    if (!map) continue
    const cell = (i: number | undefined): Cell => (i == null ? null : row[i])
    const code = norm(cell(map.code))
    if (/^\d{4}$/.test(code)) {
      const group = norm(cell(map.group))
      const classes = knownClasses ? resolveClasses(group, knownClasses) : fallbackClasses(group)
      subjects.push({
        id: `${code}|${group}|${r}`,
        code,
        name: norm(cell(map.name)),
        credits: toNum(cell(map.credits)),
        totalPeriods: toNum(cell(map.total)),
        trainingPeriods: toNum(cell(map.training)),
        lt: toNum(cell(map.lt)),
        tl: toNum(cell(map.tl)),
        thN: toNum(cell(map.thN)),
        thD: toNum(cell(map.thD)),
        bt: toNum(cell(map.bt)),
        chd: toNum(cell(map.chd)),
        selfStudy: toNum(cell(map.selfStudy)),
        exam: toNum(cell(map.exam)),
        group,
        classes,
        lecturers: splitNames(cell(map.gv1)),
        assistants: splitNames(cell(map.gv2)),
        note: '',
        unit: '',
        sheet: '',
      })
    } else if (/^[A-ZĐ]{1,3}$/.test(code) && norm(cell(map.name))) {
      legend[code] = norm(cell(map.name))
    }
  }
  if (!subjects.length) warnings.push(`Danh mục "${input.name}": không đọc được môn học nào.`)
  return { subjects, legend, warnings }
}

// ───────────────────────── Ghép thành dữ liệu lịch ─────────────────────────

/** Chú giải dự phòng khi sheet danh mục không có (theo quy ước chung của các file lịch). */
const DEFAULT_LEGEND: Record<string, string> = {
  CC: 'CHÀO CỜ',
  T: 'TỰ HỌC',
  K: 'THI, KIỂM TRA',
  H: 'THỰC HÀNH',
  Đ: 'TẬP ĐÊM',
}

function assemble(gridName: string, catalogName: string, gr: GridResult, cr: CatalogResult, importedAt: string, codeNames?: Record<string, string>): ScheduleData {
  const warnings = [...gr.warnings, ...cr.warnings]
  const unit = gr.unit
  // chỉ giữ các môn thuộc ít nhất một lớp của sheet lịch này (các dòng khác thuộc sheet lịch khác)
  const subjects = cr.subjects.filter((x) => x.classes.length > 0).map((x) => ({ ...x, id: `${gridName}|${x.id}`, unit, sheet: gridName }))

  // đối chiếu: mã môn trong lưới phải có trong danh mục cho đúng lớp đó
  const known = new Set<string>()
  for (const x of subjects) for (const c of x.classes) known.add(`${x.code}|${c}`)
  const missing = new Set<string>()
  for (const ss of gr.sessions) {
    if (ss.kind === 'subject' && !known.has(`${ss.code}|${ss.cls}`)) missing.add(`${ss.code} (${ss.cls})`)
  }
  if (missing.size) warnings.push(`Mã môn có trong lịch nhưng không có trong danh mục: ${[...missing].join(', ')}.`)

  return {
    version: 1,
    meta: {
      semester: gr.semester,
      unit,
      approvedOn: gr.approvedOn,
      gridSheet: gridName,
      catalogSheet: catalogName,
      firstDate: gr.days[0]?.date ?? '',
      lastDate: gr.days[gr.days.length - 1]?.date ?? '',
      importedAt,
    },
    classes: gr.classes,
    periods: gr.periods,
    days: gr.days,
    legend: { ...DEFAULT_LEGEND, ...cr.legend },
    subjects,
    sessions: gr.sessions,
    warnings,
    codeNames,
  }
}

/** Gộp kết quả của nhiều sheet danh mục (một lịch có thể cần nhiều danh mục bổ sung cho nhau). */
function combineCatalogs(list: CatalogResult[]): CatalogResult {
  if (list.length === 1) return list[0] as CatalogResult
  const seen = new Set<string>()
  const subjects: Subject[] = []
  const legend: Record<string, string> = {}
  const warnings: string[] = []
  for (const c of list) {
    for (const x of c.subjects) {
      const key = [x.code, x.name, x.group, x.lecturers.join(','), x.assistants.join(','), x.totalPeriods].join('|')
      if (seen.has(key)) continue
      seen.add(key)
      subjects.push(x)
    }
    Object.assign(legend, c.legend)
    warnings.push(...c.warnings)
  }
  return { subjects, legend, warnings }
}

/** Tên gốc của môn: bỏ phần trong ngoặc ("Thể thao QS 2 (P1- Phần bơi)" → "Thể thao QS 2"). */
export function baseName(n: string): string {
  return norm((n.split('(')[0] as string) || n)
}

/** Khóa so sánh tên môn: bỏ dấu/hoa thường/phần trong ngoặc và đọc "HCM" là "Hồ Chí Minh". */
function nameKey(n: string): string {
  return fold(baseName(n)).replace(/\bhcm\b/g, 'ho chi minh').replace(/\s+/g, ' ').trim()
}

/**
 * Tên môn theo mã, dùng làm tên dự phòng. Chỉ giữ các mã mà MỌI danh mục đều gọi cùng một môn
 * (so sánh theo tên gốc, bỏ qua khác biệt chính tả/ngoặc); mã bị dùng cho các môn khác nhau thì bỏ qua.
 */
export function codeNameMap(catalogs: CatalogResult[]): Record<string, string> {
  const names = new Map<string, Map<string, { name: string; n: number }>>()
  for (const c of catalogs) {
    for (const x of c.subjects) {
      let byKey = names.get(x.code)
      if (!byKey) names.set(x.code, (byKey = new Map()))
      const k = nameKey(x.name)
      const e = byKey.get(k)
      if (e) e.n++
      else byKey.set(k, { name: baseName(x.name), n: 1 })
    }
  }
  const out: Record<string, string> = {}
  for (const [code, byKey] of names) {
    if (byKey.size !== 1) continue
    out[code] = ([...byKey.values()][0] as { name: string }).name
  }
  return out
}

export function buildSchedule(grid: SheetInput, catalog: SheetInput | SheetInput[], importedAt: string = new Date().toISOString(), codeNames?: Record<string, string>): ScheduleData {
  const cats = Array.isArray(catalog) ? catalog : [catalog]
  const gr = parseGridSheet(grid)
  const cr = combineCatalogs(cats.map((c) => parseCatalogSheet(c, gr.classes)))
  return assemble(grid.name, cats.map((c) => c.name).join(' + '), gr, cr, importedAt, codeNames)
}

// ───────────────────────── Nhãn hiển thị ─────────────────────────

const SUFFIX_LABEL: Record<string, string> = {
  '': 'Lên lớp',
  H: 'Thực hành',
  T: 'Tự học',
  K: 'Thi / Kiểm tra',
  Đ: 'Tập đêm',
}

export function suffixLabel(d: ScheduleData, s: string | undefined): string {
  const k = s ?? ''
  if (SUFFIX_LABEL[k]) return SUFFIX_LABEL[k] as string
  const l = d.legend[k]
  return l ? (l.split('(')[0] as string).trim() : k
}

/** Nhãn sự kiện: dùng chú giải của file nếu có (vd CC → CHÀO CỜ), ngược lại giữ nguyên chữ trong ô. */
export function eventLabel(d: ScheduleData, text: string): string {
  const l = d.legend[text.toUpperCase()]
  return l ? (l.split('(')[0] as string).trim() : text
}

// ───────────────────────── Truy vấn ─────────────────────────

const subjectIndexCache = new WeakMap<ScheduleData, Map<string, Subject>>()

/** Tên chung của các phần cùng một môn: "Thể thao QS 2 (P1- Phần bơi)" + "Thể thao QS 2 (P2)" → "Thể thao QS 2". */
function commonName(names: string[]): string {
  const bases = names.map((n) => n.split('(')[0]!.trim())
  return bases.every((b) => b === bases[0]) && bases[0] ? (bases[0] as string) : (names[0] as string)
}

function mergeParts(list: Subject[]): Subject {
  if (list.length === 1) return list[0] as Subject
  const uniq = (a: string[]) => [...new Set(a)]
  return {
    ...(list[0] as Subject),
    name: commonName(list.map((x) => x.name)),
    lecturers: uniq(list.flatMap((x) => x.lecturers)),
    assistants: uniq(list.flatMap((x) => x.assistants)),
  }
}

function subjectIndex(d: ScheduleData): Map<string, Subject> {
  let m = subjectIndexCache.get(d)
  if (!m) {
    const groups = new Map<string, Subject[]>()
    for (const s of d.subjects) {
      for (const c of s.classes) {
        const k = `${s.code}|${c}`
        const arr = groups.get(k)
        if (arr) arr.push(s)
        else groups.set(k, [s])
      }
    }
    m = new Map()
    for (const [k, list] of groups) m.set(k, mergeParts(list))
    subjectIndexCache.set(d, m)
  }
  return m
}

export function subjectOf(d: ScheduleData, code: string, cls: string): Subject | undefined {
  return subjectIndex(d).get(`${code}|${cls}`)
}

function periodOrder(d: ScheduleData, p: string): number {
  const i = d.periods.indexOf(p)
  return i < 0 ? 99 : i
}

function sortView(d: ScheduleData, v: ViewSession[]): ViewSession[] {
  return v.sort((a, b) => (a.date === b.date ? periodOrder(d, a.period) - periodOrder(d, b.period) : a.date < b.date ? -1 : 1))
}

/** Toàn bộ buổi học + sự kiện của một lớp (học viên). */
export function viewForClass(d: ScheduleData, cls: string): ViewSession[] {
  const out: ViewSession[] = []
  for (const s of d.sessions) {
    if (s.cls !== cls) continue
    if (s.kind === 'subject') {
      const sub = subjectOf(d, s.code as string, cls)
      out.push({
        date: s.date,
        period: s.period,
        classes: [cls],
        kind: 'subject',
        code: s.code,
        suffix: s.suffix,
        subjectName: sub?.name ?? d.codeNames?.[s.code as string],
        nameGuess: !sub && !!d.codeNames?.[s.code as string],
        lecturers: sub?.lecturers,
        assistants: sub?.assistants,
      })
    } else {
      out.push({ date: s.date, period: s.period, classes: [cls], kind: 'event', text: s.text, note: s.note })
    }
  }
  return sortView(d, out)
}

export interface LecturerInfo {
  name: string
  subjects: number
  units: string[]
}

/** Danh sách tên giảng viên (cả GV1 và GV2) lấy từ danh mục. */
export function lecturerNames(d: ScheduleData): LecturerInfo[] {
  const map = new Map<string, { ids: Set<string>; units: Set<string> }>()
  for (const s of d.subjects) {
    for (const n of [...s.lecturers, ...s.assistants]) {
      let e = map.get(n)
      if (!e) {
        e = { ids: new Set(), units: new Set() }
        map.set(n, e)
      }
      e.ids.add(s.id)
      if (s.unit) e.units.add(s.unit)
    }
  }
  return [...map.entries()]
    .map(([name, e]) => ({ name, subjects: e.ids.size, units: [...e.units].sort(collator.compare) }))
    .sort((a, b) => collator.compare(a.name, b.name))
}

export interface LecturerSubject {
  subject: Subject
  role: 'GV1' | 'GV2'
}

export function lecturerSubjects(d: ScheduleData, name: string): LecturerSubject[] {
  const out: LecturerSubject[] = []
  for (const s of d.subjects) {
    if (s.lecturers.includes(name)) out.push({ subject: s, role: 'GV1' })
    if (s.assistants.includes(name)) out.push({ subject: s, role: 'GV2' })
  }
  return out
}

/**
 * Các buổi của một giảng viên: lấy các (mã môn, lớp) mà người đó được phân công trong danh mục,
 * rồi lấy mọi ô tương ứng trong lưới lịch. Các lớp học chung cùng ngày/tiết/môn được gộp thành một dòng.
 * Lưu ý: lưới lịch không ghi giảng viên nào dạy từng tiết cụ thể.
 */
export function viewForLecturer(d: ScheduleData, name: string): ViewSession[] {
  const roles = new Map<string, Set<'GV1' | 'GV2'>>()
  for (const { subject, role } of lecturerSubjects(d, name)) {
    for (const c of subject.classes) {
      const k = `${subject.code}|${c}`
      if (!roles.has(k)) roles.set(k, new Set())
      ;(roles.get(k) as Set<'GV1' | 'GV2'>).add(role)
    }
  }
  const merged = new Map<string, ViewSession>()
  for (const s of d.sessions) {
    if (s.kind !== 'subject') continue
    const r = roles.get(`${s.code}|${s.cls}`)
    if (!r) continue
    const key = `${s.date}|${s.period}|${s.raw}`
    let v = merged.get(key)
    if (!v) {
      const sub = subjectOf(d, s.code as string, s.cls)
      v = {
        date: s.date,
        period: s.period,
        classes: [],
        kind: 'subject',
        code: s.code,
        suffix: s.suffix,
        subjectName: sub?.name,
        lecturers: sub?.lecturers,
        assistants: sub?.assistants,
        roles: [],
      }
      merged.set(key, v)
    }
    if (!v.classes.includes(s.cls)) v.classes.push(s.cls)
    for (const x of r) if (!(v.roles as Array<'GV1' | 'GV2'>).includes(x)) (v.roles as Array<'GV1' | 'GV2'>).push(x)
  }
  return sortView(d, [...merged.values()])
}

export interface SubjectStats {
  sessions: number
  scheduledPeriods: number
  bySuffix: Record<string, number>
  first?: string
  last?: string
}

export function subjectStats(view: ViewSession[], code: string): SubjectStats {
  const st: SubjectStats = { sessions: 0, scheduledPeriods: 0, bySuffix: {} }
  for (const v of view) {
    if (v.kind !== 'subject' || v.code !== code) continue
    st.sessions++
    st.scheduledPeriods += periodLength(v.period)
    const k = v.suffix ?? ''
    st.bySuffix[k] = (st.bySuffix[k] ?? 0) + 1
    if (!st.first || v.date < st.first) st.first = v.date
    if (!st.last || v.date > st.last) st.last = v.date
  }
  return st
}

export function classSubjects(d: ScheduleData, cls: string): Subject[] {
  return d.subjects.filter((s) => s.classes.includes(cls)).sort((a, b) => a.code.localeCompare(b.code))
}

// ───────────────────────── Tóm tắt ngày / tuần ─────────────────────────

export interface DayEvent {
  text: string
  label: string
  note?: string
  periods: string[]
  allDay: boolean
}

export interface DaySummary {
  date: string
  weekday: string
  week: string
  inRange: boolean
  events: DayEvent[]
  items: ViewSession[]
}

export function summarizeDay(d: ScheduleData, view: ViewSession[], date: string): DaySummary {
  const items: ViewSession[] = []
  const evMap = new Map<string, DayEvent>()
  for (const v of view) {
    if (v.date !== date) continue
    if (v.kind === 'subject') items.push(v)
    else {
      const k = v.text as string
      let e = evMap.get(k)
      if (!e) {
        e = { text: k, label: eventLabel(d, k), note: v.note, periods: [], allDay: false }
        evMap.set(k, e)
      }
      if (!e.periods.includes(v.period)) e.periods.push(v.period)
    }
  }
  const events = [...evMap.values()]
  for (const e of events) e.allDay = e.periods.length >= d.periods.length
  items.sort((a, b) => periodOrder(d, a.period) - periodOrder(d, b.period))
  const info = d.days.find((x) => x.date === date)
  return {
    date,
    weekday: WEEKDAYS[weekdayIndex(date)] as string,
    week: info?.week ?? '',
    inRange: date >= d.meta.firstDate && date <= d.meta.lastDate,
    events,
    items,
  }
}

/** Ngày thứ Hai (đầu tuần) trong lịch chứa `iso`, hoặc null nếu ngoài phạm vi. */
export function weekStartOf(d: ScheduleData, iso: string): string | null {
  if (!d.days.length) return null
  const first = (d.days[0] as DayInfo).date
  const n = diffDays(first, iso)
  if (n < 0 || n >= d.days.length) return null
  return addDays(first, Math.floor(n / 7) * 7)
}

export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function weekStarts(d: ScheduleData): Array<{ start: string; week: string }> {
  const out: Array<{ start: string; week: string }> = []
  for (let i = 0; i < d.days.length; i += 7) {
    const x = d.days[i] as DayInfo
    out.push({ start: x.date, week: x.week })
  }
  return out
}

// ───────────────────────── Lọc & xuất ─────────────────────────

export interface Filters {
  q: string
  code: string // 'all' hoặc mã môn
  suffixes: string[] // rỗng = tất cả; '' (lên lớp), 'H', 'T', 'K', 'Đ'
  from: string
  to: string
  includeEvents: boolean
}

export function filterView(v: ViewSession[], f: Filters): ViewSession[] {
  const q = fold(f.q.trim())
  return v.filter((x) => {
    if (x.kind === 'event') {
      if (!f.includeEvents) return false
      if (f.code !== 'all' || f.suffixes.length) return false
    } else {
      if (f.code !== 'all' && x.code !== f.code) return false
      if (f.suffixes.length && !f.suffixes.includes(x.suffix ?? '')) return false
    }
    if (f.from && x.date < f.from) return false
    if (f.to && x.date > f.to) return false
    if (q) {
      const hay = fold([x.code ?? '', x.subjectName ?? '', x.text ?? '', x.classes.join(' ')].join(' '))
      if (!hay.includes(q)) return false
    }
    return true
  })
}

/** Chặn CSV/Excel formula injection: ô bắt đầu bằng = + - @ hoặc tab/CR được thêm dấu ' phía trước. */
export function safeCell(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s
}

export function toCsv(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const t = safeCell(c)
          return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
        })
        .join(','),
    )
    .join('\r\n')
}

// ───────────────────────── Giờ học tự nhập ─────────────────────────

/** Đọc khoảng giờ người dùng tự nhập: "07:30–09:10", "7h30-9h10"… */
export function parseTimeRange(s: string): { start: string; end: string } | null {
  const m = /(\d{1,2})\s*[:hH]\s*(\d{2})?\s*[-–—]\s*(\d{1,2})\s*[:hH]\s*(\d{2})?/.exec(s)
  if (!m) return null
  const h1 = Number(m[1])
  const n1 = m[2] ? Number(m[2]) : 0
  const h2 = Number(m[3])
  const n2 = m[4] ? Number(m[4]) : 0
  if (h1 > 23 || h2 > 23 || n1 > 59 || n2 > 59) return null
  return { start: `${pad(h1)}:${pad(n1)}`, end: `${pad(h2)}:${pad(n2)}` }
}

// ───────────────────────── Lịch tháng ─────────────────────────

export interface MonthCell {
  date: string
  inMonth: boolean
  inRange: boolean
  sessions: number
  codes: string[]
  event: string
}

/** Các tháng (năm, tháng) mà lịch trải qua. */
export function monthsOf(d: ScheduleData): Array<{ year: number; month: number }> {
  if (!d.meta.firstDate) return []
  const a = parseISO(d.meta.firstDate)
  const b = parseISO(d.meta.lastDate)
  const out: Array<{ year: number; month: number }> = []
  let y = a.y
  let m = a.m
  while (y < b.y || (y === b.y && m <= b.m)) {
    out.push({ year: y, month: m })
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return out
}

/** Lưới tháng (tuần bắt đầu thứ Hai) kèm số buổi và mã môn của từng ngày. */
export function monthMatrix(d: ScheduleData, view: ViewSession[], year: number, month: number): MonthCell[][] {
  const byDate = new Map<string, { codes: Set<string>; sessions: number; event: string }>()
  for (const v of view) {
    let e = byDate.get(v.date)
    if (!e) {
      e = { codes: new Set(), sessions: 0, event: '' }
      byDate.set(v.date, e)
    }
    if (v.kind === 'subject') {
      e.sessions++
      e.codes.add(v.code as string)
    } else if (!e.event) e.event = eventLabel(d, v.text as string)
  }
  const first = toISO(year, month, 1)
  const last = toISO(year, month, new Date(Date.UTC(year, month, 0)).getUTCDate())
  let cur = addDays(first, -weekdayIndex(first))
  const weeks: MonthCell[][] = []
  while (cur <= last) {
    const row: MonthCell[] = []
    for (let i = 0; i < 7; i++) {
      const e = byDate.get(cur)
      row.push({
        date: cur,
        inMonth: parseISO(cur).m === month,
        inRange: cur >= d.meta.firstDate && cur <= d.meta.lastDate,
        sessions: e?.sessions ?? 0,
        codes: e ? [...e.codes].sort() : [],
        event: e?.event ?? '',
      })
      cur = addDays(cur, 1)
    }
    weeks.push(row)
  }
  return weeks
}

// ───────────────────────── Tiến độ môn học ─────────────────────────

export interface Progress {
  total: number
  done: number
  remaining: number
  next?: string
}

/** Tiến độ theo số buổi (ô) của một môn: buổi có ngày trước `today` tính là đã qua. */
export function subjectProgress(view: ViewSession[], code: string, classes: string[], today: string): Progress {
  const p: Progress = { total: 0, done: 0, remaining: 0 }
  for (const v of view) {
    if (v.kind !== 'subject' || v.isMakeup || v.code !== code || !v.classes.some((c) => classes.includes(c))) continue
    p.total++
    if (v.date < today) p.done++
    else if (!p.next || v.date < p.next) p.next = v.date
  }
  p.remaining = p.total - p.done
  return p
}

// ───────────────────────── Xuất lịch .ics ─────────────────────────

export function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Gấp dòng theo RFC 5545: tối đa 75 byte UTF-8 mỗi dòng, dòng tiếp bắt đầu bằng một dấu cách. */
export function icsFold(line: string): string {
  const enc = new TextEncoder()
  const parts: string[] = []
  let cur = ''
  let bytes = 0
  let limit = 75
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (bytes + n > limit) {
      parts.push(cur)
      cur = ''
      bytes = 0
      limit = 74
    }
    cur += ch
    bytes += n
  }
  parts.push(cur)
  return parts.join('\r\n ')
}

export interface IcsOptions {
  calName: string
  /** Chỉ xuất từ ngày này trở đi (YYYY-MM-DD); bỏ trống = toàn bộ. */
  from?: string
  /** Thêm nhắc lúc 20:00 tối hôm trước (sự kiện cả ngày bắt đầu 00:00 → nhắc trước 4 giờ). */
  alarmEve: boolean
  /** Giờ học theo tiết do người dùng nhập, dùng để ghi vào phần mô tả. */
  times: Record<string, string>
  /** Dấu thời gian UTC dạng 20261011T120000Z (truyền vào để dễ kiểm thử). */
  stamp: string
}

/**
 * Buổi có khoảng giờ hợp lệ được xuất thành sự kiện có giờ bắt đầu/kết thúc; các tiết chưa nhập giờ
 * được gộp thành sự kiện cả ngày theo ngày. Nhập file vào Google/Apple/Outlook Calendar để nhận nhắc lịch.
 */
export function toIcs(d: ScheduleData, view: ViewSession[], o: IcsOptions): string {
  interface IcsEvent {
    date: string
    items: ViewSession[]
    period?: string
    start?: string
    end?: string
  }

  const selected = view.filter((v) => v.kind === 'subject' && (!o.from || v.date >= o.from))
  const timed = new Map<string, IcsEvent>()
  const allDay = new Map<string, IcsEvent>()
  for (const item of selected) {
    const range = parseTimeRange(o.times[item.period] ?? '')
    if (range) {
      const key = `${item.date}|${item.period}`
      const existing = timed.get(key)
      if (existing) existing.items.push(item)
      else timed.set(key, { date: item.date, period: item.period, start: range.start, end: range.end, items: [item] })
    } else {
      const key = item.date
      const existing = allDay.get(key)
      if (existing) existing.items.push(item)
      else allDay.set(key, { date: item.date, items: [item] })
    }
  }

  const slug = fold(o.calName).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lich'
  const compact = (iso: string) => iso.replace(/-/g, '')
  const dateTimeUTC = (date: string, hhmm: string): string => {
    // Lịch phục vụ người dùng tại Việt Nam (UTC+7). Xuất mốc UTC để ứng dụng lịch tự đổi sang múi giờ thiết bị.
    const [year, month, day] = date.split('-').map(Number)
    const [hour, minute] = hhmm.split(':').map(Number)
    const utc = new Date(Date.UTC(year!, month! - 1, day!, hour!, minute!) - 7 * 60 * 60 * 1000)
    const y = utc.getUTCFullYear()
    const m = pad(utc.getUTCMonth() + 1)
    const d = pad(utc.getUTCDate())
    const h = pad(utc.getUTCHours())
    const n = pad(utc.getUTCMinutes())
    return `${y}${m}${d}T${h}${n}00Z`
  }
  const uniqueNames = (items: ViewSession[]): string[] => {
    const names: string[] = []
    for (const item of items) {
      const name = item.subjectName ?? item.code ?? ''
      if (name && !names.includes(name)) names.push(name)
    }
    return names
  }
  const eventSummary = (items: ViewSession[], period?: string): string => {
    const names = uniqueNames(items)
    let summary = 'Học: ' + names.join(' · ')
    if (period) summary += ` · Tiết ${period}`
    if (summary.length > 90) summary = summary.slice(0, 87) + '…'
    return summary
  }
  const eventDescription = (items: ViewSession[]): string => items.map((item) => {
    const time = parseTimeRange(o.times[item.period] ?? '')
    const period = periodLabel(item.period)
    const localTime = time ? ` (${time.start}–${time.end})` : ''
    const classes = item.classes.length ? ' — ' + item.classes.join(', ') : ''
    const makeup = item.isMakeup && item.makeupClass ? ` · HỌC BÙ TẠI LỚP ${item.makeupClass}` : ''
    return `${period}${localTime}: ${item.subjectName ?? item.code} [${item.code}${item.suffix ?? ''}] ${suffixLabel(d, item.suffix)}${classes}${makeup}`
  }).join('\n')
  const triggerForStart = (start?: string): string => {
    if (!start) return '-PT4H' // Sự kiện cả ngày bắt đầu lúc 00:00: nhắc trước 4 giờ = 20:00 hôm trước.
    const [hour, minute] = start.split(':').map(Number)
    const total = (hour! * 60 + minute!) + 4 * 60 // từ 20:00 hôm trước tới giờ bắt đầu hôm sau
    const h = Math.floor(total / 60)
    const m = total % 60
    return `-PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}`
  }

  const events = [
    ...[...timed.values()].sort((a, b) => a.date.localeCompare(b.date) || (d.periods.indexOf(a.period ?? '') - d.periods.indexOf(b.period ?? ''))),
    ...[...allDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
  ]
  const lines: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//lich-hoc-nuxt//VI', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEscape(o.calName)}`]
  for (const event of events) {
    const date = event.date
    const isTimed = !!event.start && !!event.end && !!event.period
    const summary = eventSummary(event.items, event.period)
    const desc = eventDescription(event.items)
    const periodSlug = event.period ? `-${fold(event.period).replace(/[^a-z0-9]+/g, '')}` : '-all-day'
    lines.push(
      'BEGIN:VEVENT',
      `UID:${compact(date)}${periodSlug}-${slug}@lichhoc.local`,
      `DTSTAMP:${o.stamp}`,
      isTimed ? `DTSTART:${dateTimeUTC(date, event.start!)}` : `DTSTART;VALUE=DATE:${compact(date)}`,
      isTimed ? `DTEND:${dateTimeUTC(date, event.end!)}` : `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      'TRANSP:TRANSPARENT',
    )
    if (o.alarmEve) {
      const names = uniqueNames(event.items)
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape('Ngày mai: ' + names.join(' · '))}`, `TRIGGER:${triggerForStart(isTimed ? event.start : undefined)}`, 'END:VALARM')
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(icsFold).join('\r\n') + '\r\n'
}

// ───────────────────────── Nhiều lịch trong một file ─────────────────────────

/** Một file Excel có thể chứa nhiều sheet lịch (mỗi tiểu đoàn một hoặc vài sheet). */
export interface ScheduleSet {
  version: 2
  schedules: ScheduleData[]
}

/** Kết quả gộp các workbook hợp lệ, chỉ loại bỏ lịch trùng khớp hoàn toàn. */
export interface ScheduleSetDuplicate {
  unit: string
  sheet: string
  classes: string[]
  keptSourceFile: string
  duplicateSourceFile: string
}

/** Hai bản cùng đơn vị/sheet/lớp nhưng nội dung khác nhau; không tự chọn bản thắng. */
export interface ScheduleSetConflict {
  unit: string
  sheet: string
  classes: string[]
  firstSourceFile: string
  otherSourceFile: string
}

export interface CombinedScheduleSets {
  set: ScheduleSet
  duplicates: ScheduleSetDuplicate[]
  conflicts: ScheduleSetConflict[]
}

function scheduleImportIdentity(schedule: ScheduleData): string {
  return [
    fold(schedule.meta.unit),
    fold(schedule.meta.gridSheet.trim()),
    schedule.classes.map(fold).sort().join(','),
  ].join('\u001d')
}

function scheduleImportSignature(schedule: ScheduleData): string {
  const sessions = schedule.sessions.map((x) => JSON.stringify([
    x.date, x.period, x.cls, x.kind, x.raw, x.code ?? '', x.suffix ?? '', x.text ?? '', x.note ?? '',
  ])).sort()
  const subjects = schedule.subjects.map((x) => JSON.stringify([
    x.code, x.name, x.credits, x.totalPeriods, x.trainingPeriods, x.lt, x.tl, x.thN, x.thD,
    x.bt, x.chd, x.selfStudy, x.exam, x.group, [...x.classes].sort(), [...x.lecturers].sort(),
    [...x.assistants].sort(), x.note,
  ])).sort()
  return JSON.stringify([
    schedule.meta.semester,
    schedule.meta.approvedOn,
    schedule.meta.firstDate,
    schedule.meta.lastDate,
    sessions,
    subjects,
    Object.entries(schedule.legend ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    [...schedule.warnings].sort(),
    Object.entries(schedule.codeNames ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  ])
}

/**
 * Gộp lịch đã được nhận diện riêng theo từng file. Chỉ khử bản trùng khi cùng định danh và
 * toàn bộ dữ liệu lịch/danh mục giống hệt; nếu cùng định danh nhưng nội dung khác, giữ cả hai
 * và trả về cảnh báo để người dùng quyết định, không tự ghi đè hoặc trộn bản cũ/mới.
 */
export function combineScheduleSets(sets: ScheduleSet[]): CombinedScheduleSets {
  const schedules: ScheduleData[] = []
  const groups = new Map<string, Array<{ schedule: ScheduleData; signature: string }>>()
  const duplicates: ScheduleSetDuplicate[] = []
  const conflicts: ScheduleSetConflict[] = []
  const sourceName = (s: ScheduleData) => s.meta.sourceFile?.trim() || '(không rõ tên file)'

  for (const imported of sets) {
    for (const schedule of imported.schedules) {
      const identity = scheduleImportIdentity(schedule)
      const signature = scheduleImportSignature(schedule)
      const group = groups.get(identity) ?? []
      const exact = group.find((x) => x.signature === signature)
      if (exact) {
        duplicates.push({
          unit: schedule.meta.unit || schedule.meta.gridSheet,
          sheet: schedule.meta.gridSheet.trim(),
          classes: [...schedule.classes],
          keptSourceFile: sourceName(exact.schedule),
          duplicateSourceFile: sourceName(schedule),
        })
        continue
      }
      if (group.length) {
        conflicts.push({
          unit: schedule.meta.unit || schedule.meta.gridSheet,
          sheet: schedule.meta.gridSheet.trim(),
          classes: [...schedule.classes],
          firstSourceFile: sourceName(group[0]!.schedule),
          otherSourceFile: sourceName(schedule),
        })
      }
      group.push({ schedule, signature })
      groups.set(identity, group)
      schedules.push(schedule)
    }
  }
  return { set: { version: 2, schedules }, duplicates, conflicts }
}

export interface DetectedSchedule {
  grid: string
  /** Các sheet danh mục được chọn tự động (tốt nhất trước; rỗng nếu không có sheet nào khớp). */
  catalogs: string[]
  /** Tỉ lệ (lớp, mã môn) trong lưới lịch có mặt trong các danh mục đã chọn (0..1). */
  coverage: number
  unit: string
  classes: string[]
  codedCells: number
  /** Mọi danh mục ứng viên, tốt nhất ở đầu. */
  candidates: Array<{ catalog: string; coverage: number }>
}

function nameTokens(s: string): Set<string> {
  return new Set(
    fold(s)
      .split(/[^a-z0-9]+/)
      .filter((t) => t && t !== 'danh' && t !== 'muc'),
  )
}

function nameSim(a: string, b: string): number {
  const x = nameTokens(a)
  const y = nameTokens(b)
  let inter = 0
  for (const t of x) if (y.has(t)) inter++
  const uni = x.size + y.size - inter
  return uni ? inter / uni : 0
}

/**
 * Tìm mọi sheet lịch (bỏ sheet ẩn) và tự ghép với danh mục. Ghép theo ĐỘ PHỦ: danh mục chứa nhiều cặp
 * (lớp, mã môn) của lưới lịch nhất được chọn trước; nếu hòa thì ưu tiên tên sheet giống nhau. Sau đó thêm các
 * danh mục khác nếu chúng bổ sung thêm cặp còn thiếu (vd lớp TCM nằm ở danh mục riêng).
 */
export function detectSchedules(inputs: SheetInput[]): DetectedSchedule[] {
  const det = detectSheets(inputs)
  const byName = new Map(inputs.map((s) => [s.name, s]))
  const out: DetectedSchedule[] = []
  for (const g of det.grids) {
    const gin = byName.get(g.name) as SheetInput
    let gr: GridResult
    try {
      gr = parseGridSheet(gin)
    } catch {
      continue
    }
    const pairs = new Set<string>()
    for (const x of gr.sessions) if (x.kind === 'subject') pairs.add(`${x.cls}|${x.code}`)
    const cands = det.catalogs
      .map((c) => {
        const cr = parseCatalogSheet(byName.get(c.name) as SheetInput, gr.classes)
        const covered = new Set<string>()
        for (const x of cr.subjects) for (const cl of x.classes) if (pairs.has(`${cl}|${x.code}`)) covered.add(`${cl}|${x.code}`)
        return { catalog: c.name, covered, coverage: pairs.size ? covered.size / pairs.size : 0 }
      })
      .sort((a, b) => b.coverage - a.coverage || nameSim(g.name, b.catalog) - nameSim(g.name, a.catalog))
    const chosen: string[] = []
    const all = new Set<string>()
    for (const c of cands) {
      const gain = [...c.covered].filter((k) => !all.has(k)).length
      if (gain > 0) {
        chosen.push(c.catalog)
        c.covered.forEach((k) => all.add(k))
      }
    }
    out.push({
      grid: g.name,
      catalogs: chosen,
      coverage: pairs.size ? all.size / pairs.size : 0,
      unit: gr.unit,
      classes: gr.classes,
      codedCells: g.codedCells,
      candidates: cands.map((c) => ({ catalog: c.catalog, coverage: c.coverage })),
    })
  }
  return out
}

export function buildScheduleSet(inputs: SheetInput[], picks: Array<{ grid: string; catalogs: string[] }>, importedAt: string = new Date().toISOString()): ScheduleSet {
  const byName = new Map(inputs.map((s) => [s.name, s]))
  const allCatalogs = detectSheets(inputs).catalogs.map((c) => parseCatalogSheet(byName.get(c.name) as SheetInput))
  const codeNames = codeNameMap(allCatalogs)
  const schedules: ScheduleData[] = []
  for (const p of picks) {
    const g = byName.get(p.grid)
    if (!g) throw new Error(`Không tìm thấy sheet "${p.grid}".`)
    const cats: SheetInput[] = []
    for (const n of p.catalogs) {
      const c = byName.get(n)
      if (!c) throw new Error(`Không tìm thấy sheet danh mục "${n}".`)
      cats.push(c)
    }
    if (!cats.length) throw new Error(`Sheet "${p.grid}" chưa có sheet danh mục nào.`)
    try {
      schedules.push(buildSchedule(g, cats, importedAt, codeNames))
    } catch (e) {
      throw new Error(`Sheet "${p.grid}": ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  if (!schedules.length) throw new Error('Chưa chọn lịch nào.')
  return { version: 2, schedules }
}

const mergeCache = new WeakMap<ScheduleSet, ScheduleData>()

/**
 * Gộp nhiều lịch thành một (dùng cho giảng viên dạy nhiều tiểu đoàn). Các môn trùng hệt nhau
 * (cùng mã, khối, giảng viên) chỉ giữ một; các ô lịch trùng được gộp khi dựng danh sách của giảng viên.
 */
export function mergedSchedule(set: ScheduleSet): ScheduleData {
  const hit = mergeCache.get(set)
  if (hit) return hit
  const list = set.schedules
  let out: ScheduleData
  if (list.length === 1) out = list[0] as ScheduleData
  else {
    const days = new Map<string, DayInfo>()
    const periods: string[] = []
    const classes: string[] = []
    const legend: Record<string, string> = {}
    const subjects: Subject[] = []
    const seen = new Set<string>()
    const sessions: Session[] = []
    const warnings: string[] = []
    for (const s of list) {
      for (const d of s.days) if (!days.has(d.date)) days.set(d.date, d)
      for (const p of s.periods) if (!periods.includes(p)) periods.push(p)
      for (const c of s.classes) if (!classes.includes(c)) classes.push(c)
      Object.assign(legend, s.legend)
      for (const x of s.subjects) {
        const key = [x.code, x.name, [...x.classes].sort().join(','), x.lecturers.join(','), x.assistants.join(',')].join('|')
        if (!seen.has(key)) {
          seen.add(key)
          subjects.push(x)
        }
      }
      for (const x of s.sessions) sessions.push(x)
      for (const w of s.warnings) warnings.push(`[${s.meta.unit || s.meta.gridSheet}] ${w}`)
    }
    const sortedDays = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
    const units = [...new Set(list.map((s) => s.meta.unit).filter(Boolean))]
    const first = list[0] as ScheduleData
    out = {
      version: 1,
      meta: {
        ...first.meta,
        sourceFile: undefined,
        unit: units.join(', '),
        gridSheet: `${list.length} sheet lịch`,
        catalogSheet: `${list.length} sheet danh mục`,
        firstDate: sortedDays[0]?.date ?? first.meta.firstDate,
        lastDate: sortedDays[sortedDays.length - 1]?.date ?? first.meta.lastDate,
      },
      classes,
      periods,
      days: sortedDays,
      legend,
      subjects,
      sessions,
      warnings,
    }
  }
  mergeCache.set(set, out)
  return out
}

/** Một buổi của lớp khác có thể dùng làm lựa chọn học bù cho học viên. */
export interface MakeupCandidate {
  id: string
  date: string
  period: string
  code: string
  suffix?: string
  subjectName: string
  className: string
  unit: string
  sheet: string
  scheduleIndex: number
  lecturers: string[]
  assistants: string[]
}

/**
 * Tìm các buổi sắp tới của cùng môn ở các lớp khác trong tất cả sheet đã nạp.
 * Ưu tiên tên môn khớp chính xác sau khi bỏ dấu; mã môn chỉ là phương án dự phòng
 * khi danh mục một trong hai lịch không có tên môn, tránh nhầm mã bị tái sử dụng.
 */
export function findMakeupCandidates(
  set: ScheduleSet,
  currentScheduleIndex: number,
  currentClass: string,
  subjectCode: string,
  subjectName: string,
  fromDate: string,
): MakeupCandidate[] {
  const targetName = fold(subjectName)
  const out: MakeupCandidate[] = []
  const seen = new Set<string>()
  const ownSchedule = set.schedules[currentScheduleIndex]
  const ownSessions = ownSchedule?.sessions.filter((session) => session.cls === currentClass) ?? []
  const bounds = (period: string): [number, number] => {
    const values = (period.match(/\d+/g) ?? []).map(Number)
    if (!values.length) return [-1, -1]
    return [values[0]!, values[values.length - 1]!]
  }
  const overlapsPeriod = (a: string, b: string): boolean => {
    const [aStart, aEnd] = bounds(a)
    const [bStart, bEnd] = bounds(b)
    return aStart >= 0 && bStart >= 0 && aStart <= bEnd && bStart <= aEnd
  }
  for (let scheduleIndex = 0; scheduleIndex < set.schedules.length; scheduleIndex++) {
    const schedule = set.schedules[scheduleIndex]!
    for (const session of schedule.sessions) {
      if (session.kind !== 'subject' || !session.code || session.date < fromDate) continue
      if (scheduleIndex === currentScheduleIndex && session.cls === currentClass) continue
      // Không gợi ý buổi học bù trùng với tiết học/sự kiện đã có trong lịch lớp của học viên.
      if (ownSessions.some((own) => own.date === session.date && overlapsPeriod(own.period, session.period))) continue
      const subject = subjectOf(schedule, session.code, session.cls)
      const name = subject?.name ?? schedule.codeNames?.[session.code] ?? ''
      const candidateName = fold(name)
      const matches = targetName && candidateName
        ? targetName === candidateName
        : session.code === subjectCode
      if (!matches) continue
      const id = `${scheduleIndex}|${session.cls}|${session.date}|${session.period}|${session.code}|${session.suffix ?? ''}`
      if (seen.has(id)) continue
      seen.add(id)
      out.push({
        id,
        date: session.date,
        period: session.period,
        code: session.code,
        suffix: session.suffix,
        subjectName: name || subjectName || session.code,
        className: session.cls,
        unit: schedule.meta.unit || schedule.meta.gridSheet,
        sheet: schedule.meta.gridSheet,
        scheduleIndex,
        lecturers: subject?.lecturers ?? [],
        assistants: subject?.assistants ?? [],
      })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)
    || (Number(a.period.split('-')[0]) - Number(b.period.split('-')[0]))
    || a.className.localeCompare(b.className, 'vi'))
}

// ───────────────────────── Đóng gói gọn để lưu trên thiết bị ─────────────────────────

type PackedItem = ['s', string, string] | ['e', string, string]

interface PackedSchedule extends Omit<ScheduleData, 'sessions'> {
  cells: { dates: string[]; periods: string[]; classes: string[]; items: PackedItem[]; data: number[] }
}

/**
 * Lịch có thể lên tới hàng chục nghìn ô; lưu nguyên dạng đối tượng sẽ vượt giới hạn ~5 MB của localStorage.
 * Đóng gói mỗi ô thành 4 số nguyên trỏ vào các bảng tra (ngày, tiết, lớp, nội dung) nhỏ hơn nhiều lần.
 */
export function packSet(set: ScheduleSet): { version: 2; schedules: PackedSchedule[] } {
  return {
    version: 2,
    schedules: set.schedules.map((sc) => {
      const dates: string[] = []
      const periods: string[] = []
      const classes: string[] = []
      const items: PackedItem[] = []
      const di = new Map<string, number>()
      const pi = new Map<string, number>()
      const ci = new Map<string, number>()
      const ii = new Map<string, number>()
      const idx = (m: Map<string, number>, arr: string[], v: string) => {
        let i = m.get(v)
        if (i === undefined) {
          i = arr.length
          arr.push(v)
          m.set(v, i)
        }
        return i
      }
      const data: number[] = []
      for (const x of sc.sessions) {
        const item: PackedItem = x.kind === 'subject' ? ['s', x.code as string, x.suffix ?? ''] : ['e', x.text ?? '', x.note ?? '']
        const key = item.join('\u0001')
        let k = ii.get(key)
        if (k === undefined) {
          k = items.length
          items.push(item)
          ii.set(key, k)
        }
        data.push(idx(di, dates, x.date), idx(pi, periods, x.period), idx(ci, classes, x.cls), k)
      }
      const { sessions: _omit, ...rest } = sc
      return { ...rest, cells: { dates, periods, classes, items, data } }
    }),
  }
}

function isScheduleLike(x: unknown): x is ScheduleData {
  const d = x as ScheduleData
  return !!d && Array.isArray(d.sessions) && Array.isArray(d.subjects) && Array.isArray(d.days) && Array.isArray(d.classes) && Array.isArray(d.periods) && !!d.meta
}

/** Đọc lại dữ liệu đã lưu. Chấp nhận cả định dạng cũ (một lịch, chưa đóng gói). Trả về null nếu hỏng. */
export function unpackSet(x: unknown): ScheduleSet | null {
  try {
    const o = x as { version?: number; schedules?: unknown[] }
    if (o && o.version === 1 && isScheduleLike(o)) return { version: 2, schedules: [o as ScheduleData] }
    if (!o || o.version !== 2 || !Array.isArray(o.schedules) || !o.schedules.length) return null
    const schedules: ScheduleData[] = []
    for (const raw of o.schedules) {
      const p = raw as PackedSchedule
      if (!p || !p.cells || !p.meta || !Array.isArray(p.subjects) || !Array.isArray(p.days)) return null
      const { dates, periods, classes, items, data } = p.cells
      if (data.length % 4) return null
      const sessions: Session[] = []
      for (let i = 0; i < data.length; i += 4) {
        const date = dates[data[i] as number]
        const period = periods[data[i + 1] as number]
        const cls = classes[data[i + 2] as number]
        const it = items[data[i + 3] as number]
        if (date === undefined || period === undefined || cls === undefined || !it) return null
        if (it[0] === 's') sessions.push({ date, period, cls, kind: 'subject', raw: it[1] + it[2], code: it[1], suffix: it[2] })
        else sessions.push({ date, period, cls, kind: 'event', raw: it[2] ? it[1] + ' ' + it[2] : it[1], text: it[1], note: it[2] || undefined })
      }
      const { cells: _c, ...rest } = p
      schedules.push({ ...(rest as Omit<ScheduleData, 'sessions'>), sessions })
    }
    return { version: 2, schedules }
  } catch {
    return null
  }
}


// ───────────────────────── Bảng tổng hợp mã môn ─────────────────────────

export interface MasterName {
  name: string
  /** Số dòng danh mục dùng tên này. */
  rows: number
  /** Các sheet lịch dùng tên này. */
  sheets: string[]
}

export interface MasterEntry {
  code: string
  /** Các tên gốc khác nhau của mã này (nhiều nhất trước). Rỗng nếu mã có trong lịch nhưng không có trong danh mục nào. */
  names: MasterName[]
  /** Cùng một mã nhưng được dùng cho các môn khác nhau. */
  conflict: boolean
  classes: string[]
  credits: number[]
  totalPeriods: number[]
  lecturers: string[]
  assistants: string[]
  /** Số ô lịch dùng mã này (đã bỏ trùng giữa các sheet). */
  sessions: number
  /** Mã có xuất hiện trong lưới lịch. */
  inGrid: boolean
}

/**
 * Gộp mọi danh mục trong file thành một bảng theo mã môn để tra cứu và phát hiện bất thường:
 * mã bị dùng cho nhiều môn khác nhau (conflict), mã có trong lịch nhưng thiếu trong danh mục (names rỗng).
 * Lưu ý: bảng này CHỈ để tra cứu; việc hiển thị tên/giảng viên cho từng lớp vẫn tra theo cặp (lớp, mã).
 */
export function buildMasterCatalog(set: ScheduleSet): MasterEntry[] {
  interface Acc {
    names: Map<string, { name: string; rows: number; sheets: Set<string> }>
    classes: Set<string>
    credits: Set<number>
    periods: Set<number>
    lecturers: Set<string>
    assistants: Set<string>
    sessions: number
    inGrid: boolean
  }
  const acc = new Map<string, Acc>()
  const get = (code: string): Acc => {
    let a = acc.get(code)
    if (!a) {
      a = { names: new Map(), classes: new Set(), credits: new Set(), periods: new Set(), lecturers: new Set(), assistants: new Set(), sessions: 0, inGrid: false }
      acc.set(code, a)
    }
    return a
  }
  const seenRows = new Set<string>()
  const seenCells = new Set<string>()
  for (const sc of set.schedules) {
    for (const x of sc.subjects) {
      const key = [x.code, x.name, x.group, x.lecturers.join(','), x.assistants.join(','), x.totalPeriods, x.credits, x.sourceFile ?? ''].join('|')
      if (seenRows.has(key)) continue
      seenRows.add(key)
      const a = get(x.code)
      const k = nameKey(x.name)
      let n = a.names.get(k)
      if (!n) a.names.set(k, (n = { name: baseName(x.name), rows: 0, sheets: new Set() }))
      n.rows++
      n.sheets.add(`${x.sheet.trim() || sc.meta.gridSheet.trim()}${x.sourceFile ? ` · ${x.sourceFile}` : ''}`)
      x.classes.forEach((c) => a.classes.add(c))
      if (x.credits != null) a.credits.add(x.credits)
      if (x.totalPeriods != null) a.periods.add(x.totalPeriods)
      x.lecturers.forEach((l) => a.lecturers.add(l))
      x.assistants.forEach((l) => a.assistants.add(l))
    }
    for (const x of sc.sessions) {
      if (x.kind !== 'subject') continue
      const ck = `${x.cls}|${x.date}|${x.period}|${x.raw}`
      if (seenCells.has(ck)) continue
      seenCells.add(ck)
      const a = get(x.code as string)
      a.sessions++
      a.inGrid = true
      a.classes.add(x.cls)
    }
  }
  const num = (a: number, b: number) => a - b
  return [...acc.entries()]
    .map(([code, a]) => {
      const names = [...a.names.values()].sort((p, q) => q.rows - p.rows).map((n) => ({ name: n.name, rows: n.rows, sheets: [...n.sheets].sort(collator.compare) }))
      return {
        code,
        names,
        conflict: names.length > 1,
        classes: [...a.classes].sort(collator.compare),
        credits: [...a.credits].sort(num),
        totalPeriods: [...a.periods].sort(num),
        lecturers: [...a.lecturers].sort(collator.compare),
        assistants: [...a.assistants].sort(collator.compare),
        sessions: a.sessions,
        inGrid: a.inGrid,
      }
    })
    .sort((a, b) => a.code.localeCompare(b.code))
}

function range(v: number[]): string {
  if (!v.length) return ''
  return v.length === 1 ? String(v[0]) : `${v[0]}–${v[v.length - 1]}`
}

export function masterToRows(entries: MasterEntry[]): string[][] {
  const head = ['Mã môn', 'Tên môn', 'Tình trạng', 'Tín chỉ', 'Số tiết', 'Số lớp', 'Giảng viên 1', 'Giảng viên 2', 'Số buổi trong lịch']
  const body = entries.map((e) => [
    e.code,
    e.names.map((n) => n.name).join(' | '),
    e.conflict ? 'Trùng mã, khác môn' : e.names.length ? 'Nhất quán' : 'Thiếu trong danh mục',
    range(e.credits),
    range(e.totalPeriods),
    String(e.classes.length),
    e.lecturers.join(', '),
    e.assistants.join(', '),
    String(e.sessions),
  ])
  return [head, ...body]
}

// ───────────────────────── Buổi tiếp theo, kỳ thi, sự kiện sắp tới ─────────────────────────

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h as number) * 60 + (m as number)
}

export function minutesNow(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes()
}

export interface NextUp {
  session: ViewSession
  date: string
  /** Đang diễn ra (chỉ biết khi người dùng đã nhập giờ cho tiết đó). */
  ongoing: boolean
  /** Số phút còn lại tới giờ bắt đầu (null nếu chưa biết giờ). */
  minutesUntil: number | null
  /** Đã biết giờ của tiết này (do người dùng tự nhập). */
  timeKnown: boolean
}

/**
 * Buổi học kế tiếp tính từ thời điểm hiện tại. Nếu người dùng đã nhập giờ cho tiết, bỏ qua các tiết đã kết thúc
 * trong hôm nay và tính số phút còn lại; nếu chưa có giờ thì coi mọi tiết hôm nay là chưa qua (không đoán giờ).
 */
export function nextUp(view: ViewSession[], today: string, nowMinutes: number, times: Record<string, string>): NextUp | null {
  for (const v of view) {
    if (v.kind !== 'subject' || v.date < today) continue
    const r = parseTimeRange(times[v.period] ?? '')
    if (v.date === today) {
      if (!r) return { session: v, date: v.date, ongoing: false, minutesUntil: null, timeKnown: false }
      const start = minutesOf(r.start)
      const end = minutesOf(r.end)
      if (end <= nowMinutes) continue
      const ongoing = start <= nowMinutes
      return { session: v, date: v.date, ongoing, minutesUntil: ongoing ? 0 : start - nowMinutes, timeKnown: true }
    }
    const until = r ? diffDays(today, v.date) * 1440 + minutesOf(r.start) - nowMinutes : null
    return { session: v, date: v.date, ongoing: false, minutesUntil: until, timeKnown: !!r }
  }
  return null
}

export interface ExamItem {
  date: string
  code: string
  name: string
  periods: string[]
  classes: string[]
  daysLeft: number
}

/** Các buổi thi / kiểm tra (hậu tố K) từ hôm nay trở đi, gộp các tiết liền nhau của cùng một môn trong ngày. */
export function upcomingExams(view: ViewSession[], today: string, limit = 5): ExamItem[] {
  const map = new Map<string, ExamItem>()
  for (const v of view) {
    if (v.kind !== 'subject' || v.suffix !== 'K' || v.date < today) continue
    const k = `${v.date}|${v.code}`
    let e = map.get(k)
    if (!e) {
      e = { date: v.date, code: v.code as string, name: v.subjectName ?? `Mã ${v.code}`, periods: [], classes: [], daysLeft: diffDays(today, v.date) }
      map.set(k, e)
    }
    if (!e.periods.includes(v.period)) e.periods.push(v.period)
    for (const c of v.classes) if (!e.classes.includes(c)) e.classes.push(c)
  }
  return [...map.values()].sort((a, b) => (a.date === b.date ? a.code.localeCompare(b.code) : a.date < b.date ? -1 : 1)).slice(0, limit)
}

export interface EventRange {
  text: string
  label: string
  from: string
  to: string
  days: number
}

/** Một đợt sự kiện chỉ chiếm một vài tiết nhưng kéo dài từ chừng này ngày liên tiếp trở lên được coi là biểu ngữ lớn (nghỉ Tết…). */
const BANNER_MIN_DAYS = 5

/**
 * Các đợt nghỉ / sự kiện lớn sắp tới (ngày lễ, nghỉ Tết, khai giảng…). Các ngày liên tiếp cùng nội dung được gộp thành một đợt.
 * Giữ đợt nếu mọi ngày của nó phủ CẢ NGÀY, hoặc nếu nó kéo dài từ BANNER_MIN_DAYS ngày liên tiếp (biểu ngữ ngang chỉ chiếm một
 * hàng tiết như "NGHỈ TẾT NGUYÊN ĐÁN"). Sự kiện nhỏ, rời rạc (chào cờ, khám sức khỏe…) bị loại để khỏi làm nhiễu danh sách.
 */
export function upcomingEvents(d: ScheduleData, view: ViewSession[], today: string, limit = 5): EventRange[] {
  const perDay = new Map<string, Map<string, Set<string>>>() // nội dung → ngày → tập tiết
  for (const v of view) {
    if (v.kind !== 'event' || v.date < today) continue
    const t = v.text as string
    let byDate = perDay.get(t)
    if (!byDate) perDay.set(t, (byDate = new Map()))
    let set = byDate.get(v.date)
    if (!set) byDate.set(v.date, (set = new Set()))
    set.add(v.period)
  }
  const out: EventRange[] = []
  for (const [text, byDate] of perDay) {
    const dates = [...byDate.keys()].sort()
    let i = 0
    while (i < dates.length) {
      let j = i
      while (j + 1 < dates.length && diffDays(dates[j] as string, dates[j + 1] as string) === 1) j++
      const run = dates.slice(i, j + 1)
      const allDay = run.every((x) => (byDate.get(x) as Set<string>).size >= d.periods.length)
      if (allDay || run.length >= BANNER_MIN_DAYS) {
        out.push({ text, label: eventLabel(d, text), from: dates[i] as string, to: dates[j] as string, days: run.length })
      }
      i = j + 1
    }
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)).slice(0, limit)
}

/** Văn bản thuần của một ngày để gửi qua Zalo/tin nhắn. */
export function formatDayText(d: ScheduleData, s: DaySummary, times: Record<string, string>, who = ''): string {
  const head = `${who ? who + ' — ' : ''}${s.weekday}, ${formatVN(s.date)}${s.week ? ' (' + s.week + ')' : ''}`
  const lines: string[] = [head]
  if (!s.inRange) lines.push('Ngày này nằm ngoài phạm vi lịch.')
  else {
    for (const e of s.events) lines.push(`• ${e.label}${e.allDay ? ' (cả ngày)' : ' (' + e.periods.map(periodLabel).join(', ') + ')'}`)
    for (const it of s.items) {
      const t = times[it.period]
      const who2 = it.classes.length > 1 || (it.roles && it.roles.length) ? ` — ${it.classes.join(', ')}` : ''
      lines.push(`• ${periodLabel(it.period)}${t ? ' (' + t + ')' : ''}: ${it.subjectName ?? 'Mã ' + it.code} [${it.code}${it.suffix ?? ''}] ${suffixLabel(d, it.suffix)}${who2}`)
    }
    if (!s.items.length && !s.events.length) lines.push('Không có tiết nào.')
  }
  return lines.join('\n')
}

/** Buổi thứ mấy trong tổng số buổi của môn đó (theo các lớp của buổi). */
export function sessionOrdinal(view: ViewSession[], v: ViewSession): { index: number; total: number } {
  let index = 0
  let total = 0
  for (const x of view) {
    if (x.kind !== 'subject' || x.code !== v.code || !x.classes.some((c) => v.classes.includes(c))) continue
    total++
    if (x.date === v.date && x.period === v.period) index = total
  }
  return { index, total }
}

export type RangePreset = 'today' | 'tomorrow' | 'thisWeek' | 'nextWeek' | 'thisMonth' | 'upcoming'

/** Khoảng ngày nhanh cho bộ lọc (tuần bắt đầu từ thứ Hai). `to` rỗng = không giới hạn. */
export function rangePreset(kind: RangePreset, today: string): { from: string; to: string } {
  const mon = addDays(today, -weekdayIndex(today))
  switch (kind) {
    case 'today':
      return { from: today, to: today }
    case 'tomorrow': {
      const t = addDays(today, 1)
      return { from: t, to: t }
    }
    case 'thisWeek':
      return { from: mon, to: addDays(mon, 6) }
    case 'nextWeek':
      return { from: addDays(mon, 7), to: addDays(mon, 13) }
    case 'thisMonth': {
      const { y, m } = parseISO(today)
      return { from: toISO(y, m, 1), to: toISO(y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()) }
    }
    default:
      return { from: today, to: '' }
  }
}


// ───────────────────────── Mật độ buổi học theo ngày (biểu đồ nhiệt) ─────────────────────────

export interface DayLoad {
  /** Số mục lịch môn học (một mục có thể gồm nhiều tiết, ví dụ tiết 1–2). */
  sessions: number
  /** Tổng số tiết thực tế trong ngày; đây là đại lượng dùng để tô mật độ. */
  periods: number
  /** Số môn duy nhất trong ngày theo mã môn và lớp. */
  subjects: number
  /** Ngày có sự kiện (nghỉ lễ, khai giảng…) nhưng không có buổi học. */
  eventOnly: boolean
}

export interface HeatmapSubjectDetail {
  key: string
  name: string
  code?: string
  classes: string[]
  periods: number
  entries: ViewSession[]
}

export interface HeatmapDayDetails {
  date: string
  subjects: number
  periods: number
  subjectsList: HeatmapSubjectDetail[]
  events: ViewSession[]
  entries: ViewSession[]
}

function heatmapSubjectKey(v: ViewSession): string {
  // Cùng một môn có thể xuất hiện ở nhiều khung tiết trong ngày: chỉ đếm môn một lần,
  // nhưng phân biệt cùng mã môn được học ở các lớp khác nhau.
  const subject = v.code ? `code:${v.code}` : `name:${fold(v.subjectName ?? v.text ?? '')}`
  return `${subject}|class:${[...v.classes].sort(collator.compare).join(',')}`
}

function heatmapPeriodStart(period: string): number {
  const m = /^(\d+)/.exec(period)
  return m ? Number(m[1]) : 99
}

/** Tổng hợp lịch một ngày: số môn duy nhất, số tiết thực tế và chi tiết từng môn/sự kiện. */
export function heatmapDayDetails(view: ViewSession[], date: string): HeatmapDayDetails {
  const entries = view.filter((v) => v.date === date).sort((a, b) => heatmapPeriodStart(a.period) - heatmapPeriodStart(b.period))
  const groups = new Map<string, HeatmapSubjectDetail>()
  const events: ViewSession[] = []
  let periods = 0

  for (const v of entries) {
    if (v.kind !== 'subject') {
      events.push(v)
      continue
    }
    const key = heatmapSubjectKey(v)
    let group = groups.get(key)
    if (!group) {
      group = {
        key,
        name: v.subjectName ?? (v.code ? `Mã ${v.code}` : 'Môn chưa rõ tên'),
        code: v.code,
        classes: [],
        periods: 0,
        entries: [],
      }
      groups.set(key, group)
    }
    const length = periodLength(v.period)
    group.periods += length
    periods += length
    group.entries.push(v)
    for (const cls of v.classes) if (!group.classes.includes(cls)) group.classes.push(cls)
  }

  const subjectsList = [...groups.values()].sort((a, b) => heatmapPeriodStart(a.entries[0]?.period ?? '') - heatmapPeriodStart(b.entries[0]?.period ?? ''))
  return { date, subjects: subjectsList.length, periods, subjectsList, events, entries }
}

/** Tổng hợp tải lịch theo ngày. `sessions` giữ số mục lịch để tương thích; `periods` là số tiết thực. */
export function dayLoads(view: ViewSession[]): Map<string, DayLoad> {
  const m = new Map<string, DayLoad>()
  const subjectKeys = new Map<string, Set<string>>()
  for (const v of view) {
    let e = m.get(v.date)
    if (!e) m.set(v.date, (e = { sessions: 0, periods: 0, subjects: 0, eventOnly: true }))
    if (v.kind === 'subject') {
      e.sessions++
      e.periods += periodLength(v.period)
      e.eventOnly = false
      let keys = subjectKeys.get(v.date)
      if (!keys) subjectKeys.set(v.date, (keys = new Set()))
      keys.add(heatmapSubjectKey(v))
      e.subjects = keys.size
    }
  }
  return m
}

/** Mức đậm nhạt 0–4 của một ô biểu đồ nhiệt (0 = không có tiết; tính theo tổng số tiết). */
export function heatLevel(periods: number): 0 | 1 | 2 | 3 | 4 {
  if (periods <= 0) return 0
  if (periods <= 1) return 1
  if (periods <= 2) return 2
  if (periods <= 3) return 3
  return 4
}
