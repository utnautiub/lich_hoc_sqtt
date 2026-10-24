<script setup lang="ts">
import { Check, ChevronLeft, ChevronRight, X } from '@lucide/vue'
import type { Role } from '~/composables/useSchedule'
import type { TabKey } from '~/utils/nav'

type TourStep = {
  target: string
  fallback?: string[]
  tab?: TabKey
  title: string
  body: string
  tip?: string
}

const props = defineProps<{
  role: Role
  tab: TabKey
  launchToken: number
}>()
const emit = defineEmits<{ (e: 'update:tab', tab: TabKey): void }>()

const open = ref(false)
const index = ref(0)
const targetEl = shallowRef<HTMLElement | null>(null)
const targetRect = ref({ left: 12, top: 12, width: 260, height: 80 })
const cardEl = ref<HTMLElement | null>(null)
const cardHeight = ref(300)
const windowSize = ref({ width: 1024, height: 768 })
let autoTimer: ReturnType<typeof setTimeout> | undefined

const roleNames: Record<Role, string> = {
  student: 'Học viên',
  lecturer: 'Giảng viên',
  cadre: 'Cán bộ tiểu đoàn',
}

const roleSteps = computed<TourStep[]>(() => {
  if (props.role === 'cadre') {
    return [
      { target: 'cadre-header', title: 'Bảng quản lý tiểu đoàn', body: 'Màn hình này tổng hợp lớp từ các lịch đã nạp. Nút “Nạp lịch” dùng khi cần cập nhật file Excel mới.', tip: 'Sổ kiểm tra lưu trên thiết bị này, chưa đồng bộ giữa nhiều cán bộ.' },
      { target: 'cadre-stats', title: '1. Xem tổng quan', body: 'Các ô số liệu cho biết có bao nhiêu đơn vị, lớp, lớp có lịch trong ngày và lớp đã kiểm tra.' },
      { target: 'cadre-filters', title: '2. Chọn ngày và lọc lớp', body: 'Chọn đơn vị, ngày kiểm tra, tìm theo tên lớp hoặc lọc trạng thái. Nếu chưa thấy lớp, hãy đổi ngày hoặc bỏ chọn “Chỉ hiện lớp có lịch trong ngày”.' },
      { target: 'cadre-class-list', title: '3. Danh sách lớp', body: 'Mỗi mục là một lớp. Các môn và tiết trong ngày được hiển thị ngay bên dưới tên lớp.', tip: 'Có thể cuộn xuống để xem thêm các lớp.' },
      { target: 'cadre-check', fallback: ['cadre-class-list', 'cadre-filters'], title: '4. Ghi nhận đã kiểm tra', body: 'Sau khi kiểm tra lớp, nhấn nút này để đánh dấu. Nút sẽ đổi trạng thái và lưu thời điểm ghi nhận.' },
      { target: 'cadre-note', fallback: ['cadre-class-list', 'cadre-filters'], title: '5. Ghi chú nhận xét', body: 'Nhấn “Ghi chú” để ghi tình hình lớp, nội dung cần chấn chỉnh hoặc việc cần theo dõi tiếp.' },
      { target: 'cadre-export', fallback: ['cadre-filters'], title: '6. Xuất báo cáo', body: 'Nút “Xuất CSV” tải bảng kết quả để mở bằng Excel. Nút “In” bên cạnh dùng để in báo cáo.' },
    ]
  }

  const base: TourStep[] = [
    { target: 'home-summary', tab: 'home', title: 'Bắt đầu: màn hình Hôm nay', body: 'Đây là trang chính. Bạn có thể xem lớp/giảng viên đang chọn, tuần học và số buổi còn lại.', tip: 'Bấm “Hướng dẫn” ở góc trên bất cứ lúc nào để xem lại.' },
    { target: 'next-up', fallback: ['day-schedule', 'home-summary'], tab: 'home', title: '1. Buổi tiếp theo', body: 'Khung này cho biết buổi đang diễn ra hoặc buổi học kế tiếp, gồm môn học, ngày, tiết và thời gian nếu đã cài.' },
    { target: 'calendar-view', tab: 'calendar', title: '2. Xem lịch tuần hoặc tháng', body: 'Chọn “Tuần” để xem thời khóa biểu theo từng tiết, hoặc “Tháng” để xem ngày nào có lịch. Chạm một buổi để đọc chi tiết.' },
    { target: 'heatmap', tab: 'home', title: '3. Mật độ học trong học kỳ', body: 'Mỗi ô tương ứng với một ngày. Màu đậm hơn nghĩa là ngày đó có nhiều tiết hơn. Chạm hoặc rê chuột vào ô để xem các môn của ngày đó.', tip: 'Nếu đang ở điện thoại, chạm vào ô; trên máy tính, rê chuột hoặc bấm ô.' },
    { target: 'search-filters', tab: 'search', title: '4. Tìm buổi học', body: 'Gõ tên môn hoặc mã môn. Có thể lọc theo ngày, loại tiết hoặc chỉ xem khoảng thời gian bạn cần.' },
  ]

  if (props.role === 'student') {
    base.push(
      { target: 'makeup-search', tab: 'makeup', title: '5. Tìm buổi học bù', body: 'Chọn môn đã nghỉ để tìm buổi cùng môn ở lớp khác. Kiểm tra ngày, tiết và lớp tiếp nhận trước khi thêm vào lịch cá nhân.', tip: 'Việc thêm vào ứng dụng không thay thế việc xin phép cán bộ hoặc giảng viên.' },
      { target: 'subject-list', tab: 'subjects', title: '6. Xem thông tin môn học', body: 'Trang Môn học tổng hợp mã môn, số tiết, giảng viên và tiến độ của từng môn. Dùng “Xem mọi buổi của môn này” để tìm nhanh lịch môn đó.' },
    )
  } else {
    base.push({ target: 'subject-list', tab: 'subjects', title: '5. Theo dõi môn phụ trách', body: 'Trang Môn học giúp tra cứu số tiết, giảng viên và những buổi đã/đang còn trong lịch. Chọn “Xem mọi buổi của môn này” để lọc lịch.' })
  }

  const settingsStart = props.role === 'student' ? 7 : 6
  base.push(
    { target: 'settings-display', fallback: ['settings-role'], tab: 'settings', title: `${settingsStart}. Chỉnh cho dễ nhìn`, body: 'Trong Cài đặt, bạn có thể chọn nền dịu mắt và tăng cỡ chữ. Nếu khó đọc trên điện thoại, hãy thử cỡ chữ “Lớn”.' },
    { target: 'offline-prepare-button', fallback: ['settings-offline'], tab: 'settings', title: `${settingsStart + 1}. Chuẩn bị dùng khi mất mạng`, body: 'Khi đang có mạng, mở mục này và bấm “Chuẩn bị dùng offline”. Chờ xác nhận sẵn sàng rồi mới ngắt mạng để thử.', tip: 'Bạn cũng có thể cài ứng dụng lên màn hình chính của điện thoại.' },
    { target: 'settings-role-actions', fallback: ['settings-role'], tab: 'settings', title: `${settingsStart + 2}. Đổi vai trò hoặc cập nhật lịch`, body: 'Tại đây bạn có thể đổi lớp/vai trò, nạp file Excel khác hoặc xóa dữ liệu lưu trên thiết bị. Hãy chắc chắn trước khi xóa.' },
  )
  return base
})

