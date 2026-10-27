<script setup lang="ts">
import { TriangleAlert, Upload, ShieldCheck, Wifi, WifiOff, Download } from '@lucide/vue'
import { readWorkbook } from '~/utils/excel-reader'
import { buildScheduleSet, detectSchedules, type DetectedSchedule, type ScheduleSet, type SheetInput } from '~/utils/schedule-core'

const emit = defineEmits<{ (e: 'loaded', set: ScheduleSet, remember: boolean): void }>()
const install = useInstall()

interface Row extends DetectedSchedule {
  use: boolean
  chosen: string[]
}

const input = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const error = ref('')
const dragging = ref(false)
const remember = ref(true)

const fileName = ref('')
const fileSize = ref(0)
const sheetCount = ref(0)
const sheets = shallowRef<SheetInput[] | null>(null) // dữ liệu lớn: không cần theo dõi sâu
const rows = ref<Row[]>([])

const usable = computed(() => rows.value.filter((r) => r.use && r.chosen.length))

function pick() {
  input.value?.click()
}

async function handleFile(file: File | undefined | null) {
  if (!file) return
  error.value = ''
  sheets.value = null
  rows.value = []
  busy.value = true
  fileName.value = file.name
  fileSize.value = file.size
  try {
    const all = await readWorkbook(file)
    sheetCount.value = all.length
    const det = detectSchedules(all)
    if (!det.length) {
      throw new Error('Không tìm thấy sheet thời khóa biểu (sheet có hàng tiêu đề "LỚP" và các ô mã môn như 6331H, 5133…). Sheet ẩn bị bỏ qua.')
    }
    if (!det.some((d) => d.catalogs.length)) {
      throw new Error('Tìm thấy sheet lịch nhưng không có sheet danh mục môn học nào khớp (cần các cột Mã/Ký hiệu, Tên môn học, Khối học/Đối tượng, Giảng viên).')
    }
    sheets.value = all
    rows.value = det.map((d) => ({ ...d, use: d.catalogs.length > 0, chosen: [...d.catalogs] }))
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Không đọc được file.'
  } finally {
    busy.value = false
  }
}

function toggleCatalog(r: Row, name: string) {
  r.chosen = r.chosen.includes(name) ? r.chosen.filter((x) => x !== name) : [...r.chosen, name]
}

function confirm() {
  if (!sheets.value) return
  error.value = ''
  try {
    const set = buildScheduleSet(
      sheets.value,
      usable.value.map((r) => ({ grid: r.grid, catalogs: r.chosen })),
    )
    emit('loaded', set, remember.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Không phân tích được lịch từ các sheet đã chọn.'
  }
}

const pct = (x: number) => Math.round(x * 100) + '%'

function onChange(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0]
  void handleFile(f)
  ;(ev.target as HTMLInputElement).value = '' // cho phép chọn lại cùng một file
}

