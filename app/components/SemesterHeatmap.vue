<script setup lang="ts">
import {
  dayLoads,
  formatShort,
  formatVN,
  heatLevel,
  heatmapDayDetails,
  periodLabel,
  suffixLabel,
  weekdayIndex,
  WEEKDAYS,
  type ScheduleData,
  type ViewSession,
} from '~/utils/schedule-core'

const props = defineProps<{ data: ScheduleData; view: ViewSession[]; today: string }>()
const emit = defineEmits<{ (e: 'open-day', date: string): void }>()

const scroller = ref<HTMLElement | null>(null)
const activeDate = ref('')
const previewStyle = ref<Record<string, string>>({})
let hideTimer: ReturnType<typeof setTimeout> | undefined

interface Cell {
  date: string
  level: 0 | 1 | 2 | 3 | 4
  sessions: number
  periods: number
  subjects: number
  eventOnly: boolean
}

const weeks = computed(() => {
  const loads = dayLoads(props.view)
  const out: Array<{ label: string; cells: Cell[] }> = []
  const days = props.data.days
  for (let i = 0; i < days.length; i += 7) {
    const cells: Cell[] = []
    for (let j = 0; j < 7; j++) {
      const d = days[i + j]
      if (!d) continue
      const load = loads.get(d.date)
      const periods = load?.periods ?? 0
      cells.push({
        date: d.date,
        level: heatLevel(periods),
        sessions: load?.sessions ?? 0,
        periods,
        subjects: load?.subjects ?? 0,
        eventOnly: !!load?.eventOnly,
      })
    }
    const first = cells[0]?.date ?? ''
    const dayOfMonth = Number(first.slice(8))
    out.push({ label: dayOfMonth <= 7 ? `T${Number(first.slice(5, 7))}` : '', cells })
  }
  return out
})

const totalPeriods = computed(() => weeks.value.reduce((sum, week) => sum + week.cells.reduce((acc, cell) => acc + cell.periods, 0), 0))
const currentDetails = computed(() => activeDate.value ? heatmapDayDetails(props.view, activeDate.value) : null)
const activeSummary = computed(() => {
  const details = currentDetails.value
  if (!details) return ''
  if (details.subjects && details.periods) return `${details.subjects} môn · ${details.periods} tiết`
  if (details.events.length) return 'Nghỉ / sự kiện'
  return 'Không có tiết học'
})

let resizeHandler: (() => void) | undefined

onMounted(() => {
  const alignCurrentWeek = () => {
    const el = scroller.value
    if (!el) return
    // Desktop phân bổ các tuần trên toàn chiều rộng; không giữ scrollLeft của mobile.
    if (window.matchMedia('(min-width: 768px)').matches) {
      el.scrollLeft = 0
      return
    }
    const idx = weeks.value.findIndex((w) => w.cells.some((c) => c.date === props.today))
    if (idx > 0) el.scrollLeft = Math.max(0, idx * 14 - el.clientWidth / 2)
  }
  resizeHandler = alignCurrentWeek
  alignCurrentWeek()
  window.addEventListener('resize', resizeHandler)
})

onBeforeUnmount(() => {
  if (resizeHandler) window.removeEventListener('resize', resizeHandler)
  if (hideTimer) clearTimeout(hideTimer)
})

function title(c: Cell): string {
  if (c.subjects && c.periods) return `${WEEKDAYS[weekdayIndex(c.date)]}, ${formatVN(c.date)}: ${c.subjects} môn · ${c.periods} tiết`
  return `${WEEKDAYS[weekdayIndex(c.date)]}, ${formatVN(c.date)}: ${c.eventOnly ? 'nghỉ / sự kiện' : 'không có tiết học'}`
}

function clearHideTimer() {
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = undefined
}

function showPreview(date: string, event: Event) {
  clearHideTimer()
  activeDate.value = date
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  const rect = target.getBoundingClientRect()
  const width = Math.min(360, window.innerWidth - 24)
  const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12))
  const estimatedHeight = Math.min(340, Math.round(window.innerHeight * 0.62))
  const below = rect.bottom + 8 + estimatedHeight <= window.innerHeight - 10
  previewStyle.value = {
    position: 'fixed',
    zIndex: '1000',
    width: `${width}px`,
    maxWidth: 'calc(100vw - 24px)',
    left: `${left}px`,
    top: below ? `${rect.bottom + 8}px` : `${Math.max(12, rect.top - 8)}px`,
    transform: below ? 'none' : 'translateY(-100%)',
  }
}

function scheduleHidePreview() {
  clearHideTimer()
  hideTimer = setTimeout(() => {
    activeDate.value = ''
  }, 160)
}

function cancelHidePreview() {
  clearHideTimer()
}

function openCell(date: string) {
  clearHideTimer()
  activeDate.value = ''
  emit('open-day', date)
}

function handleCellClick(date: string, event: Event) {
  // Trên điện thoại không có hover: lần chạm đầu mở bản xem nhanh; nút trong popover dùng để mở cả ngày.
  if (typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
    showPreview(date, event)
    return
  }
  openCell(date)
}

function periodList(items: ViewSession[]): string {
  const labels = [...new Set(items.map((item) => periodLabel(item.period)))]
  return labels.join(' · ')
}
</script>