const current = computed(() => roleSteps.value[index.value] ?? roleSteps.value[0]!)
const canGoBack = computed(() => index.value > 0)
const isLast = computed(() => index.value === roleSteps.value.length - 1)

const spotlightStyle = computed(() => ({
  left: `${targetRect.value.left - 6}px`,
  top: `${targetRect.value.top - 6}px`,
  width: `${Math.max(24, targetRect.value.width + 12)}px`,
  height: `${Math.max(24, targetRect.value.height + 12)}px`,
  borderRadius: '14px',
  boxShadow: '0 0 0 9999px rgba(25, 19, 12, 0.72)',
}))

const cardStyle = computed(() => {
  if (windowSize.value.width < 640) {
    return {
      left: '12px', right: '12px', bottom: 'calc(12px + env(safe-area-inset-bottom))',
      width: 'auto', maxHeight: 'min(48vh, 430px)',
    }
  }
  const width = Math.min(440, windowSize.value.width - 32)
  const left = Math.max(16, Math.min(windowSize.value.width - width - 16, targetRect.value.left + targetRect.value.width / 2 - width / 2))
  const hasSpaceBelow = targetRect.value.top + targetRect.value.height + cardHeight.value + 28 < windowSize.value.height
  const top = hasSpaceBelow
    ? Math.min(windowSize.value.height - cardHeight.value - 16, targetRect.value.top + targetRect.value.height + 16)
    : Math.max(16, targetRect.value.top - cardHeight.value - 16)
  return { left: `${left}px`, top: `${top}px`, width: `${width}px`, maxHeight: `${windowSize.value.height - 32}px` }
})

function seenKey() { return `lichhoc:guide:v1:${props.role}` }
function delay(ms: number) { return new Promise<void>((resolve) => setTimeout(resolve, ms)) }

function findTarget(step: TourStep): HTMLElement | null {
  const selectors = [step.target, ...(step.fallback ?? [])]
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${selector}"]`)
    if (el) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) return el
    }
  }
  return null
}

function updateRect() {
  if (!import.meta.client) return
  windowSize.value = { width: window.innerWidth, height: window.innerHeight }
  const el = targetEl.value
  if (!el || !el.isConnected) return
  const r = el.getBoundingClientRect()
  targetRect.value = { left: r.left, top: r.top, width: r.width, height: r.height }
}

