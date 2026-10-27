<script setup lang="ts">
import { CalendarPlus, CircleHelp, Download, FileUp, ShieldCheck, Trash2, TriangleAlert, UserRound, Wifi, WifiOff } from '@lucide/vue'
import { DEFAULT_PERIOD_TIMES, fold, formatVN, toIcs, type ScheduleData, type ScheduleSet, type ViewSession } from '~/utils/schedule-core'
import type { Profile } from '~/composables/useSchedule'
import type { FontScale, ThemePref } from '~/utils/theme'
import { downloadText } from '~/utils/ui'

const props = defineProps<{ set: ScheduleSet; data: ScheduleData; view: ViewSession[]; profile: Profile; who: string; realToday: string; asOf: string }>()
const emit = defineEmits<{
  (e: 'update-times', v: Record<string, string>): void
  (e: 'update:asOf', v: string): void
  (e: 'change-role'): void
  (e: 'upload'): void
  (e: 'clear'): void
  (e: 'guide'): void
}>()

const { pref, scale, set: setTheme, setScale } = useTheme()
const install = useInstall()
const masterOpen = ref(false)

const THEMES: Array<{ v: ThemePref; label: string; hint: string }> = [
  { v: 'light', label: 'Sáng', hint: 'Trắng, chữ đen mềm' },
  { v: 'warm', label: 'Kem', hint: 'Kem ngà · đỏ truyền thống · vàng tín hiệu' },
  { v: 'dark', label: 'Tối', hint: 'Nền gần đen' },
  { v: 'system', label: 'Tự động', hint: 'Theo điện thoại' },
]
const SCALES: Array<{ v: FontScale; label: string; cls: string }> = [
  { v: 'sm', label: 'Nhỏ', cls: 'text-sm' },
  { v: 'md', label: 'Vừa', cls: 'text-base' },
  { v: 'lg', label: 'Lớn', cls: 'text-xl' },
]

const alarm = ref(true)
const periodFields = computed(() => {
  const values = [...new Set([...Object.keys(DEFAULT_PERIOD_TIMES), ...props.data.periods])]
  return values.sort((a, b) => Number(a.split('-')[0]) - Number(b.split('-')[0]))
})
const scope = ref<'future' | 'all'>('future')
const scopeOptions = computed(() => [
  { value: 'future', label: `Từ hôm nay (${formatVN(props.realToday)}) trở đi` },
  { value: 'all', label: 'Cả học kỳ' },
])
const from = computed(() => (scope.value === 'future' ? props.realToday : ''))

const dayCount = computed(() => {
  const s = new Set<string>()
  for (const v of props.view) if (v.kind === 'subject' && (!from.value || v.date >= from.value)) s.add(v.date)
  return s.size
})

function exportIcs() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const text = toIcs(props.data, props.view, {
    calName: `Lịch ${props.who}`,
    from: from.value || undefined,
    alarmEve: alarm.value,
    times: props.profile.periodTimes,
    stamp,
  })
  const slug = fold(props.who).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lich'
  downloadText(`lich-${slug}.ics`, text, 'text/calendar;charset=utf-8', false)
}

function setTime(p: string, v: string) {
  const next = { ...props.profile.periodTimes }
  next[p] = v.trim()
  emit('update-times', next)
}
</script>