<template>
  <Panel
    tour-id="heatmap"
    title="Mật độ tiết học"
    :caption="`Tổng ${totalPeriods} tiết học từ ${formatShort(data.meta.firstDate)} đến ${formatShort(data.meta.lastDate)}. Độ đậm thể hiện tổng số tiết. Di chuột hoặc chạm một ô để xem số môn và lịch trong ngày.`"
  >
    <div ref="scroller" class="heatmap-scroller -mx-4 overflow-x-auto px-4 pb-1">
      <div class="heatmap-weeks">
        <div v-for="(week, i) in weeks" :key="i" class="heatmap-week">
          <span class="heatmap-month-label mono text-muted-foreground">{{ week.label }}</span>
          <button
            v-for="cell in week.cells"
            :key="cell.date"
            type="button"
            data-compact
            class="heatmap-cell"
            :class="[`heat-${cell.level}`, cell.eventOnly ? 'border border-dashed border-muted-foreground/60 bg-transparent!' : '', cell.date === today ? 'ring-1 ring-foreground ring-offset-1 ring-offset-background' : '']"
            :title="title(cell)"
            :aria-label="title(cell)"
            :aria-describedby="activeDate === cell.date ? 'heatmap-day-preview' : undefined"
            @mouseenter="showPreview(cell.date, $event)"
            @mouseleave="scheduleHidePreview"
            @focus="showPreview(cell.date, $event)"
            @blur="scheduleHidePreview"
            @click="handleCellClick(cell.date, $event)"
          />
        </div>
      </div>
    </div>
    <div class="mono mt-3 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
      Ít
      <i v-for="level in 5" :key="level" class="size-[11px] rounded-[3px] md:size-4" :class="`heat-${level - 1}`" />
      Nhiều
    </div>
  </Panel>

  <Teleport to="body">
    <section
      v-if="activeDate && currentDetails"
      id="heatmap-day-preview"
      class="heatmap-day-preview rounded-xl border border-border bg-card p-3 text-card-foreground shadow-xl"
      :style="previewStyle"
      role="dialog"
      :aria-label="`Lịch học ngày ${formatVN(activeDate)}`"
      @mouseenter="cancelHidePreview"
      @mouseleave="scheduleHidePreview"
      @focusin="cancelHidePreview"
      @focusout="scheduleHidePreview"
    >
      <header class="mb-2 flex items-start justify-between gap-3 border-b border-border pb-2">
        <div class="min-w-0">
          <h3 class="font-semibold leading-tight">{{ WEEKDAYS[weekdayIndex(activeDate)] }}</h3>
          <p class="mt-0.5 text-xs text-muted-foreground">{{ formatVN(activeDate) }}</p>
        </div>
        <span class="shrink-0 rounded-full border border-border px-2 py-1 text-[11px] font-medium">{{ activeSummary }}</span>
      </header>

      <div class="heatmap-preview-body space-y-2 overflow-y-auto pr-1">
        <template v-if="currentDetails.subjectsList.length">
          <article v-for="subject in currentDetails.subjectsList" :key="subject.key" class="rounded-lg border border-border/80 px-2.5 py-2">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="break-words text-sm font-medium leading-snug">{{ subject.name }}</p>
                <p v-if="subject.code" class="mt-0.5 font-mono text-[10px] text-muted-foreground">{{ subject.code }}<span v-if="subject.classes.length"> · {{ subject.classes.join(', ') }}</span></p>
              </div>
              <span class="shrink-0 text-xs font-semibold">{{ subject.periods }} tiết</span>
            </div>
            <div class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
              <span>{{ periodList(subject.entries) }}</span>
              <span v-for="suffix in [...new Set(subject.entries.map((item) => suffixLabel(data, item.suffix)))]" :key="suffix" class="rounded border border-border px-1.5 py-0.5">{{ suffix }}</span>
            </div>
            <p v-for="lecturer in [...new Set(subject.entries.flatMap((item) => [...(item.lecturers ?? []), ...(item.assistants ?? [])]))]" :key="lecturer" class="mt-1 text-[11px] text-muted-foreground">GV: {{ lecturer }}</p>
          </article>
        </template>

        <div v-if="currentDetails.events.length" class="rounded-lg border border-dashed border-border px-2.5 py-2">
          <p class="text-xs font-semibold">Sự kiện / nghỉ</p>
          <p v-for="(event, index) in currentDetails.events" :key="`${event.text}-${index}`" class="mt-1 text-sm">{{ event.text }}<span v-if="event.note" class="block text-xs text-muted-foreground">{{ event.note }}</span></p>
        </div>

        <p v-if="!currentDetails.entries.length" class="py-2 text-sm text-muted-foreground">Không có lịch học hoặc sự kiện được ghi nhận.</p>
        <p v-else-if="!currentDetails.subjectsList.length && !currentDetails.events.length" class="py-2 text-sm text-muted-foreground">Không có tiết học trong ngày.</p>
      </div>
      <div class="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
        <p class="text-[10px] text-muted-foreground">{{ currentDetails.periods }} tiết học trong ngày</p>
        <button type="button" class="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium shadow-sm hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" @click="openCell(activeDate)">Mở lịch ngày này</button>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
.heatmap-day-preview { box-sizing: border-box; }
.heatmap-preview-body { max-height: min(340px, 62vh); }
</style>
