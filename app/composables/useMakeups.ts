import type { MakeupCandidate } from '~/utils/schedule-core'

const STORAGE_KEY = 'lichhoc:v1:makeups'

export interface MakeupRecord {
  id: string
  ownerSheet: string
  ownerUnit: string
  ownerImportedAt: string
  ownerClass: string
  date: string
  period: string
  code: string
  suffix?: string
  subjectName: string
  sourceClass: string
  sourceUnit: string
  sourceSheet: string
  sourceScheduleIndex: number
  sourceImportedAt: string
  lecturers: string[]
  assistants: string[]
}

export function useMakeups() {
  const records = useState<MakeupRecord[]>('lichhoc-makeup-records', () => [])
  const loaded = useState<boolean>('lichhoc-makeup-loaded', () => false)

  function init(remember = true) {
    if (!import.meta.client || loaded.value) return
    loaded.value = true
    if (!remember) {
      records.value = []
      try { localStorage.removeItem(STORAGE_KEY) } catch { /* storage không khả dụng */ }
      return
    }
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
      records.value = Array.isArray(parsed)
        ? parsed.filter((x): x is MakeupRecord => !!x && typeof x === 'object'
          && typeof (x as MakeupRecord).id === 'string'
          && typeof (x as MakeupRecord).ownerClass === 'string'
          && typeof (x as MakeupRecord).date === 'string'
          && typeof (x as MakeupRecord).period === 'string'
          && typeof (x as MakeupRecord).code === 'string')
        : []
    } catch {
      records.value = []
    }
  }

  function persist(remember: boolean) {
    if (!import.meta.client) return
    try {
      if (remember) localStorage.setItem(STORAGE_KEY, JSON.stringify(records.value))
      else localStorage.removeItem(STORAGE_KEY)
    } catch { /* vẫn dùng được trong phiên hiện tại nếu trình duyệt hết bộ nhớ */ }
  }

  function add(input: {
    ownerSheet: string
    ownerUnit: string
    ownerImportedAt: string
    ownerClass: string
    sourceImportedAt: string
    candidate: MakeupCandidate
  }, remember = true): boolean {
    const c = input.candidate
    const id = [input.ownerSheet, input.ownerUnit, input.ownerClass, c.id].map(encodeURIComponent).join('~')
    if (records.value.some((record) => record.id === id)) return false
    records.value = [...records.value, {
      id,
      ownerSheet: input.ownerSheet,
      ownerUnit: input.ownerUnit,
      ownerImportedAt: input.ownerImportedAt,
      ownerClass: input.ownerClass,
      date: c.date,
      period: c.period,
      code: c.code,
      suffix: c.suffix,
      subjectName: c.subjectName,
      sourceClass: c.className,
      sourceUnit: c.unit,
      sourceSheet: c.sheet,
      sourceScheduleIndex: c.scheduleIndex,
      sourceImportedAt: input.sourceImportedAt,
      lecturers: c.lecturers,
      assistants: c.assistants,
    }]
    persist(remember)
    return true
  }

  function remove(id: string, remember = true) {
    records.value = records.value.filter((record) => record.id !== id)
    persist(remember)
  }

  function clear() {
    records.value = []
    loaded.value = true
    if (import.meta.client) {
      try { localStorage.removeItem(STORAGE_KEY) } catch { /* storage không khả dụng */ }
    }
  }

  return { records, init, add, remove, clear }
}
