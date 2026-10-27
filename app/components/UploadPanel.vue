<script setup lang="ts">
import { markRaw } from 'vue'
import { TriangleAlert, Upload, ShieldCheck, Wifi, WifiOff, Download, CheckCircle2, X, FileSpreadsheet, Layers } from '@lucide/vue'
import { readWorkbook } from '~/utils/excel-reader'
import {
  buildScheduleSet,
  combineScheduleSets,
  detectSchedules,
  type DetectedSchedule,
  type ScheduleSetConflict,
  type ScheduleSet,
  type ScheduleSetDuplicate,
  type SheetInput,
} from '~/utils/schedule-core'

const emit = defineEmits<{ (e: 'loaded', set: ScheduleSet, remember: boolean): void }>()
const install = useInstall()

type WorkbookStatus = 'queued' | 'reading' | 'valid' | 'invalid'

interface Row extends DetectedSchedule {
  id: string
  workbookId: string
  use: boolean
  chosen: string[]
  buildError?: string
}

interface WorkbookImport {
  id: string
  fingerprint: string
  file: File
  fileName: string
  fileSize: number
  status: WorkbookStatus
  error: string
  sheetCount: number
  sheets: SheetInput[] | null
  rows: Row[]
}

interface BuildFailure {
  rowId: string
  fileName: string
  sheet: string
  message: string
}

interface ImportPreview {
  set: ScheduleSet
  duplicates: ScheduleSetDuplicate[]
  conflicts: ScheduleSetConflict[]
  failures: BuildFailure[]
  selectedRows: number
  selectedFiles: number
}

const input = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const processingName = ref('')
const error = ref('')
const notice = ref('')
const dragging = ref(false)
const remember = ref(true)
const workbooks = ref<WorkbookImport[]>([])
const preview = shallowRef<ImportPreview | null>(null)
const acknowledgeConflicts = ref(false)
const acknowledgeFailures = ref(false)
let fileSequence = 0

const allRows = computed(() => workbooks.value.flatMap((w) => w.rows))
const usable = computed(() => allRows.value.filter((r) => r.use && r.chosen.length && workbookFor(r.workbookId)?.status === 'valid'))
const validFileCount = computed(() => workbooks.value.filter((w) => w.status === 'valid').length)
const invalidFileCount = computed(() => workbooks.value.filter((w) => w.status === 'invalid').length)
const queuedFileCount = computed(() => workbooks.value.filter((w) => w.status === 'queued' || w.status === 'reading').length)
const totalBytes = computed(() => workbooks.value.reduce((sum, w) => sum + w.fileSize, 0))

function workbookFor(id: string): WorkbookImport | undefined {
  return workbooks.value.find((w) => w.id === id)
}

function updateWorkbook(id: string, patch: Partial<WorkbookImport>) {
  workbooks.value = workbooks.value.map((w) => w.id === id ? { ...w, ...patch } : w)
}

