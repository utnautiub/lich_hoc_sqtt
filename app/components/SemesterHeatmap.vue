<script setup lang="ts">
import { dayLoads, formatShort, heatLevel, weekdayIndex, WEEKDAYS, type ScheduleData, type ViewSession } from '~/utils/schedule-core'

const props = defineProps<{ data: ScheduleData; view: ViewSession[]; today: string }>()
const emit = defineEmits<{ (e: 'open-day', date: string): void }>()

const scroller = ref<HTMLElement | null>(null)

interface Cell {
  date: string
  level: 0 | 1 | 2 | 3 | 4
  n: number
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
      const l = loads.get(d.date)
      cells.push({ date: d.date, level: heatLevel(l?.sessions ?? 0), n: l?.sessions ?? 0, eventOnly: !!l?.eventOnly })
    }
    const first = cells[0]?.date ?? ''
    const dd = Number(first.slice(8))
    out.push({ label: dd <= 7 ? `T${Number(first.slice(5, 7))}` : '', cells })
  }
  return out
})

const total = computed(() => weeks.value.reduce((n, w) => n + w.cells.reduce((m, c) => m + c.n, 0), 0))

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
})

function title(c: Cell): string {
  return `${WEEKDAYS[weekdayIndex(c.date)]}, ${formatShort(c.date)}: ${c.n ? c.n + ' buổi' : c.eventOnly ? 'nghỉ / sự kiện' : 'không có buổi'}`
}
</script>

<template>
  <Panel title="Mật độ buổi học" :caption="`Fig. 3. ${total} buổi từ ${formatShort(data.meta.firstDate)} đến ${formatShort(data.meta.lastDate)}. Chạm một ô để xem ngày đó.`">
    <div ref="scroller" class="heatmap-scroller -mx-4 overflow-x-auto px-4 pb-1">
      <div class="heatmap-weeks">
        <div v-for="(w, i) in weeks" :key="i" class="heatmap-week">
          <span class="heatmap-month-label mono text-muted-foreground">{{ w.label }}</span>
          <button
            v-for="c in w.cells"
            :key="c.date"
            type="button"
            data-compact
            class="heatmap-cell"
            :class="[`heat-${c.level}`, c.eventOnly ? 'border border-dashed border-muted-foreground/60 bg-transparent!' : '', c.date === today ? 'ring-1 ring-foreground ring-offset-1 ring-offset-background' : '']"
            :title="title(c)"
            :aria-label="title(c)"
            @click="emit('open-day', c.date)"
          />
        </div>
      </div>
    </div>
    <div class="mono mt-3 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
      Ít
      <i v-for="l in 5" :key="l" class="size-[11px] rounded-[3px] md:size-4" :class="`heat-${l - 1}`" />
      Nhiều
    </div>
  </Panel>
</template>
