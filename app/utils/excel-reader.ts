import * as XLSX from 'xlsx'
import type { Cell, SheetInput } from '~/utils/schedule-core'

/** Giới hạn an toàn do ứng dụng đặt (không phải bảo đảm chạy được trên mọi thiết bị). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024

/**
 * Đọc file Excel hoàn toàn trên thiết bị (không tải lên đâu cả) và trả về từng sheet dưới dạng
 * mảng 2 chiều + danh sách ô gộp + cờ ẩn. Chỉ đọc GIÁ TRỊ ô; không thực thi công thức, macro hay HTML.
 *
 * Phạm vi đọc là vùng có dữ liệu thật (không tin `!ref`, vì sheet có thể bị "phình" do định dạng,
 * ví dụ một sheet khai báo tới cột XEN dù chỉ có dữ liệu tới cột N).
 */
export async function readWorkbook(file: File): Promise<SheetInput[]> {
  if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) {
    throw new Error('Chỉ hỗ trợ file Excel (.xlsx, .xlsm, .xls).')
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`File quá lớn (${(file.size / 1048576).toFixed(1)} MB). Giới hạn của ứng dụng là ${MAX_FILE_BYTES / 1048576} MB.`)
  }

  let wb: XLSX.WorkBook
  try {
    const buf = await file.arrayBuffer()
    wb = XLSX.read(buf, { type: 'array', cellFormula: false, cellHTML: false, cellStyles: false })
  } catch {
    throw new Error('Không đọc được file. File có thể bị hỏng hoặc không phải định dạng Excel hợp lệ.')
  }

  const hiddenFlags = wb.Workbook?.Sheets ?? []
  const out: SheetInput[] = []
  wb.SheetNames.forEach((name, i) => {
    const ws = wb.Sheets[name]
    if (!ws || !ws['!ref']) return

    // vùng có dữ liệu thật
    let maxR = -1
    let maxC = -1
    for (const key of Object.keys(ws)) {
      if (key.charCodeAt(0) === 33 /* '!' */) continue
      const cell = ws[key] as XLSX.CellObject
      if (cell == null || cell.v == null || cell.v === '') continue
      const a = XLSX.utils.decode_cell(key)
      if (a.r > maxR) maxR = a.r
      if (a.c > maxC) maxC = a.c
    }
    if (maxR < 0) return

    const range = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } })
    const rows = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: true, range })
    const merges = (ws['!merges'] ?? [])
      .filter((m) => m.s.r <= maxR && m.s.c <= maxC)
      .map((m) => ({ s: { r: m.s.r, c: m.s.c }, e: { r: Math.min(m.e.r, maxR), c: Math.min(m.e.c, maxC) } }))
    out.push({ name, rows, merges, hidden: (hiddenFlags[i]?.Hidden ?? 0) !== 0 })
  })
  if (!out.length) throw new Error('File không có sheet nào chứa dữ liệu.')
  return out
}
