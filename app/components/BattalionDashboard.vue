<script setup lang="ts">
import {
  ArrowDownToLine,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleHelp,
  ClipboardCheck,
  FileUp,
  Printer,
  Search,
  ShieldCheck,
  Users,
  X,
} from '@lucide/vue'
import type { ScheduleData, ScheduleSet, ViewSession } from '~/utils/schedule-core'
import { fold, formatVN, safeCell, todayISO, viewForClass } from '~/utils/schedule-core'
import { downloadText, suffixDot, subjectLabel } from '~/utils/ui'

const props = defineProps<{ set: ScheduleSet }>()
const emit = defineEmits<{
  (e: 'change-role'): void
  (e: 'upload'): void
  (e: 'guide'): void
}>()

interface InspectionRecord {
  date: string
  scheduleKey: string
  unit: string
  sheet: string
  cls: string
  checked: boolean
  checkedAt?: string
  note: string
}
interface ClassRow {
  key: string
  scheduleIndex: number
  data: ScheduleData
  unit: string
  sheet: string
  cls: string
  sessions: ViewSession[]
}
interface DailyClassRow extends ClassRow {
  daySessions: ViewSession[]
}

const STORAGE_KEY = 'lichhoc:v1:inspections'
const selectedDate = ref(todayISO())
const scheduleFilter = ref('all')
const statusFilter = ref('all')
const query = ref('')
const onlyScheduled = ref(true)
const records = ref<Record<string, InspectionRecord>>({})
const noteDrafts = ref<Record<string, string>>({})
const expandedNotes = ref<Record<string, boolean>>({})
const storageWarning = ref('')

const scheduleOptions = computed(() => [
  { value: 'all', label: `Tất cả đơn vị / lịch (${props.set.schedules.length})` },
  ...props.set.schedules.map((schedule, index) => ({
    value: String(index),
    label: `${schedule.meta.unit || 'Chưa xác định đơn vị'} · ${schedule.meta.gridSheet.trim() || `Lịch ${index + 1}`}${schedule.meta.sourceFile ? ` · ${schedule.meta.sourceFile}` : ''}`,
  })),
])
const statusOptions = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'pending', label: 'Chưa kiểm tra' },
  { value: 'done', label: 'Đã kiểm tra' },
]

function makeScheduleKey(data: ScheduleData): string {
  return `${data.meta.unit || 'unit'}|${data.meta.gridSheet || 'sheet'}${data.meta.sourceFile ? `|${data.meta.sourceFile}` : ''}`
}

function entryId(row: ClassRow | DailyClassRow, date = selectedDate.value): string {
  return `${date}|${makeScheduleKey(row.data)}|${row.cls}`
}

function getRecord(row: ClassRow | DailyClassRow): InspectionRecord {
  return records.value[entryId(row)] ?? {
    date: selectedDate.value,
    scheduleKey: makeScheduleKey(row.data),
    unit: row.unit,
    sheet: row.sheet,
    cls: row.cls,
    checked: false,
    note: '',
  }
}

function readRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      records.value = parsed as Record<string, InspectionRecord>
    }
  } catch {
    storageWarning.value = 'Không đọc được sổ kiểm tra đã lưu trên thiết bị này.'
  }
}

function persistRecords(next: Record<string, InspectionRecord>) {
  records.value = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    storageWarning.value = ''
  } catch {
    storageWarning.value = 'Không lưu được sổ kiểm tra. Có thể bộ nhớ trình duyệt đã đầy hoặc đang bị chặn.'
  }
}

onMounted(() => {
  readRecords()
})

const classRows = computed<ClassRow[]>(() => props.set.schedules.flatMap((data, scheduleIndex) => {
  const sheet = data.meta.gridSheet.trim() || `Lịch ${scheduleIndex + 1}`
  const unit = data.meta.unit || sheet
  return data.classes.map((cls) => ({
    key: `${scheduleIndex}|${makeScheduleKey(data)}|${cls}`,
    scheduleIndex,
    data,
    unit,
    sheet,
    cls,
    sessions: viewForClass(data, cls),
  }))
}))

