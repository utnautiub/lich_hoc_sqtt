<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { monthMatrix, monthsOf, parseISO, type ScheduleData, type ViewSession } from '~/utils/schedule-core'
import { colorOf } from '~/utils/ui'

const props = defineProps<{ data: ScheduleData; view: ViewSession[]; today: string; selected: string }>()
const emit = defineEmits<{ (e: 'select', date: string): void }>()

const HEAD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const months = computed(() => monthsOf(props.data))
const idx = ref(0)

function jump() {
  const t = parseISO(props.today)
  const i = months.value.findIndex((m) => m.year === t.y && m.month === t.m)
  if (i >= 0) idx.value = i
  else idx.value = props.today < props.data.meta.firstDate ? 0 : months.value.length - 1
}
watch(
  () => [props.today, props.data.meta.firstDate, props.data.meta.lastDate],
  () => jump(),
  { immediate: true },
)

const cur = computed(() => months.value[idx.value])
const weeks = computed(() => (cur.value ? monthMatrix(props.data, props.view, cur.value.year, cur.value.month) : []))

const sw = useSwipe(
  () => go(1),
  () => go(-1),
)

function go(d: number) {
  const i = idx.value + d
  if (i >= 0 && i < months.value.length) idx.value = i
}
</script>

<template>
  <div @touchstart.passive="sw.start" @touchend.passive="sw.end">
    <div class="flex items-center justify-between px-4 pb-3">
      <h3 class="mono text-sm font-medium">Tháng {{ cur?.month }}/{{ cur?.year }}</h3>
      <div class="flex gap-1.5">
        <Button variant="outline" size="icon" class="size-11 shrink-0 items-center justify-center p-0" aria-label="Tháng trước" :disabled="idx <= 0" @click="go(-1)"><ChevronLeft class="size-4" /></Button>
        <Button variant="outline" size="sm" class="h-11 shrink-0 whitespace-nowrap px-3" @click="jump">Hôm nay</Button>
        <Button variant="outline" size="icon" class="size-11 shrink-0 items-center justify-center p-0" aria-label="Tháng sau" :disabled="idx >= months.length - 1" @click="go(1)"><ChevronRight class="size-4" /></Button>
      </div>
    </div>

    <div class="grid grid-cols-7 border-y bg-muted/40 text-center">
      <div v-for="h in HEAD" :key="h" class="mono border-r py-1.5 text-xs text-muted-foreground last:border-r-0">{{ h }}</div>
    </div>
    <div v-for="(w, wi) in weeks" :key="wi" class="grid grid-cols-7">
      <button
        v-for="c in w"
        :key="c.date"
        type="button"
        data-compact
        :disabled="!c.inMonth || !c.inRange"
        class="relative flex h-[3.75rem] min-h-0 flex-col items-center border-b border-r p-1 text-xs transition-colors last:border-r-0 sm:h-[4.5rem]"
        :class="[
          c.event && !c.sessions && c.inMonth && c.inRange ? 'hatch' : '',
          c.date === selected ? 'bg-primary text-primary-foreground' : c.sessions || c.event ? 'hover:bg-muted/50' : '',
          !c.inMonth ? 'bg-muted/30 text-transparent' : !c.inRange ? 'opacity-40' : '',
        ]"
        :aria-label="c.date"
        @click="emit('select', c.date)"
      >
        <span class="mono text-sm" :class="[c.date === today ? 'flex size-6 items-center justify-center rounded-full border border-current font-semibold' : '', c.sessions && c.date !== selected ? 'font-medium' : c.date !== selected ? 'text-muted-foreground' : '']">{{ Number(c.date.slice(8)) }}</span>
        <span v-if="c.sessions && c.inMonth" class="mt-1 flex flex-wrap justify-center gap-0.5">
          <i v-for="code in c.codes.slice(0, 4)" :key="code" class="size-1.5 rounded-full" :class="c.date === selected ? 'bg-background' : colorOf(data, code).dot" />
        </span>
        <span v-else-if="c.event && c.inMonth" class="mt-0.5 line-clamp-2 bg-background/90 px-0.5 text-[10px] leading-tight text-muted-foreground">{{ c.event }}</span>
      </button>
    </div>
    <p class="mono px-4 pt-3 text-center text-xs text-muted-foreground">Chấm màu = các môn học trong ngày · vuốt trái/phải để đổi tháng</p>
  </div>
</template>