function onDrop(ev: DragEvent) {
  dragging.value = false
  void handleFile(ev.dataTransfer?.files?.[0])
}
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
        <p class="mt-2 max-w-prose text-muted-foreground">Xem môn học, thời khóa biểu và nhắc lịch ngày mai — mọi thứ xử lý ngay trên thiết bị của bạn.</p>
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
            <div class="h-full rounded-full bg-primary transition-[width] duration-300" :style="{ width: `${install.cacheProgress.value}%` }" />
          </div>
          <p v-if="install.cachedAssetCount.value > 0" class="mono text-center text-xs text-muted-foreground">{{ install.cachedAssetCount.value }} tài nguyên đã có trong cache ứng dụng.</p>
        </div>
        <div
          class="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed p-9 text-center transition-colors"
          :class="dragging ? 'border-primary bg-accent/50 ring-2 ring-primary/15' : 'hover:bg-muted/50'"
          role="button"
          tabindex="0"
          @click="pick"
          @keydown.enter.prevent="pick"
          @keydown.space.prevent="pick"
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <Upload class="size-7 text-muted-foreground" />
          <p class="font-medium">{{ busy ? 'Đang đọc file…' : 'Chọn hoặc kéo thả file Excel vào đây' }}</p>
          <p class="mono text-xs text-muted-foreground">.xlsx · .xlsm · .xls</p>
        </div>
        <input ref="input" type="file" class="hidden" accept=".xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" @change="onChange" />

        <Alert v-if="error" variant="destructive">
          <AlertTitle>Không thể đọc lịch</AlertTitle>
          <AlertDescription>{{ error }}</AlertDescription>
        </Alert>
      </section>

      <template v-if="rows.length">
        <Panel :title="`Tìm thấy ${rows.length} lịch`" :caption="`${fileName} · ${(fileSize / 1024).toFixed(0)} KB · ${sheetCount} sheet`" flush>
          <p class="px-4 pb-3 text-sm text-muted-foreground">Mỗi sheet lịch đã được tự ghép với danh mục (môn học, giảng viên) khớp nhất. Bỏ chọn sheet không cần; bấm tên danh mục để thêm/bớt nếu ghép chưa đúng.</p>
          <ul class="border-t">
            <li v-for="r in rows" :key="r.grid" class="space-y-2 border-b px-4 py-3" :class="r.use ? '' : 'opacity-50'">
              <div class="flex items-start gap-3">
                <AppCheckbox v-model="r.use" :disabled="!r.chosen.length" class="min-w-0 flex-1">
                  <span class="block font-medium">{{ r.unit || 'Lịch' }} · {{ r.grid.trim() }}</span>
                  <span class="mono block text-xs text-muted-foreground">{{ r.classes.length }} lớp: {{ r.classes.join(', ') }}</span>
                </AppCheckbox>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 pl-7">
                <span class="mono text-xs text-muted-foreground">Danh mục</span>
                <button
                  v-for="c in r.candidates.filter((x) => x.coverage > 0)"
                  :key="c.catalog"
                  type="button"
                  class="mono rounded-md border px-2 py-1 text-xs transition-colors"
                  :class="r.chosen.includes(c.catalog) ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
                  @click="toggleCatalog(r, c.catalog)"
                >
                  {{ c.catalog.replace('Danh mục ', '') }} · {{ pct(c.coverage) }}
                </button>
                <span v-if="!r.candidates.some((x) => x.coverage > 0)" class="text-xs text-destructive">Không có danh mục khớp</span>
              </div>
              <p v-if="r.coverage < 1 && r.catalogs.length" class="flex items-start gap-1.5 pl-7 text-xs text-muted-foreground">
                <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
                {{ pct(r.coverage) }} mã môn của lịch này có trong danh mục; phần còn lại chưa có tên/giảng viên (ghi ở mục Cảnh báo).
              </p>
            </li>
          </ul>
          <div class="space-y-3 px-4 py-4">
            <AppCheckbox v-model="remember" class="text-sm">
              Ghi nhớ lịch trên thiết bị này để lần sau mở lên là thấy ngay.
              <span class="mt-1 block text-xs text-muted-foreground">Chỉ lưu lịch đã đọc và lựa chọn của bạn trong trình duyệt, không lưu file gốc. Có thể xóa bất cứ lúc nào.</span>
            </AppCheckbox>
            <Button class="w-full" :disabled="!usable.length" @click="confirm">Tiếp tục ({{ usable.length }} lịch)</Button>
          </div>
        </Panel>
      </template>

      <p class="mono flex items-start justify-center gap-1.5 px-4 pt-6 text-center text-xs text-muted-foreground">
        <ShieldCheck class="mt-0.5 size-3.5 shrink-0" />File được đọc ngay trên thiết bị, không tải lên máy chủ nào. Chọn file Excel vẫn hoạt động offline khi ứng dụng đã cache thành công.
      </p>
    </div>
  </div>
</template>