const dailyRows = computed<DailyClassRow[]>(() => classRows.value.map((row) => ({
  ...row,
  daySessions: row.sessions.filter((session) => session.date === selectedDate.value),
})))

const scopedRows = computed(() => dailyRows.value.filter((row) => scheduleFilter.value === 'all' || String(row.scheduleIndex) === scheduleFilter.value))
const scheduledRows = computed(() => scopedRows.value.filter((row) => row.daySessions.length > 0))
const checkedScheduledRows = computed(() => scheduledRows.value.filter((row) => getRecord(row).checked))
const visibleRows = computed(() => {
  const term = fold(query.value.trim())
  return scopedRows.value.filter((row) => {
    if (onlyScheduled.value && !row.daySessions.length) return false
    if (term && !fold(`${row.cls} ${row.unit} ${row.sheet}`).includes(term)) return false
    const checked = getRecord(row).checked
    if (statusFilter.value === 'done' && !checked) return false
    if (statusFilter.value === 'pending' && checked) return false
    return true
  })
})

const scheduledSessionCount = computed(() => scheduledRows.value.reduce((sum, row) => sum + row.daySessions.length, 0))
const unitCount = computed(() => new Set(classRows.value.map((row) => row.unit)).size)
const firstUpcomingDate = computed(() => {
  const dates = scopedRows.value.flatMap((row) => row.sessions.map((session) => session.date))
    .filter((date) => date > selectedDate.value)
    .sort()
  return dates[0] ?? ''
})
const allScopeClasses = computed(() => scopedRows.value.length)
const isCurrentDay = computed(() => selectedDate.value === todayISO())