async function activateStep() {
  if (!open.value || !import.meta.client) return
  const step = current.value
  if (step.tab && props.tab !== step.tab) emit('update:tab', step.tab)
  await nextTick()
  // Mở tự động thẻ Cài đặt đang cần hướng dẫn để có thể focus đúng nút, không chỉ viền cả thẻ.
  if (step.target === 'offline-prepare-button' || step.target === 'settings-role-actions') {
    const parentTarget = step.target === 'offline-prepare-button' ? 'settings-offline' : 'settings-role'
    const details = document.querySelector<HTMLDetailsElement>(`details[data-tour="${parentTarget}"]`)
    if (details) details.open = true
    await nextTick()
  }
  await delay(120)
  let el = findTarget(step)
  if (!el) {
    // A missing optional area should not block the tutorial on a small screen or unusual schedule.
    el = document.querySelector<HTMLElement>(props.role === 'cadre' ? '[data-tour="cadre-header"]' : '[data-tour="home-summary"]')
  }
  if (!el) return
  targetEl.value = el
  el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
  await delay(280)
  updateRect()
  await nextTick()
  if (cardEl.value) cardHeight.value = cardEl.value.getBoundingClientRect().height
}

function start(manual = false) {
  if (!import.meta.client) return
  if (!manual) {
    if (open.value) return
    try { if (localStorage.getItem(seenKey()) === '1') return } catch { /* storage may be disabled */ }
  }
  index.value = 0
  open.value = true
  void activateStep()
}

function markSeen() {
  try { localStorage.setItem(seenKey(), '1') } catch { /* guide remains usable without storage */ }
}
function closeTour() {
  markSeen()
  open.value = false
  targetEl.value = null
}
function next() {
  if (isLast.value) { closeTour(); return }
  index.value++
  void activateStep()
}
function back() {
  if (!canGoBack.value) return
  index.value--
  void activateStep()
}
function onKeydown(event: KeyboardEvent) {
  if (!open.value) return
  if (event.key === 'Escape') { event.preventDefault(); closeTour() }
  else if (event.key === 'ArrowRight' && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) { event.preventDefault(); next() }
  else if (event.key === 'ArrowLeft' && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) { event.preventDefault(); back() }
}

watch(() => props.launchToken, (value, oldValue) => {
  if (value !== oldValue && value > 0) start(true)
})
watch(() => props.role, () => {
  if (open.value) {
    index.value = 0
    void activateStep()
  }
})

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', updateRect)
  window.addEventListener('scroll', updateRect, true)
  autoTimer = setTimeout(() => start(false), 650)
})
onBeforeUnmount(() => {
  if (autoTimer) clearTimeout(autoTimer)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', updateRect)
  window.removeEventListener('scroll', updateRect, true)
})
</script>

<template>
  <Teleport to="body">
    <template v-if="open">
      <div class="fixed inset-0 z-[999] bg-transparent" aria-hidden="true" />
      <div class="fixed z-[1000]" :style="spotlightStyle" aria-hidden="true" />
      <section
        ref="cardEl"
        class="fixed z-[1001] overflow-y-auto rounded-2xl border-2 border-amber-900/20 bg-card p-5 text-card-foreground shadow-2xl sm:p-6"
        :style="cardStyle"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        aria-describedby="guide-body"
      >
        <div class="mb-3 flex items-center justify-between gap-3">
          <span class="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-sm font-semibold">Hướng dẫn · {{ roleNames[role] }}</span>
          <button type="button" class="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border hover:bg-muted" aria-label="Bỏ qua hướng dẫn" @click="closeTour"><X class="size-5" /></button>
        </div>
        <div class="mb-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" :aria-valuenow="index + 1" :aria-valuemin="1" :aria-valuemax="roleSteps.length" :aria-label="`Bước ${index + 1} trên ${roleSteps.length}`">
          <div class="h-full rounded-full bg-amber-800 transition-[width] duration-300 dark:bg-amber-300" :style="{ width: `${((index + 1) / roleSteps.length) * 100}%` }" />
        </div>
        <p class="mono mb-1 text-xs text-muted-foreground">BƯỚC {{ index + 1 }} / {{ roleSteps.length }}</p>
        <h2 id="guide-title" class="text-xl font-bold leading-snug sm:text-2xl">{{ current.title }}</h2>
        <p id="guide-body" class="mt-3 text-base leading-relaxed sm:text-lg">{{ current.body }}</p>
        <p v-if="current.tip" class="mt-3 rounded-lg border border-amber-800/25 bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">{{ current.tip }}</p>
        <div class="mt-5 grid grid-cols-2 gap-2">
          <button type="button" class="flex min-h-12 items-center justify-center gap-1 rounded-lg border border-border px-3 text-base font-semibold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40" :disabled="!canGoBack" @click="back"><ChevronLeft class="size-5" />Quay lại</button>
          <button type="button" class="flex min-h-12 items-center justify-center gap-1 rounded-lg border border-foreground bg-foreground px-3 text-base font-semibold text-background hover:opacity-90" @click="next">{{ isLast ? 'Hoàn tất' : 'Tiếp theo' }}<Check v-if="isLast" class="size-5" /><ChevronRight v-else class="size-5" /></button>
        </div>
        <button type="button" class="mt-3 min-h-11 w-full rounded-lg px-3 text-base text-muted-foreground underline decoration-dotted underline-offset-4 hover:bg-muted" @click="closeTour">Bỏ qua hướng dẫn</button>
      </section>
    </template>
  </Teleport>
</template>
