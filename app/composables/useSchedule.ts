import { DEFAULT_PERIOD_TIMES, lecturerNames, mergedSchedule, packSet, unpackSet, type ScheduleData, type ScheduleSet } from '~/utils/schedule-core'

export type Role = 'student' | 'lecturer' | 'cadre'

export interface Profile {
  role: Role | null
  /** Chỉ số lịch (sheet) đang xem khi là học viên. */
  sched: number
  cls: string
  lecturer: string
  /** Người dùng đồng ý lưu lịch đã đọc trên thiết bị này. */
  remember: boolean
  /** Giờ học theo tiết do người dùng tự nhập (file Excel không có giờ). */
  periodTimes: Record<string, string>
}

const KEY_DATA = 'lichhoc:v2:data'
const KEY_DATA_OLD = 'lichhoc:v1:data'
const KEY_PROFILE = 'lichhoc:v1:profile'

const emptyProfile = (): Profile => ({ role: null, sched: 0, cls: '', lecturer: '', remember: true, periodTimes: { ...DEFAULT_PERIOD_TIMES } })

/**
 * Trạng thái dùng chung. Dữ liệu lịch (đã phân tích, đóng gói gọn, không phải file gốc) chỉ được lưu vào
 * localStorage của trình duyệt khi người dùng chọn "Ghi nhớ"; không có gì được gửi ra ngoài thiết bị.
 */
export function useSchedule() {
  const set = useState<ScheduleSet | null>('lichhoc-set', () => null)
  const profile = useState<Profile>('lichhoc-profile', emptyProfile)
  const ready = useState<boolean>('lichhoc-ready', () => false)
  const storageError = useState<string>('lichhoc-storage-error', () => '')

  /** Học viên dùng sheet đã chọn; giảng viên gộp mọi sheet. Màn hình cán bộ đọc trực tiếp `set` để tổng hợp các sheet. */
  const data = computed<ScheduleData | null>(() => {
    const s = set.value
    if (!s) return null
    if (profile.value.role === 'lecturer') return mergedSchedule(s)
    return s.schedules[profile.value.sched] ?? s.schedules[0] ?? null
  })

  function read(key: string): unknown {
    try {
      const s = localStorage.getItem(key)
      return s ? JSON.parse(s) : null
    } catch {
      return null
    }
  }

  function write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value))
      storageError.value = ''
    } catch {
      storageError.value = 'Không lưu được vào thiết bị (bộ nhớ đầy hoặc trình duyệt chặn lưu trữ). Lịch vẫn dùng được trong phiên này.'
    }
  }

  function init(): void {
    if (ready.value) return
    const p = read(KEY_PROFILE) as Partial<Profile> | null
    if (p && typeof p === 'object') profile.value = { ...emptyProfile(), ...p, periodTimes: { ...DEFAULT_PERIOD_TIMES, ...(p.periodTimes && typeof p.periodTimes === 'object' ? p.periodTimes : {}) } }
    const stored = unpackSet(read(KEY_DATA)) ?? unpackSet(read(KEY_DATA_OLD))
    if (stored) set.value = markRaw(stored)
    ready.value = true
  }

  function saveProfile(): void {
    if (profile.value.remember) write(KEY_PROFILE, profile.value)
    else localStorage.removeItem(KEY_PROFILE)
  }

  /** Kiểm tra lựa chọn cũ còn hợp lệ với dữ liệu mới không; nếu không thì xóa để hỏi lại. */
  function revalidate(s: ScheduleSet): void {
    const p = profile.value
    if (p.role === 'student') {
      const sc = s.schedules[p.sched]
      if (!sc || !sc.classes.includes(p.cls)) {
        p.role = null
        p.cls = ''
        p.sched = 0
      }
    } else if (p.role === 'lecturer') {
      if (!lecturerNames(mergedSchedule(s)).some((l) => l.name === p.lecturer)) {
        p.role = null
        p.lecturer = ''
      }
    } else if (p.role === 'cadre' && !s.schedules.length) {
      p.role = null
    }
  }

  function applyData(s: ScheduleSet, remember: boolean): void {
    set.value = markRaw(s) // dữ liệu lớn (hàng chục nghìn ô): không để Vue bọc proxy phản ứng cho từng ô
    profile.value.remember = remember
    revalidate(s)
    if (remember) {
      write(KEY_DATA, packSet(s))
      localStorage.removeItem(KEY_DATA_OLD)
    } else {
      localStorage.removeItem(KEY_DATA)
      localStorage.removeItem(KEY_DATA_OLD)
    }
    saveProfile()
  }

  function clearAll(): void {
    try {
      localStorage.removeItem(KEY_DATA)
      localStorage.removeItem(KEY_DATA_OLD)
      localStorage.removeItem(KEY_PROFILE)
      localStorage.removeItem('lichhoc:v1:inspections')
      localStorage.removeItem('lichhoc:v1:makeups')
    } catch {
      /* bỏ qua */
    }
    set.value = null
    profile.value = emptyProfile()
    storageError.value = ''
  }

  return { set, data, profile, ready, storageError, init, saveProfile, applyData, clearAll }
}