function shiftDay(delta: number) {
  const date = new Date(`${selectedDate.value || todayISO()}T12:00:00`)
  date.setDate(date.getDate() + delta)
  selectedDate.value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function setChecked(row: DailyClassRow) {
  const id = entryId(row)
  const current = getRecord(row)
  const checked = !current.checked
  const note = noteDrafts.value[id] ?? current.note
  const next = {
    ...records.value,
    [id]: {
      ...current,
      checked,
      checkedAt: checked ? new Date().toISOString() : undefined,
      note,
    },
  }
  persistRecords(next)
  if (checked) {
    expandedNotes.value = { ...expandedNotes.value, [id]: true }
    noteDrafts.value = { ...noteDrafts.value, [id]: note }
  }
}

function toggleNote(row: DailyClassRow) {
  const id = entryId(row)
  const nextOpen = !expandedNotes.value[id]
  expandedNotes.value = { ...expandedNotes.value, [id]: nextOpen }
  if (nextOpen && noteDrafts.value[id] === undefined) {
    noteDrafts.value = { ...noteDrafts.value, [id]: getRecord(row).note }
  }
}

function saveNote(row: DailyClassRow) {
  const id = entryId(row)
  const current = getRecord(row)
  const note = (noteDrafts.value[id] ?? '').trim()
  const next = { ...records.value }
  if (!note && !current.checked) {
    delete next[id]
  } else {
    next[id] = { ...current, note }
  }
  persistRecords(next)
}

function labelForSuffix(suffix?: string): string {
  switch (suffix ?? '') {
    case 'H': return 'Thực hành'
    case 'T': return 'Tự học'
    case 'K': return 'Thi / kiểm tra'
    case 'Đ': return 'Tập đêm'
    default: return 'Lên lớp'
  }
}

function csvCell(value: unknown): string {
  const text = safeCell(String(value ?? ''))
  return `"${text.replace(/"/g, '""')}"`
}

function exportReport() {
  const lines: string[] = [[
    'Ngày', 'Đơn vị', 'Sheet lịch', 'Lớp', 'Tiết', 'Mã môn', 'Nội dung', 'Loại buổi', 'Tình trạng kiểm tra', 'Thời điểm ghi nhận', 'Ghi chú',
  ].map(csvCell).join(',')]
  for (const row of visibleRows.value) {
    const record = getRecord(row)
    const state = record.checked ? 'Đã kiểm tra' : 'Chưa kiểm tra'
    const checkedAt = record.checkedAt ? new Date(record.checkedAt).toLocaleString('vi-VN') : ''
    const sessions = row.daySessions.length ? row.daySessions : [null]
    for (const session of sessions) {
      lines.push([
        selectedDate.value,
        row.unit,
        row.sheet,
        row.cls,
        session?.period ? `Tiết ${session.period}` : '',
        session?.code ?? '',
        session ? (session.kind === 'event' ? session.text : subjectLabel(session)) : 'Không có lịch trong ngày',
        session ? (session.kind === 'event' ? 'Sự kiện' : labelForSuffix(session.suffix)) : '',
        state,
        checkedAt,
        record.note,
      ].map(csvCell).join(','))
    }
  }
  const datePart = selectedDate.value || todayISO()
  downloadText(`bao-cao-kiem-tra-${datePart}.csv`, lines.join('\r\n'), 'text/csv;charset=utf-8', true)
}

function printReport() {
  if (import.meta.client) window.print()
}

function formatCheckedAt(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('vi-VN')
}
</script>

<template>
  <div class="min-h-screen">
    <header data-tour="cadre-header" class="screen-line-b sticky top-0 z-30 bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
      <div class="frame flex min-h-12 flex-wrap items-center gap-3 px-4 py-2">
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <ShieldCheck class="size-5 shrink-0" />
          <div class="min-w-0">
            <div class="font-semibold leading-tight">Quản lý huấn luyện</div>
            <div class="mono text-[11px] text-muted-foreground">CÁN BỘ TIỂU ĐOÀN</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-2.5 text-sm shadow-sm transition-colors hover:bg-accent" @click="emit('change-role')">
            <Users class="size-4" /><span class="hidden sm:inline">Đổi vai trò</span><span class="sm:hidden">Vai trò</span>
          </button>
          <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-2.5 text-sm shadow-sm transition-colors hover:bg-accent" @click="emit('upload')">
            <FileUp class="size-4" /><span class="hidden sm:inline">Nạp lịch mới</span><span class="sm:hidden">Nạp lịch</span>
          </button>
          <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-2.5 text-sm shadow-sm hover:bg-accent" aria-label="Hướng dẫn sử dụng" @click="emit('guide')"><CircleHelp class="size-4" /><span>Hướng dẫn</span></button>
          <ThemeCycleButton />
        </div>
      </div>
    </header>

    <div class="frame">
      <main>
        <section class="screen-line-b px-4 pb-5 pt-6">
          <p class="mono text-xs text-muted-foreground">BẢNG ĐIỀU HÀNH · {{ props.set.schedules.length }} LỊCH ĐƯỢC NẠP</p>
          <h1 class="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Theo dõi các lớp</h1>
          <p class="mt-2 max-w-2xl text-sm text-muted-foreground">
            Tổng hợp lịch theo đơn vị/sheet trong file Excel, xem lớp nào có học trong ngày và ghi nhận kết quả kiểm tra.
          </p>
          <div class="mt-4 rounded-lg border border-amber-300/70 bg-amber-50/60 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/25 dark:text-amber-100">
            <div class="flex items-start gap-2">
              <ClipboardCheck class="mt-0.5 size-4 shrink-0" />
              <p><strong>Lưu ý dữ liệu:</strong> ghi nhận kiểm tra và ghi chú chỉ lưu trên trình duyệt của thiết bị này, chưa đồng bộ sang thiết bị/cán bộ khác. Màn hình này không thay thế hệ thống phân quyền tài khoản.</p>
            </div>
          </div>
        </section>

        <section data-tour="cadre-stats" class="screen-line-b px-4 py-4">
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <article class="rounded-lg border border-border p-3">
              <div class="mono text-[11px] text-muted-foreground">ĐƠN VỊ / LỊCH</div>
              <div class="mt-1 text-2xl font-semibold tabular-nums">{{ scheduleFilter === 'all' ? unitCount : 1 }}<span class="ml-1 text-xs font-normal text-muted-foreground">đơn vị</span></div>
            </article>
            <article class="rounded-lg border border-border p-3">
              <div class="mono text-[11px] text-muted-foreground">TỔNG LỚP</div>
              <div class="mt-1 text-2xl font-semibold tabular-nums">{{ allScopeClasses }}</div>
              <div class="text-xs text-muted-foreground">lượt lớp theo sheet</div>
            </article>
            <article class="rounded-lg border border-border p-3">
              <div class="mono text-[11px] text-muted-foreground">CÓ LỊCH NGÀY CHỌN</div>
              <div class="mt-1 text-2xl font-semibold tabular-nums">{{ scheduledRows.length }}</div>
              <div class="text-xs text-muted-foreground">lớp có buổi ngày đã chọn</div>
            </article>
            <article class="rounded-lg border border-border p-3">
              <div class="mono text-[11px] text-muted-foreground">ĐÃ KIỂM TRA</div>
              <div class="mt-1 text-2xl font-semibold tabular-nums">{{ checkedScheduledRows.length }}<span class="ml-1 text-xs font-normal text-muted-foreground">/ {{ scheduledRows.length }}</span></div>
              <div class="text-xs text-muted-foreground">lớp có lịch ngày đã chọn</div>
            </article>
          </div>
        </section>

        <section data-tour="cadre-filters" class="screen-line-b px-4 py-5 print:hidden">
          <div class="mb-3 flex items-center gap-2">
            <Search class="size-4 text-muted-foreground" />
            <h2 class="font-semibold">Lọc danh sách kiểm tra</h2>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="min-w-0 space-y-1.5">
              <span class="mono text-[11px] text-muted-foreground">ĐƠN VỊ / SHEET LỊCH</span>
              <AppSelect v-model="scheduleFilter" :options="scheduleOptions" aria-label="Lọc theo đơn vị hoặc sheet lịch" />
            </label>
            <label class="min-w-0 space-y-1.5">
              <span class="mono text-[11px] text-muted-foreground">NGÀY KIỂM TRA</span>
              <div class="flex min-w-0 items-center gap-2">
                <button type="button" class="flex size-11 shrink-0 items-center justify-center rounded-md border border-input shadow-sm hover:bg-accent" aria-label="Ngày trước" @click="shiftDay(-1)"><span class="text-lg leading-none">‹</span></button>
                <div class="min-w-0 flex-1"><AppDatePicker v-model="selectedDate" aria-label="Ngày kiểm tra" placeholder="Chọn ngày" :clearable="false" /></div>
                <button type="button" class="flex size-11 shrink-0 items-center justify-center rounded-md border border-input shadow-sm hover:bg-accent" aria-label="Ngày sau" @click="shiftDay(1)"><span class="text-lg leading-none">›</span></button>
              </div>
            </label>
          </div>
          <div class="mt-3 grid gap-3 sm:grid-cols-[1fr_15rem]">
            <label class="min-w-0 space-y-1.5">
              <span class="mono text-[11px] text-muted-foreground">TÌM LỚP / ĐƠN VỊ</span>
              <input v-model="query" class="h-11 w-full rounded-md border border-input bg-background px-3 text-base shadow-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50" placeholder="Ví dụ: ĐB7A, Tiểu đoàn 5…" />
            </label>
            <label class="min-w-0 space-y-1.5">
              <span class="mono text-[11px] text-muted-foreground">TÌNH TRẠNG KIỂM TRA</span>
              <AppSelect v-model="statusFilter" :options="statusOptions" aria-label="Lọc tình trạng kiểm tra" />
            </label>
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
            <AppCheckbox v-model="onlyScheduled">Chỉ hiện lớp có lịch trong ngày</AppCheckbox>
            <div class="flex flex-wrap gap-2">
              <button v-if="!isCurrentDay" type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" @click="selectedDate = todayISO()">Hôm nay</button>
              <button v-if="firstUpcomingDate" type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" @click="selectedDate = firstUpcomingDate"><CalendarDays class="size-4" />Ngày có lịch tiếp theo</button>
              <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" @click="printReport"><Printer class="size-4" />In</button>
              <button data-tour="cadre-export" type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" @click="exportReport"><ArrowDownToLine class="size-4" />Xuất CSV</button>
            </div>
          </div>
        </section>

        <section class="screen-line-b">
          <header data-tour="cadre-class-list" class="flex flex-wrap items-end justify-between gap-2 px-4 pb-3 pt-5">
            <div>
              <p class="mono text-[11px] text-muted-foreground">{{ formatVN(selectedDate) }} · {{ scheduleFilter === 'all' ? 'TẤT CẢ LỊCH' : scheduleOptions.find((x) => x.value === scheduleFilter)?.label }}</p>
              <h2 class="mt-1 text-xl font-semibold tracking-tight">Danh sách lớp <span class="mono ml-1 text-xs font-normal text-muted-foreground">({{ visibleRows.length }})</span></h2>
            </div>
            <p class="mono text-xs text-muted-foreground">{{ scheduledSessionCount }} buổi theo lịch</p>
          </header>

          <div v-if="!visibleRows.length" class="px-4 pb-6">
            <div class="rounded-lg border border-dashed border-border px-4 py-8 text-center">
              <BookOpen class="mx-auto size-6 text-muted-foreground" />
              <p class="mt-3 font-medium">Không có lớp phù hợp với bộ lọc</p>
              <p class="mt-1 text-sm text-muted-foreground">Thử chọn ngày khác, đổi đơn vị hoặc tắt “Chỉ hiện lớp có lịch trong ngày”.</p>
              <button type="button" class="mt-3 rounded-md border border-input px-3 py-2 text-sm shadow-sm hover:bg-accent" @click="onlyScheduled = false; statusFilter = 'all'; query = ''">Hiện tất cả lớp</button>
            </div>
          </div>

          <div v-else>
            <article v-for="row in visibleRows" :key="row.key" class="border-t border-border px-4 py-4 first:border-t-0">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="flex min-w-0 items-start gap-3">
                  <div class="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50"><Users class="size-4" /></div>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <h3 class="text-lg font-semibold tracking-tight">{{ row.cls }}</h3>
                      <span v-if="getRecord(row).checked" class="inline-flex items-center gap-1 rounded-full border border-emerald-600/40 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200"><CheckCircle2 class="size-3.5" />Đã kiểm tra</span>
                      <span v-else class="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">Chưa kiểm tra</span>
                    </div>
                    <p class="mt-0.5 text-sm text-muted-foreground">{{ row.unit }} <span class="mx-1">·</span><span class="mono text-xs">{{ row.sheet }}</span></p>
                    <p v-if="getRecord(row).checkedAt" class="mono mt-1 text-[11px] text-muted-foreground">Ghi nhận lúc {{ formatCheckedAt(getRecord(row).checkedAt) }}</p>
                  </div>
                </div>
                <div class="flex shrink-0 flex-wrap gap-2 print:hidden">
                  <button data-tour="cadre-check" type="button" class="flex h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent" :class="getRecord(row).checked ? 'border-emerald-700/40 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100' : 'border-input'" :aria-pressed="getRecord(row).checked" @click="setChecked(row)">
                    <Check v-if="getRecord(row).checked" class="size-4" /><ClipboardCheck v-else class="size-4" />{{ getRecord(row).checked ? 'Bỏ đánh dấu' : 'Đánh dấu đã kiểm tra' }}
                  </button>
                  <button data-tour="cadre-note" type="button" class="flex h-10 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" :aria-expanded="!!expandedNotes[entryId(row)]" @click="toggleNote(row)">
                    {{ getRecord(row).note ? 'Sửa ghi chú' : 'Ghi chú' }}
                  </button>
                </div>
              </div>

              <div v-if="row.daySessions.length" class="mt-3 grid gap-2 sm:grid-cols-2">
                <div v-for="(session, sessionIndex) in row.daySessions" :key="`${session.period}|${session.code ?? session.text ?? ''}|${sessionIndex}`" class="flex min-w-0 gap-3 rounded-lg border border-border bg-muted/20 p-3">
                  <div class="w-[4.75rem] shrink-0">
                    <span class="mono block whitespace-nowrap text-xs font-medium">Tiết {{ session.period }}</span>
                    <span class="mono mt-1 block text-[10px] text-muted-foreground">{{ session.code || 'SỰ KIỆN' }}</span>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-start gap-2">
                      <span class="mt-1.5 size-2 shrink-0 rounded-full" :class="session.kind === 'event' ? 'bg-stone-400' : suffixDot(session.suffix)" />
                      <div class="min-w-0">
                        <p class="text-sm font-medium leading-snug">{{ session.kind === 'event' ? session.text : subjectLabel(session) }}</p>
                        <p class="mt-1 text-xs text-muted-foreground">{{ session.kind === 'event' ? (session.note || 'Sự kiện / hoạt động') : labelForSuffix(session.suffix) }}<span v-if="session.kind === 'subject' && session.lecturers?.length"> · GV: {{ session.lecturers.join(', ') }}</span></p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <p v-else class="mt-3 rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">Không có buổi học trong ngày này. Vẫn có thể ghi nhận kiểm tra lớp.</p>

              <div v-if="expandedNotes[entryId(row)]" class="mt-3 rounded-lg border border-border p-3">
                <label class="block space-y-1.5">
                  <span class="mono text-[11px] text-muted-foreground">GHI CHÚ KIỂM TRA · {{ row.cls.toUpperCase() }}</span>
                  <textarea v-model="noteDrafts[entryId(row)]" rows="3" class="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50" placeholder="Ví dụ: tình hình lên lớp, quân số, tác phong, nội dung cần chấn chỉnh…" />
                </label>
                <div class="mt-2 flex flex-wrap justify-end gap-2">
                  <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" @click="expandedNotes[entryId(row)] = false"><X class="size-3.5" />Đóng</button>
                  <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-primary bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm hover:opacity-90" @click="saveNote(row)"><Check class="size-3.5" />Lưu ghi chú</button>
                </div>
              </div>
              <p v-else-if="getRecord(row).note" class="mt-3 whitespace-pre-wrap rounded-md bg-muted/40 px-3 py-2 text-sm">{{ getRecord(row).note }}</p>
            </article>
          </div>
          <p class="mono px-4 py-4 text-[11px] text-muted-foreground print:hidden">Đang hiển thị {{ visibleRows.length }} / {{ scopedRows.length }} lớp trong phạm vi đã chọn.</p>
        </section>

        <section class="px-4 py-5 print:hidden">
          <p class="text-sm text-muted-foreground">Mẹo: chọn <strong>Ngày có lịch tiếp theo</strong> để lên kế hoạch kiểm tra; bỏ chọn “Chỉ hiện lớp có lịch trong ngày” để rà soát mọi lớp, kể cả lớp không có buổi học.</p>
          <div v-if="storageWarning" class="mt-3 rounded-md border border-destructive/50 px-3 py-2 text-sm text-destructive">{{ storageWarning }}</div>
          <div class="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
            <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" @click="emit('upload')"><FileUp class="size-4" />Nạp / cập nhật file lịch</button>
            <button type="button" class="flex h-9 items-center gap-1.5 rounded-md border border-input px-3 text-sm shadow-sm hover:bg-accent" @click="emit('change-role')"><Users class="size-4" />Về chọn vai trò</button>
          </div>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
@media print {
  header.sticky { position: static; }
  .frame { max-width: none; border: 0; }
  article { break-inside: avoid; }
}
</style>
