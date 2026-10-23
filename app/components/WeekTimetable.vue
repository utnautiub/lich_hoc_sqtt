<script setup lang="ts">
import { ChevronLeft, ChevronRight, Printer } from '@lucide/vue'
import {
  formatShort,
  formatVN,
  periodLabel,
  summarizeDay,
  suffixLabel,
  weekDates,
  weekdayIndex,
  weekStartOf,
  weekStarts,
  WEEKDAYS,
  type DayEvent,
  type ScheduleData,
  type ViewSession,
} from '~/utils/schedule-core'
import { colorOf, subjectLabel, suffixDot } from '~/utils/ui'

const props = defineProps<{
  data: ScheduleData
  view: ViewSession[]
  today: string
  mode: 'student' | 'lecturer'
  periodTimes: Record<string, string>
}>()
const emit = defineEmits<{ (e: 'pick', v: ViewSession): void }>()

const weekStart = ref('')
const selectedDay = ref('')

function resetToToday() {
  weekStart.value = weekStartOf(props.data, props.today) ?? props.data.meta.firstDate
}
onMounted(resetToToday)

const starts = computed(() => weekStarts(props.data))
const idx = computed(() => starts.value.findIndex((s) => s.start === weekStart.value))
const dates = computed(() => (weekStart.value ? weekDates(weekStart.value) : []))
const weekLabel = computed(() => starts.value[idx.value]?.week ?? '')

watch(dates, (ds) => {
  if (!ds.length) return
  selectedDay.value = ds.includes(props.today) ? props.today : (ds[0] as string)
})

function go(delta: number) {
  const i = idx.value + delta
  if (i >= 0 && i < starts.value.length) weekStart.value = starts.value[i]!.start
}

const sw = useSwipe(
  () => go(1),
  () => go(-1),
)

function printPage() {
  window.print()
}

const cellMap = computed(() => {
  const set = new Set(dates.value)
  const m = new Map<string, ViewSession[]>()
  for (const v of props.view) {
    if (!set.has(v.date)) continue
    const k = v.date + '|' + v.period
    const arr = m.get(k)
    if (arr) arr.push(v)
    else m.set(k, [v])
  }
  return m
})

const summaries = computed(() => {
  const out: Record<string, ReturnType<typeof summarizeDay>> = {}
  for (const d of dates.value) out[d] = summarizeDay(props.data, props.view, d)
  return out
})

const allDay = computed(() => {
  const out: Record<string, DayEvent | null> = {}
  for (const d of dates.value) out[d] = summaries.value[d]?.events.find((e) => e.allDay) ?? null
  return out
})

function cell(date: string, p: string): ViewSession[] {
  return cellMap.value.get(date + '|' + p) ?? []
}

