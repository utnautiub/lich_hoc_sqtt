import type { ScheduleData, ViewSession } from '~/utils/schedule-core'

/** Bộ màu cho từng môn: mỗi mã môn một màu cố định trong cả ứng dụng (lịch, danh sách, tháng). */
export interface Tone {
  dot: string
  soft: string
  text: string
  border: string
}

const PALETTE: Tone[] = [
  { dot: 'bg-sky-500', soft: 'bg-sky-50 dark:bg-sky-950/40', text: 'text-sky-800 dark:text-sky-200', border: 'border-sky-200 dark:border-sky-800' },
  { dot: 'bg-emerald-500', soft: 'bg-emerald-50 dark:bg-emerald-950/40', text: 'text-emerald-800 dark:text-emerald-200', border: 'border-emerald-200 dark:border-emerald-800' },
  { dot: 'bg-amber-500', soft: 'bg-amber-50 dark:bg-amber-950/40', text: 'text-amber-800 dark:text-amber-200', border: 'border-amber-200 dark:border-amber-800' },
  { dot: 'bg-rose-500', soft: 'bg-rose-50 dark:bg-rose-950/40', text: 'text-rose-800 dark:text-rose-200', border: 'border-rose-200 dark:border-rose-800' },
  { dot: 'bg-violet-500', soft: 'bg-violet-50 dark:bg-violet-950/40', text: 'text-violet-800 dark:text-violet-200', border: 'border-violet-200 dark:border-violet-800' },
  { dot: 'bg-teal-500', soft: 'bg-teal-50 dark:bg-teal-950/40', text: 'text-teal-800 dark:text-teal-200', border: 'border-teal-200 dark:border-teal-800' },
  { dot: 'bg-orange-500', soft: 'bg-orange-50 dark:bg-orange-950/40', text: 'text-orange-800 dark:text-orange-200', border: 'border-orange-200 dark:border-orange-800' },
  { dot: 'bg-indigo-500', soft: 'bg-indigo-50 dark:bg-indigo-950/40', text: 'text-indigo-800 dark:text-indigo-200', border: 'border-indigo-200 dark:border-indigo-800' },
  { dot: 'bg-lime-500', soft: 'bg-lime-50 dark:bg-lime-950/40', text: 'text-lime-800 dark:text-lime-200', border: 'border-lime-200 dark:border-lime-800' },
  { dot: 'bg-fuchsia-500', soft: 'bg-fuchsia-50 dark:bg-fuchsia-950/40', text: 'text-fuchsia-800 dark:text-fuchsia-200', border: 'border-fuchsia-200 dark:border-fuchsia-800' },
  { dot: 'bg-cyan-500', soft: 'bg-cyan-50 dark:bg-cyan-950/40', text: 'text-cyan-800 dark:text-cyan-200', border: 'border-cyan-200 dark:border-cyan-800' },
  { dot: 'bg-red-500', soft: 'bg-red-50 dark:bg-red-950/40', text: 'text-red-800 dark:text-red-200', border: 'border-red-200 dark:border-red-800' },
  { dot: 'bg-blue-500', soft: 'bg-blue-50 dark:bg-blue-950/40', text: 'text-blue-800 dark:text-blue-200', border: 'border-blue-200 dark:border-blue-800' },
  { dot: 'bg-green-500', soft: 'bg-green-50 dark:bg-green-950/40', text: 'text-green-800 dark:text-green-200', border: 'border-green-200 dark:border-green-800' },
  { dot: 'bg-pink-500', soft: 'bg-pink-50 dark:bg-pink-950/40', text: 'text-pink-800 dark:text-pink-200', border: 'border-pink-200 dark:border-pink-800' },
  { dot: 'bg-purple-500', soft: 'bg-purple-50 dark:bg-purple-950/40', text: 'text-purple-800 dark:text-purple-200', border: 'border-purple-200 dark:border-purple-800' },
]

const NEUTRAL: Tone = {
  dot: 'bg-stone-400',
  soft: 'bg-stone-50 dark:bg-stone-900/40',
  text: 'text-stone-700 dark:text-stone-300',
  border: 'border-stone-200 dark:border-stone-700',
}

const cache = new WeakMap<ScheduleData, Map<string, Tone>>()

/** Màu của một môn. Gán theo thứ tự mã môn đã sắp xếp nên ổn định và hầu như không trùng (16 màu / 16 môn). */
export function colorOf(d: ScheduleData, code: string | undefined): Tone {
  if (!code) return NEUTRAL
  let m = cache.get(d)
  if (!m) {
    const codes = [...new Set(d.subjects.map((s) => s.code))].sort()
    m = new Map(codes.map((c, i) => [c, PALETTE[i % PALETTE.length] as Tone]))
    cache.set(d, m)
  }
  return m.get(code) ?? NEUTRAL
}

/** Chấm màu nhỏ theo loại tiết (hậu tố mã môn): '' lên lớp, H thực hành, T tự học, K thi/kiểm tra, Đ tập đêm. */
export function suffixDot(suffix: string | undefined): string {
  switch (suffix ?? '') {
    case 'H':
      return 'bg-amber-500'
    case 'T':
      return 'bg-slate-400'
    case 'K':
      return 'bg-red-500'
    case 'Đ':
      return 'bg-indigo-500'
    default:
      return 'bg-sky-500'
  }
}

export const SUFFIX_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Lên lớp' },
  { value: 'H', label: 'Thực hành' },
  { value: 'T', label: 'Tự học' },
  { value: 'K', label: 'Thi / Kiểm tra' },
  { value: 'Đ', label: 'Tập đêm' },
]

/** Tải một chuỗi văn bản về máy. CSV dùng BOM UTF-8 để Excel mở đúng tiếng Việt; .ics thì không được có BOM. */
export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8', bom = true): void {
  const blob = new Blob(bom ? ['\ufeff', text] : [text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Tên hiển thị của một buổi; nếu không có tên ở đâu cả thì nói rõ thay vì chỉ hiện mã trơ trọi. */
export function subjectLabel(v: ViewSession): string {
  return v.subjectName ?? `Mã ${v.code} (chưa có trong danh mục)`
}
