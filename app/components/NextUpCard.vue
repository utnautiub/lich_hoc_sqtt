<script setup lang="ts">
import { formatShort, nextUp, periodLabel, WEEKDAYS, weekdayIndex, type ScheduleData, type ViewSession } from '~/utils/schedule-core'
import { colorOf, subjectLabel } from '~/utils/ui'

const props = defineProps<{ data: ScheduleData; view: ViewSession[]; today: string; nowMin: number; periodTimes: Record<string, string> }>()
const emit = defineEmits<{ (e: 'pick', v: ViewSession): void }>()

const nu = computed(() => nextUp(props.view, props.today, props.nowMin, props.periodTimes))

function fmt(m: number): string {
  if (m < 60) return `${m} phút`
  if (m < 1440) {
    const h = Math.floor(m / 60)
    const r = m % 60
    return r ? `${h} giờ ${r} phút` : `${h} giờ`
  }
  return `${Math.round(m / 1440)} ngày`
}

const when = computed(() => {
  const n = nu.value
  if (!n) return ''
  if (n.date === props.today) return 'Hôm nay'
  return `${WEEKDAYS[weekdayIndex(n.date)]}, ${formatShort(n.date)}`
})
</script>

<template>
  <template v-if="nu">
    <button
      type="button"
      data-tour="next-up" class="screen-line-b relative flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 active:bg-muted"
      @click="emit('pick', nu.session)"
    >
      <span class="absolute inset-y-0 left-0 w-0.5" :class="colorOf(data, nu.session.code).dot" />
      <span class="min-w-0 flex-1">
        <span class="mono block text-xs text-muted-foreground">{{ nu.ongoing ? 'ĐANG DIỄN RA' : 'BUỔI TIẾP THEO' }}</span>
        <span class="mt-0.5 block text-base font-medium leading-snug">{{ subjectLabel(nu.session) }}</span>
        <span v-if="nu.session.isMakeup" class="block text-xs font-medium text-muted-foreground">Học bù tại lớp {{ nu.session.makeupClass }}</span>
        <span class="mono block text-xs text-muted-foreground">
          {{ when }} · {{ periodLabel(nu.session.period) }}<template v-if="periodTimes[nu.session.period]"> · {{ periodTimes[nu.session.period] }}</template>
        </span>
      </span>
      <span class="mono shrink-0 text-right">
        <template v-if="nu.ongoing"><span class="text-sm font-semibold">Đang học</span></template>
        <template v-else-if="nu.minutesUntil != null">
          <span class="block text-xs text-muted-foreground">còn</span>
          <span class="block text-base font-semibold leading-tight">{{ fmt(nu.minutesUntil) }}</span>
        </template>
      </span>
    </button>
    <div class="hatch screen-line-b h-4" aria-hidden="true" />
  </template>
</template>