function dayCodes(date: string): string[] {
  return [...new Set((summaries.value[date]?.items ?? []).map((i) => i.code as string))]
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-2 px-4 pb-3">
      <div>
        <div class="mono text-sm font-medium">{{ weekLabel }}</div>
        <div v-if="dates.length" class="mono text-xs text-muted-foreground">{{ formatVN(dates[0]!) }} – {{ formatVN(dates[6]!) }}</div>
      </div>
      <div class="flex shrink-0 flex-wrap items-center justify-end gap-1.5 print:hidden">
        <Button variant="outline" size="icon" class="size-11 shrink-0 items-center justify-center p-0" aria-label="Tuần trước" :disabled="idx <= 0" @click="go(-1)"><ChevronLeft class="size-4" /></Button>
        <Button variant="outline" size="sm" class="h-11 shrink-0 whitespace-nowrap px-3" @click="resetToToday">Tuần này</Button>
        <Button variant="outline" size="icon" class="size-11 shrink-0 items-center justify-center p-0" aria-label="Tuần sau" :disabled="idx >= starts.length - 1" @click="go(1)"><ChevronRight class="size-4" /></Button>
        <Button class="hidden h-11 shrink-0 items-center justify-center whitespace-nowrap px-3 md:inline-flex" variant="outline" size="sm" @click="printPage"><Printer class="mr-1.5 size-4" />In</Button>
      </div>
    </div>

    <!-- Điện thoại: dải 7 ngày rồi danh sách của ngày chọn -->
    <div class="md:hidden print:hidden" @touchstart.passive="sw.start" @touchend.passive="sw.end">
      <div class="grid grid-cols-7 gap-1 px-4 pb-3">
        <button
          v-for="d in dates"
          :key="d"
          type="button"
          class="flex flex-col items-center rounded-lg border py-1.5 transition-colors"
          :class="[d === selectedDay ? 'border-foreground bg-foreground text-background' : 'bg-background', d === today && d !== selectedDay ? 'ring-1 ring-foreground/40' : '']"
          @click="selectedDay = d"
        >
          <span class="mono text-xs" :class="d === selectedDay ? 'text-background/70' : 'text-muted-foreground'">{{ ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][weekdayIndex(d)] }}</span>
          <span class="mono text-base font-semibold">{{ Number(d.slice(8)) }}</span>
          <span class="mt-0.5 flex h-1.5 gap-0.5">
            <i v-for="c in dayCodes(d).slice(0, 3)" :key="c" class="size-1.5 rounded-full" :class="d === selectedDay ? 'bg-background' : colorOf(data, c).dot" />
          </span>
        </button>
      </div>
      <template v-if="selectedDay && summaries[selectedDay]">
        <DayHeading :summary="summaries[selectedDay]!" />
        <DayCard :data="data" :summary="summaries[selectedDay]!" :mode="mode" :period-times="periodTimes" @pick="(v) => emit('pick', v)" />
      </template>
      <p class="mono px-4 py-3 text-center text-xs text-muted-foreground">Vuốt trái/phải để đổi tuần</p>
    </div>

    <!-- Máy tính / khi in: bảng 7 ngày × các tiết -->
    <div class="hidden overflow-x-auto border-y md:block print:block">
      <table class="w-full min-w-[820px] table-fixed border-collapse text-sm">
        <thead>
          <tr class="bg-muted/40">
            <th class="mono w-[4.5rem] border-b border-r p-2 text-left text-xs font-medium text-muted-foreground">Tiết</th>
            <th v-for="d in dates" :key="d" class="border-b border-r p-2 text-left font-medium last:border-r-0" :class="d === today ? 'bg-muted' : ''">
              <span class="block text-sm">{{ WEEKDAYS[weekdayIndex(d)] }}</span>
              <span class="mono text-xs font-normal text-muted-foreground">{{ formatShort(d) }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, pi) in data.periods" :key="p">
            <th class="mono border-b border-r p-2 text-left align-top text-xs font-medium">
              {{ periodLabel(p) }}
              <div v-if="periodTimes[p]" class="font-normal text-muted-foreground">{{ periodTimes[p] }}</div>
            </th>
            <template v-for="d in dates" :key="d">
              <td v-if="allDay[d] && pi === 0" :rowspan="data.periods.length" class="hatch border-b border-r p-2 text-center align-middle text-xs last:border-r-0">
                <span class="bg-background/90 px-1 font-medium">{{ allDay[d]!.label }}</span>
                <div v-if="allDay[d]!.note" class="mono bg-background/90 font-normal text-muted-foreground">{{ allDay[d]!.note }}</div>
              </td>
              <td v-else-if="!allDay[d]" class="h-[4.75rem] border-b border-r p-1 align-top last:border-r-0" :class="d === today ? 'bg-muted/40' : ''">
                <template v-for="(it, i) in cell(d, p)" :key="i">
                  <div v-if="it.kind === 'event'" class="hatch mb-1 rounded border px-1 py-0.5 text-xs"><span class="bg-background/90">{{ it.text }}</span></div>
                  <div
                    v-else
                    class="relative mb-1 cursor-pointer rounded-md border bg-background py-1 pl-2.5 pr-1.5 text-xs transition-colors hover:bg-muted/60"
                    role="button"
                    tabindex="0"
                    @click="emit('pick', it)"
                    @keydown.enter.prevent="emit('pick', it)"
                  >
                    <span class="absolute inset-y-1 left-1 w-0.5 rounded-full" :class="colorOf(data, it.code).dot" />
                    <div class="line-clamp-2 font-medium leading-tight">{{ subjectLabel(it) }}</div>
                    <div v-if="it.isMakeup" class="mt-1 break-words text-[10px] font-medium leading-tight text-muted-foreground">Học bù tại lớp {{ it.makeupClass }}</div>
                    <div class="mono mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      <span class="block font-medium">{{ it.code }}{{ it.suffix }}</span>
                      <span class="flex items-center gap-1">
                        <i class="size-1.5 shrink-0 rounded-full" :class="suffixDot(it.suffix)" />
                        <span>{{ suffixLabel(data, it.suffix) }}</span>
                      </span>
                    </div>
                    <div v-if="mode === 'lecturer'" class="mono text-[11px] text-muted-foreground">{{ it.classes.join(', ') }}</div>
                  </div>
                </template>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