function fingerprint(file: File): string {
  return `${file.name}\u0000${file.size}\u0000${file.lastModified}`
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function pick() {
  if (!busy.value && !preview.value) input.value?.click()
}

function invalidatePreview() {
  preview.value = null
  acknowledgeConflicts.value = false
  acknowledgeFailures.value = false
}

function identityKey(row: Row): string {
  return [row.unit.trim().toLocaleLowerCase('vi'), row.grid.trim().toLocaleLowerCase('vi'), [...row.classes].sort((a, b) => a.localeCompare(b, 'vi')).join('|')].join('\u001f')
}

function rowSources(row: Row): string[] {
  const key = identityKey(row)
  return [...new Set(allRows.value
    .filter((other) => other.id !== row.id && other.workbookId !== row.workbookId && identityKey(other) === key)
    .map((other) => workbookFor(other.workbookId)?.fileName ?? '')
    .filter(Boolean))]
}

function setRowUse(row: Row, value: boolean) {
  invalidatePreview()
  row.use = value
  if (!value) row.buildError = undefined
}

function toggleCatalog(row: Row, name: string) {
  invalidatePreview()
  row.buildError = undefined
  row.chosen = row.chosen.includes(name) ? row.chosen.filter((x) => x !== name) : [...row.chosen, name]
}

function removeWorkbook(id: string) {
  if (busy.value) return
  invalidatePreview()
  workbooks.value = workbooks.value.filter((w) => w.id !== id)
}

function removeAllWorkbooks() {
  if (busy.value) return
  invalidatePreview()
  workbooks.value = []
  notice.value = ''
  error.value = ''
}

async function handleFiles(fileList?: FileList | File[] | null) {
  if (busy.value || preview.value) return
  const incoming = Array.from(fileList ?? [])
  if (!incoming.length) return

  error.value = ''
  notice.value = ''
  const existing = new Set(workbooks.value.map((w) => w.fingerprint))
  const added: WorkbookImport[] = []
  let repeated = 0

  for (const file of incoming) {
    const fp = fingerprint(file)
    if (existing.has(fp)) {
      repeated++
      continue
    }
    existing.add(fp)
    added.push({
      id: `xlsx-${Date.now()}-${++fileSequence}`,
      fingerprint: fp,
      file: markRaw(file),
      fileName: file.name,
      fileSize: file.size,
      status: 'queued',
      error: '',
      sheetCount: 0,
      sheets: null,
      rows: [],
    })
  }

  if (!added.length) {
    notice.value = repeated ? 'Các file vừa chọn đã có trong danh sách; không thêm bản sao.' : ''
    return
  }

  workbooks.value = [...workbooks.value, ...added]
  if (repeated) notice.value = `Đã bỏ qua ${repeated} file trùng tên, dung lượng và thời điểm sửa với file đã có.`
  busy.value = true

  // Đọc tuần tự để tránh dùng quá nhiều RAM trên điện thoại; lỗi file nào chỉ ảnh hưởng file đó.
  for (const entry of added) {
    processingName.value = entry.fileName
    updateWorkbook(entry.id, { status: 'reading', error: '' })
    try {
      const sheets = await readWorkbook(entry.file)
      const detected = detectSchedules(sheets)
      if (!detected.length) {
        throw new Error('Không tìm thấy sheet thời khóa biểu theo mẫu (hàng tiêu đề “LỚP” và các ô mã môn như 6331H, 5133…). Sheet ẩn được bỏ qua.')
      }
      if (!detected.some((d) => d.catalogs.length)) {
        throw new Error('Tìm thấy sheet lịch nhưng không có danh mục môn học nào khớp. Cần các cột mã/ký hiệu, tên môn, khối học/đối tượng và giảng viên.')
      }
      const rows = detected.map((d) => ({
        ...d,
        id: `${entry.id}:${d.grid}`,
        workbookId: entry.id,
        use: d.catalogs.length > 0,
        chosen: [...d.catalogs],
      }))
      updateWorkbook(entry.id, {
        status: 'valid',
        sheetCount: sheets.length,
        sheets: markRaw(sheets),
        rows,
      })
    } catch (e) {
      updateWorkbook(entry.id, {
        status: 'invalid',
        error: e instanceof Error ? e.message : 'Không đọc được file Excel.',
        sheets: null,
        rows: [],
      })
    }
  }

  processingName.value = ''
  busy.value = false
}

function onChange(ev: Event) {
  const el = ev.target as HTMLInputElement
  void handleFiles(el.files)
  el.value = '' // cho phép chọn lại cùng một file sau khi đã xóa khỏi danh sách
}

function onDrop(ev: DragEvent) {
  dragging.value = false
  void handleFiles(ev.dataTransfer?.files)
}

function preparePreview() {
  error.value = ''
  invalidatePreview()
  const selectedRows = usable.value
  if (!selectedRows.length) {
    error.value = 'Hãy chọn ít nhất một lịch có danh mục hợp lệ.'
    return
  }

  const workbookSets: ScheduleSet[] = []
  const failures: BuildFailure[] = []

  for (const row of selectedRows) {
    row.buildError = undefined
    const workbook = workbookFor(row.workbookId)
    if (!workbook?.sheets) {
      const message = 'Không còn dữ liệu nguồn của file này. Hãy xóa file và chọn lại.'
      row.buildError = message
      failures.push({ rowId: row.id, fileName: workbook?.fileName ?? '(file không rõ)', sheet: row.grid, message })
      continue
    }
    try {
      const built = buildScheduleSet(workbook.sheets, [{ grid: row.grid, catalogs: row.chosen }])
      workbookSets.push({
        version: 2,
        schedules: built.schedules.map((schedule) => ({
          ...schedule,
          meta: { ...schedule.meta, sourceFile: workbook.fileName },
          subjects: schedule.subjects.map((subject) => ({ ...subject, sourceFile: workbook.fileName })),
        })),
      })
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Không phân tích được sheet này.'
      row.buildError = message
      failures.push({ rowId: row.id, fileName: workbook.fileName, sheet: row.grid, message })
    }
  }

  const combined = combineScheduleSets(workbookSets)
  if (!combined.set.schedules.length) {
    error.value = failures.length
      ? 'Không có lịch nào phân tích thành công. Hãy kiểm tra các dòng có lỗi bên dưới.'
      : 'Không có lịch hợp lệ nào được chọn.'
    return
  }

  preview.value = {
    set: combined.set,
    duplicates: combined.duplicates,
    conflicts: combined.conflicts,
    failures,
    selectedRows: selectedRows.length,
    selectedFiles: new Set(selectedRows.map((r) => r.workbookId)).size,
  }
}

function applyPreview() {
  const current = preview.value
  if (!current) return
  if (current.conflicts.length && !acknowledgeConflicts.value) {
    error.value = 'Hãy xác nhận đã kiểm tra các lịch cùng đơn vị/lớp nhưng có nội dung khác nhau.'
    return
  }
  if (current.failures.length && !acknowledgeFailures.value) {
    error.value = 'Một số sheet không xử lý được. Hãy xác nhận chỉ nhập các lịch hợp lệ và bỏ qua các sheet lỗi.'
    return
  }
  emit('loaded', current.set, remember.value)
}

const pct = (x: number) => Math.round(x * 100) + '%'
</script>

<template>
  <div class="min-h-screen">
    <header class="screen-line-b pt-[env(safe-area-inset-top)]">
      <div class="frame mono flex h-12 items-center gap-2 px-4 text-sm font-semibold"><span class="text-lg leading-none">/</span>Lịch huấn luyện</div>
    </header>

    <div class="frame min-h-[calc(100vh-3rem)] pb-10">
      <section class="screen-line-b px-4 pb-7 pt-8">
        <p class="mono text-xs text-muted-foreground">Fig. 1. Bắt đầu</p>
        <h1 class="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Tải file Excel lịch học</h1>
        <p class="mt-2 max-w-prose text-muted-foreground">Có thể chọn nhiều file lịch cùng lúc. Hệ thống kiểm tra từng file riêng, chỉ gộp các lịch đúng mẫu và giữ lại nguồn file để tiện đối chiếu.</p>
      </section>
      <div class="hatch screen-line-b h-4" aria-hidden="true" />

      <section class="screen-line-b space-y-4 px-4 py-5">
        <div class="space-y-2 rounded-lg border px-3 py-3">
          <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs">
            <span class="flex items-center gap-1.5">
              <Wifi v-if="install.online.value" class="size-3.5 text-muted-foreground" />
              <WifiOff v-else class="size-3.5 text-muted-foreground" />
              {{ install.online.value ? 'Đang có mạng' : 'Đang ngoại tuyến' }}
            </span>
            <span class="flex items-center gap-1.5">
              <ShieldCheck v-if="install.offlineReady.value" class="size-3.5" />
              <TriangleAlert v-else class="size-3.5 text-muted-foreground" />
              {{ install.offlineReady.value ? 'Ứng dụng đã cache để dùng offline' : 'Chưa xác nhận cache offline' }}
            </span>
          </div>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button variant="outline" class="shrink-0" :disabled="install.cacheBusy.value" @click="install.prepareOffline()">
              <Download v-if="!install.cacheBusy.value" class="size-4" />
              {{ install.cacheBusy.value ? 'Đang chuẩn bị…' : 'Chuẩn bị dùng offline' }}
            </Button>
            <p class="min-w-0 text-xs text-muted-foreground" role="status" aria-live="polite">
              {{ install.cacheMessage.value || 'Nên chuẩn bị cache khi có mạng trước khi đem thiết bị ra khu vực mất sóng.' }}
            </p>
          </div>
          <div v-if="install.cacheBusy.value" class="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Tiến trình chuẩn bị offline" :aria-valuenow="install.cacheProgress.value" aria-valuemin="0" aria-valuemax="100">
            <div class="h-full rounded-full bg-foreground transition-[width] duration-300" :style="{ width: `${install.cacheProgress.value}%` }" />
          </div>
          <p v-if="install.cachedAssetCount.value > 0" class="mono text-center text-xs text-muted-foreground">{{ install.cachedAssetCount.value }} tài nguyên đã có trong cache ứng dụng.</p>
        </div>

        <div
          class="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed p-7 text-center transition-colors sm:p-9"
          :class="[dragging ? 'border-primary bg-muted' : 'hover:bg-muted/50', busy || preview ? 'cursor-not-allowed opacity-60' : '']"
          role="button"
          :aria-disabled="busy || !!preview"
          tabindex="0"
          @click="pick"
          @keydown.enter.prevent="pick"
          @keydown.space.prevent="pick"
          @dragover.prevent="!busy && !preview && (dragging = true)"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <Upload class="size-7 text-muted-foreground" />
          <p class="font-medium">{{ busy ? `Đang đọc ${processingName}…` : 'Chọn hoặc kéo thả nhiều file Excel vào đây' }}</p>
          <p class="mono text-xs text-muted-foreground">.xlsx · .xlsm · .xls · Tối đa 25 MB/file</p>
          <p class="max-w-2xl text-sm text-muted-foreground">File được kiểm tra độc lập. File sai định dạng/mẫu sẽ hiện lý do và không ngăn các file hợp lệ khác được nhập. Không có chế độ tự ánh xạ file sai cấu trúc.</p>
        </div>
        <input ref="input" type="file" multiple class="hidden" accept=".xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" :disabled="busy || !!preview" @change="onChange" />

        <Alert v-if="error" variant="destructive">
          <AlertTitle>Chưa thể tiếp tục</AlertTitle>
          <AlertDescription>{{ error }}</AlertDescription>
        </Alert>
        <Alert v-if="notice" variant="default">
          <AlertDescription>{{ notice }}</AlertDescription>
        </Alert>
      </section>

      <section v-if="workbooks.length" class="screen-line-b space-y-4 px-4 py-5">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-xl font-semibold">Danh sách file <sup class="mono align-super text-xs font-normal text-muted-foreground">({{ workbooks.length }})</sup></h2>
            <p class="mt-1 text-sm text-muted-foreground">{{ validFileCount }} hợp lệ · {{ invalidFileCount }} lỗi · {{ queuedFileCount }} đang xử lý · tổng {{ formatSize(totalBytes) }}</p>
          </div>
          <Button variant="outline" size="sm" :disabled="busy || !!preview" @click="removeAllWorkbooks">Xóa danh sách</Button>
        </header>

        <article v-for="wb in workbooks" :key="wb.id" class="overflow-hidden rounded-xl border bg-background">
          <header class="flex flex-wrap items-start justify-between gap-3 border-b p-3 sm:p-4">
            <div class="flex min-w-0 flex-1 items-start gap-2.5">
              <FileSpreadsheet class="mt-0.5 size-5 shrink-0 text-primary" />
              <div class="min-w-0">
                <p class="break-all font-medium">{{ wb.fileName }}</p>
                <p class="mono mt-1 text-xs text-muted-foreground">{{ formatSize(wb.fileSize) }}<span v-if="wb.sheetCount"> · {{ wb.sheetCount }} sheet có dữ liệu</span><span v-if="wb.status === 'valid'"> · {{ wb.rows.length }} lịch nhận diện</span></p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <span v-if="wb.status === 'valid'" class="inline-flex items-center gap-1 rounded-full border border-primary/40 px-2 py-1 text-xs"><CheckCircle2 class="size-3.5"/>Hợp lệ</span>
              <span v-else-if="wb.status === 'invalid'" class="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-2 py-1 text-xs text-destructive"><TriangleAlert class="size-3.5"/>Không hợp lệ</span>
              <span v-else class="rounded-full border px-2 py-1 text-xs text-muted-foreground">{{ wb.status === 'reading' ? 'Đang đọc' : 'Đang chờ' }}</span>
              <button v-if="!busy && !preview" type="button" class="flex size-9 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted hover:text-foreground" :aria-label="`Xóa ${wb.fileName}`" @click="removeWorkbook(wb.id)"><X class="size-4"/></button>
            </div>
          </header>

          <div v-if="wb.status === 'invalid'" class="p-4">
            <Alert variant="destructive">
              <AlertTitle>Không thể dùng file này</AlertTitle>
              <AlertDescription>{{ wb.error }}</AlertDescription>
            </Alert>
            <p class="mt-2 text-xs text-muted-foreground">File này sẽ không được gộp. Các file khác hợp lệ vẫn có thể tiếp tục.</p>
          </div>
          <div v-else-if="wb.status === 'queued' || wb.status === 'reading'" class="p-4 text-sm text-muted-foreground">{{ wb.status === 'reading' ? 'Đang đọc và kiểm tra cấu trúc workbook…' : 'Đang chờ tới lượt đọc.' }}</div>
          <div v-else class="space-y-3 p-3 sm:p-4">
            <p class="text-sm text-muted-foreground">Tự ghép từng sheet lịch với danh mục môn học/giảng viên. Bỏ chọn sheet không cần; có thể điều chỉnh danh mục nếu hệ thống gợi ý chưa đúng.</p>
            <ul class="divide-y rounded-lg border">
              <li v-for="r in wb.rows" :key="r.id" class="space-y-2 p-3" :class="r.use ? '' : 'opacity-70'">
                <AppCheckbox :model-value="r.use" :disabled="!r.chosen.length || !!preview" class="min-w-0" @update:model-value="(v) => setRowUse(r, v)">
                  <span class="block font-medium">{{ r.unit || 'Lịch' }} · {{ r.grid.trim() }}</span>
                  <span class="mono mt-0.5 block text-xs text-muted-foreground">{{ r.classes.length }} lớp: {{ r.classes.join(', ') }}</span>
                </AppCheckbox>
                <div class="flex flex-wrap items-center gap-1.5 pl-7">
                  <span class="mono text-xs text-muted-foreground">Danh mục</span>
                  <button
                    v-for="c in r.candidates.filter((x) => x.coverage > 0)"
                    :key="c.catalog"
                    type="button"
                    class="mono min-h-8 rounded-md border px-2 py-1 text-xs transition-colors"
                    :class="r.chosen.includes(c.catalog) ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
                    :disabled="!!preview"
                    @click="toggleCatalog(r, c.catalog)"
                  >{{ c.catalog.replace('Danh mục ', '') }} · {{ pct(c.coverage) }}</button>
                  <span v-if="!r.candidates.some((x) => x.coverage > 0)" class="text-xs text-destructive">Không có danh mục khớp</span>
                </div>
                <p v-if="r.coverage < 1 && r.catalogs.length" class="flex items-start gap-1.5 pl-7 text-xs text-muted-foreground"><TriangleAlert class="mt-0.5 size-3.5 shrink-0"/>{{ pct(r.coverage) }} mã môn có trong danh mục; phần còn lại chưa có tên/giảng viên.</p>
                <div v-if="rowSources(r).length" class="rounded-md border border-amber-500/50 bg-amber-500/5 px-3 py-2 text-xs leading-relaxed">
                  <strong>Kiểm tra bản trùng:</strong> cùng đơn vị, tên sheet và danh sách lớp cũng xuất hiện trong {{ rowSources(r).join(', ') }}. Nếu đây là file cập nhật, hãy chỉ chọn bản lịch cần dùng để tránh trộn lịch cũ và mới.
                </div>
                <Alert v-if="r.buildError" variant="destructive"><AlertTitle>Không dựng được lịch này</AlertTitle><AlertDescription>{{ r.buildError }}. Bỏ chọn lịch này hoặc chọn file khác để tiếp tục.</AlertDescription></Alert>
              </li>
            </ul>
          </div>
        </article>

        <div class="rounded-xl border p-4 space-y-3">
          <AppCheckbox v-model="remember" :disabled="!!preview" class="text-sm">
            Ghi nhớ lịch trên thiết bị này để lần sau mở lên là thấy ngay.
            <span class="mt-1 block text-xs text-muted-foreground">Chỉ lưu lịch đã phân tích và lựa chọn của bạn trong trình duyệt, không lưu file gốc. Có thể xóa bất cứ lúc nào.</span>
          </AppCheckbox>
          <Button class="w-full" :disabled="busy || !!preview || !usable.length" @click="preparePreview"><Layers class="size-4"/>Kiểm tra và gộp {{ usable.length }} lịch</Button>
        </div>
      </section>

      <section v-if="preview" class="screen-line-b space-y-4 px-4 py-5" aria-live="polite">
        <div class="rounded-xl border-2 border-primary/50 bg-primary/5 p-4 sm:p-5">
          <div class="flex items-start gap-3">
            <CheckCircle2 class="mt-0.5 size-6 shrink-0 text-primary"/>
            <div class="min-w-0 flex-1">
              <h2 class="text-xl font-semibold">Kiểm tra trước khi áp dụng</h2>
              <p class="mt-1 text-sm text-muted-foreground">{{ preview.set.schedules.length }} lịch sẽ được đưa vào ứng dụng từ {{ preview.selectedFiles }} file, sau khi loại bỏ các lịch trùng khớp hoàn toàn.</p>
            </div>
          </div>
          <div class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div class="rounded-lg border bg-background p-3"><p class="mono text-xs text-muted-foreground">FILE HỢP LỆ</p><p class="mt-1 text-2xl font-semibold">{{ preview.selectedFiles }}</p></div>
            <div class="rounded-lg border bg-background p-3"><p class="mono text-xs text-muted-foreground">LỊCH ĐÃ CHỌN</p><p class="mt-1 text-2xl font-semibold">{{ preview.selectedRows }}</p></div>
            <div class="rounded-lg border bg-background p-3"><p class="mono text-xs text-muted-foreground">BẢN TRÙNG BỎ QUA</p><p class="mt-1 text-2xl font-semibold">{{ preview.duplicates.length }}</p></div>
            <div class="rounded-lg border bg-background p-3"><p class="mono text-xs text-muted-foreground">BẢN CẦN ĐỐI CHIẾU</p><p class="mt-1 text-2xl font-semibold">{{ preview.conflicts.length }}</p></div>
          </div>

          <div v-if="preview.duplicates.length" class="mt-4 rounded-lg border border-primary/30 bg-background p-3 text-sm">
            <p class="font-medium">Đã bỏ qua {{ preview.duplicates.length }} lịch trùng khớp hoàn toàn</p>
            <ul class="mt-2 space-y-1 text-xs text-muted-foreground">
              <li v-for="(duplicate, i) in preview.duplicates.slice(0, 8)" :key="`${duplicate.sheet}|${duplicate.duplicateSourceFile}|${i}`">{{ duplicate.unit }} · {{ duplicate.sheet }} — giữ {{ duplicate.keptSourceFile }}, bỏ bản trùng từ {{ duplicate.duplicateSourceFile }}.</li>
              <li v-if="preview.duplicates.length > 8">Còn {{ preview.duplicates.length - 8 }} lịch trùng khác.</li>
            </ul>
          </div>

          <div v-if="preview.conflicts.length" class="mt-4 rounded-lg border border-destructive/50 bg-background p-3">
            <p class="font-semibold text-destructive">Có lịch cùng đơn vị/sheet/lớp nhưng dữ liệu khác nhau</p>
            <p class="mt-1 text-sm text-muted-foreground">Có thể một file là lịch cũ, một file là lịch cập nhật. Nên quay lại và bỏ chọn bản không dùng. Nếu giữ cả hai, ứng dụng sẽ giữ thành hai nguồn lịch riêng, không tự gộp thành một lịch lớp.</p>
            <ul class="mt-3 space-y-2 text-sm">
              <li v-for="(conflict, i) in preview.conflicts" :key="`${conflict.sheet}|${conflict.otherSourceFile}|${i}`" class="rounded-md border p-2">
                <strong>{{ conflict.unit }} · {{ conflict.sheet }}</strong>
                <span class="block text-xs text-muted-foreground">Lớp: {{ conflict.classes.join(', ') }}</span>
                <span class="mt-1 block text-xs">{{ conflict.firstSourceFile }} <span class="text-muted-foreground">và</span> {{ conflict.otherSourceFile }}</span>
              </li>
            </ul>
            <div class="mt-3"><AppCheckbox v-model="acknowledgeConflicts" class="text-sm">Tôi đã đối chiếu và muốn giữ các bản lịch khác nhau này.</AppCheckbox></div>
          </div>

          <div v-if="preview.failures.length" class="mt-4 rounded-lg border border-amber-500/50 bg-background p-3">
            <p class="font-semibold">{{ preview.failures.length }} sheet không dựng được và sẽ bị bỏ qua</p>
            <ul class="mt-2 space-y-2 text-sm">
              <li v-for="failure in preview.failures" :key="failure.rowId" class="border-t pt-2 first:border-0 first:pt-0">
                <strong>{{ failure.fileName }} · {{ failure.sheet }}</strong>
                <span class="block text-xs text-muted-foreground">{{ failure.message }}</span>
              </li>
            </ul>
            <div class="mt-3"><AppCheckbox v-model="acknowledgeFailures" class="text-sm">Tôi đồng ý chỉ nhập các lịch dựng thành công và bỏ qua sheet lỗi.</AppCheckbox></div>
          </div>

          <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" @click="invalidatePreview">Quay lại chỉnh chọn</Button>
            <Button :disabled="(preview.conflicts.length > 0 && !acknowledgeConflicts) || (preview.failures.length > 0 && !acknowledgeFailures)" @click="applyPreview">Áp dụng {{ preview.set.schedules.length }} lịch</Button>
          </div>
        </div>
      </section>

      <p class="mono flex items-start justify-center gap-1.5 px-4 pt-6 text-center text-xs text-muted-foreground"><ShieldCheck class="mt-0.5 size-3.5 shrink-0"/>File được đọc ngay trên thiết bị, không tải lên máy chủ nào. Để dùng offline, hãy chuẩn bị cache khi đang có mạng.</p>
    </div>
  </div>
</template>