<template>
  <div>
    <header class="screen-line-b flex flex-wrap items-end justify-between gap-3 px-4 pb-4 pt-6">
      <div><p class="mono text-xs text-muted-foreground">Fig. 5. Tùy chỉnh</p><h2 class="mt-1 text-2xl font-semibold tracking-tight">Cài đặt</h2></div>
      <Button variant="outline" class="min-h-11" @click="emit('guide')"><CircleHelp class="mr-1.5 size-4" />Hướng dẫn sử dụng</Button>
    </header>

    <AccordionCard title="Hiển thị" hint="Màu Trường Sĩ quan Thông tin và cỡ chữ dễ nhìn" open>
      <div class="space-y-2">
        <div class="mono text-xs text-muted-foreground">GIAO DIỆN</div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            v-for="t in THEMES"
            :key="t.v"
            type="button"
            class="rounded-lg border p-3 text-left transition-colors"
            :class="pref === t.v ? 'border-primary bg-accent/70 text-primary shadow-sm ring-1 ring-primary/15' : 'hover:bg-muted/50'"
            :aria-pressed="pref === t.v"
            @click="setTheme(t.v)"
          >
            <span class="block text-sm font-medium">{{ t.label }}</span>
            <span class="block text-xs text-muted-foreground">{{ t.hint }}</span>
          </button>
        </div>
      </div>
      <div data-tour="settings-display" class="space-y-2 rounded-lg border border-border p-3">
        <div class="mono text-xs text-muted-foreground">CỠ CHỮ</div>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="z in SCALES"
            :key="z.v"
            type="button"
            class="rounded-lg border py-2 font-medium transition-colors"
            :class="[z.cls, scale === z.v ? 'border-primary bg-accent/70 text-primary shadow-sm ring-1 ring-primary/15' : 'hover:bg-muted/50']"
            :aria-pressed="scale === z.v"
            @click="setScale(z.v)"
          >
            {{ z.label }}
          </button>
        </div>
      </div>
      <p class="text-sm text-muted-foreground">Gợi ý: dùng "Kem" hoặc "Tối" khi xem buổi tối; tăng cỡ chữ nếu phải đưa điện thoại ra xa.</p>
    </AccordionCard>

    <AccordionCard title="Nhắc lịch trên điện thoại" hint="Xuất file .ics vào Google / Apple / Outlook Calendar">
      <p class="text-sm text-muted-foreground">
        Web không thể tự gửi thông báo khi đã đóng ứng dụng. Cách chắc chắn hơn: tải file lịch rồi thêm vào ứng dụng Lịch, điện thoại sẽ tự nhắc kể cả khi không mở web và không có mạng.
      </p>
      <div class="grid gap-3 text-sm sm:grid-cols-2">
        <label class="space-y-1">
          <span class="mono text-xs text-muted-foreground">PHẠM VI</span>
          <AppSelect v-model="scope" :options="scopeOptions" aria-label="Phạm vi xuất lịch" />
        </label>
        <div class="flex items-center sm:items-end sm:pb-2.5">
          <AppCheckbox v-model="alarm">Nhắc lúc 20:00 tối hôm trước</AppCheckbox>
        </div>
      </div>
      <Button class="w-full sm:w-auto" :disabled="!dayCount" @click="exportIcs"><CalendarPlus class="mr-1.5 size-4" />Tải lịch .ics ({{ dayCount }} ngày có học)</Button>
      <p class="text-xs text-muted-foreground">
        Buổi có giờ được cấu hình sẽ xuất thành sự kiện có giờ bắt đầu/kết thúc; tiết chưa có giờ sẽ xuất thành sự kiện cả ngày. Khi lịch đổi: tải file Excel mới, xuất lại và xóa lịch cũ trong ứng dụng Lịch để tránh trùng.
        Trên iPhone nên mở web bằng Safari (không phải ứng dụng đã cài) khi tải file .ics.
      </p>
    </AccordionCard>

    <AccordionCard title="Giờ học theo tiết" hint="Tùy chọn, để hiện giờ và đếm ngược">
      <p class="text-sm text-muted-foreground">
        Mặc định dùng khung giờ học chuẩn. Bạn có thể sửa từng tiết hoặc xóa giờ của tiết không cần đặt thời gian; giờ đã đặt sẽ được dùng trong đếm ngược và file .ics. Chỉ lưu trên thiết bị của bạn.
      </p>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label v-for="p in periodFields" :key="p" class="flex min-w-0 flex-col gap-2">
          <span class="mono text-xs text-muted-foreground">TIẾT {{ p }}</span>
          <Input :model-value="profile.periodTimes[p] ?? DEFAULT_PERIOD_TIMES[p] ?? ''" placeholder="06:45–08:20" class="mono text-base" @update:model-value="(v) => setTime(p, String(v))" />
        </label>
      </div>
    </AccordionCard>

    <AccordionCard tour-id="settings-offline" title="Cài ứng dụng & dùng offline" hint="Thêm vào màn hình chính và kiểm tra trạng thái ngoại tuyến">
      <p v-if="install.standalone.value" class="text-sm">Đang chạy dưới dạng ứng dụng đã cài.</p>
      <template v-else>
        <Button v-if="install.canInstall.value" @click="install.install()"><Download class="mr-1.5 size-4" />Cài ứng dụng lên màn hình chính</Button>
        <p v-else-if="install.ios.value" class="text-sm">iPhone/iPad: mở bằng <b>Safari</b> → nút <b>Chia sẻ</b> → <b>Thêm vào MH chính</b>.</p>
        <p v-else class="text-sm">Android/Chrome: menu <b>⋮</b> → <b>Cài đặt ứng dụng</b> (hoặc <b>Thêm vào màn hình chính</b>). Windows: biểu tượng cài đặt ở thanh địa chỉ Chrome/Edge.</p>
      </template>
      <div class="mt-3 space-y-3 rounded-lg border p-3">
        <div class="flex items-center gap-2 text-sm">
          <Wifi v-if="install.online.value" class="size-4 shrink-0 text-muted-foreground" />
          <WifiOff v-else class="size-4 shrink-0 text-muted-foreground" />
          <span>Mạng: <b>{{ install.online.value ? 'Đang có mạng' : 'Đang ngoại tuyến' }}</b></span>
        </div>
        <div class="flex items-start gap-2 text-sm">
          <ShieldCheck v-if="install.offlineReady.value" class="mt-0.5 size-4 shrink-0 text-foreground" />
          <TriangleAlert v-else class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p class="min-w-0">
            <b>{{ install.offlineReady.value ? 'Ứng dụng đã sẵn sàng offline' : 'Chưa xác nhận bộ nhớ offline' }}</b>
            <span class="mt-0.5 block text-xs text-muted-foreground">{{ install.offlineReady.value ? 'Service Worker đang kiểm soát trang và đã tìm thấy cache trang chính.' : 'Nhấn “Chuẩn bị dùng offline” khi có mạng để đăng ký/cập nhật Service Worker và kiểm tra bộ nhớ cache. Không thử bằng npm run dev.' }}</span>
          </p>
        </div>
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button data-tour="offline-prepare-button" :disabled="install.cacheBusy.value" variant="outline" class="shrink-0" @click="install.prepareOffline()">
            <Download v-if="!install.cacheBusy.value" class="size-4" />
            <span>{{ install.cacheBusy.value ? 'Đang chuẩn bị…' : 'Chuẩn bị dùng offline' }}</span>
          </Button>
          <p class="min-w-0 text-xs text-muted-foreground" role="status" aria-live="polite">
            {{ install.cacheMessage.value || 'Nút này sẽ đăng ký/cập nhật Service Worker và xác minh cache của bản ứng dụng hiện tại.' }}
          </p>
        </div>
        <div v-if="install.cacheBusy.value" class="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Tiến trình chuẩn bị offline" :aria-valuenow="install.cacheProgress.value" aria-valuemin="0" aria-valuemax="100">
          <div class="h-full rounded-full bg-primary transition-[width] duration-300" :style="{ width: `${install.cacheProgress.value}%` }" />
        </div>
        <p v-if="install.cachedAssetCount.value > 0" class="mono text-xs text-muted-foreground">Đã phát hiện {{ install.cachedAssetCount.value }} tài nguyên trong precache của ứng dụng.</p>
      </div>
      <p class="mt-2 text-xs text-muted-foreground">File Excel được đọc ngay trên thiết bị, không tải lên máy chủ. Bật “Ghi nhớ” khi nạp file để lịch đã phân tích còn dùng được sau khi đóng ứng dụng. Lần đầu phải mở khi có mạng qua HTTPS/localhost và chuẩn bị cache thành công; sau đó mới dùng ngoại tuyến.</p>
    </AccordionCard>

    <AccordionCard title="Tra cứu mã môn" hint="Tổng hợp từ mọi danh mục, phát hiện mã trùng / thiếu" @toggle="(o) => (masterOpen = o)">
      <MasterCatalog v-if="masterOpen" :set="set" />
    </AccordionCard>

    <AccordionCard tour-id="settings-role" title="Dữ liệu & vai trò" hint="Đổi lớp, tải file khác, xóa dữ liệu">
      <dl class="mono grid grid-cols-[6.5rem_1fr] gap-y-1.5 text-xs">
        <dt class="text-muted-foreground">Nguồn lịch</dt>
        <dd class="min-w-0 break-words">{{ data.meta.gridSheet }} + {{ data.meta.catalogSheet }}</dd>
        <template v-if="data.meta.sourceFile">
          <dt class="text-muted-foreground">File Excel</dt>
          <dd class="min-w-0 break-words">{{ data.meta.sourceFile }}</dd>
        </template>
        <dt class="text-muted-foreground">Phạm vi lịch</dt>
        <dd>{{ formatVN(data.meta.firstDate) }} – {{ formatVN(data.meta.lastDate) }}</dd>
        <dt class="text-muted-foreground">Phê duyệt</dt>
        <dd>{{ data.meta.approvedOn || '—' }}</dd>
        <dt class="text-muted-foreground">Đã nạp lúc</dt>
        <dd>{{ data.meta.importedAt.slice(0, 10).split('-').reverse().join('/') }}</dd>
      </dl>
      <div data-tour="settings-role-actions" class="grid gap-2 sm:flex sm:flex-wrap">
        <Button variant="outline" @click="emit('change-role')"><UserRound class="mr-1.5 size-4" />Đổi vai trò / lớp</Button>
        <Button variant="outline" @click="emit('upload')"><FileUp class="mr-1.5 size-4" />Tải file khác</Button>
        <Button variant="outline" class="text-destructive" @click="emit('clear')"><Trash2 class="mr-1.5 size-4" />Xóa dữ liệu trên thiết bị</Button>
      </div>
      <p class="text-xs text-muted-foreground">File Excel không rời khỏi thiết bị và không được lưu lại. Nếu bạn chọn "Ghi nhớ", chỉ lịch đã đọc và lựa chọn của bạn được lưu trong trình duyệt.</p>
    </AccordionCard>

    <AccordionCard title="Xem thử ngày khác" hint="Giả lập 'hôm nay' để kiểm tra lời nhắc">
      <div class="flex flex-wrap items-end gap-3">
        <label class="space-y-1">
          <span class="mono text-xs text-muted-foreground">HÔM NAY THẬT: {{ formatVN(realToday) }}</span>
          <div class="w-56 max-w-full">
            <AppDatePicker :model-value="asOf" :min="data.meta.firstDate" :max="data.meta.lastDate" aria-label="Ngày giả lập" placeholder="Chọn ngày xem thử" @update:model-value="(v) => emit('update:asOf', v)" />
          </div>
        </label>
        <Button v-if="asOf" variant="ghost" size="sm" @click="emit('update:asOf', '')">Về hôm nay</Button>
      </div>
    </AccordionCard>

    <AccordionCard v-if="data.warnings.length" :title="`Điểm cần kiểm tra trong file (${data.warnings.length})`" hint="Dữ liệu thiếu hoặc bất thường phát hiện khi đọc">
      <ul class="list-disc space-y-1.5 pl-5 text-sm">
        <li v-for="(w, i) in data.warnings" :key="i">{{ w }}</li>
      </ul>
      <p class="flex items-start gap-1.5 text-xs text-muted-foreground"><TriangleAlert class="mt-0.5 size-3.5 shrink-0" />Các buổi bị ảnh hưởng vẫn hiện trong lịch, chỉ thiếu tên môn hoặc giảng viên.</p>
    </AccordionCard>
    <p v-else class="mono px-4 py-6 text-center text-xs text-muted-foreground">Đối chiếu dữ liệu: không có cảnh báo nào.</p>
  </div>
</template>
