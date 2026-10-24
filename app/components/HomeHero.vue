<script setup lang="ts">
import { formatVN, WEEKDAYS, weekdayIndex, type ScheduleData } from '~/utils/schedule-core'

const props = defineProps<{
  data: ScheduleData
  who: string
  mode: 'student' | 'lecturer'
  today: string
  nowMin: number
  simulated: boolean
  stats: { remaining: number; week: string; pct: number } | null
}>()

const greeting = computed(() => {
  const h = props.nowMin / 60
  return h < 11 ? 'Chào buổi sáng' : h < 13 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
})
</script>

<template>
  <section data-tour="home-summary" class="screen-line-b px-4 pb-6 pt-7">
    <p class="mono text-xs text-muted-foreground">Fig. 1. {{ WEEKDAYS[weekdayIndex(today)] }}, {{ formatVN(today) }}<template v-if="simulated"> (xem thử)</template></p>
    <h1 class="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{{ greeting }}, {{ who }}</h1>
    <p class="mt-1 text-muted-foreground">{{ [data.meta.unit, data.meta.semester].filter(Boolean).join(' · ') }}</p>

    <dl v-if="stats" class="mono mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border text-center">
      <div class="bg-background px-2 py-3">
        <dt class="text-xs text-muted-foreground">Tuần</dt>
        <dd class="text-xl font-semibold">{{ stats.week }}</dd>
      </div>
      <div class="bg-background px-2 py-3">
        <dt class="text-xs text-muted-foreground">Buổi còn lại</dt>
        <dd class="text-xl font-semibold">{{ stats.remaining }}</dd>
      </div>
      <div class="bg-background px-2 py-3">
        <dt class="text-xs text-muted-foreground">Học kỳ</dt>
        <dd class="text-xl font-semibold">{{ stats.pct }}%</dd>
      </div>
    </dl>
  </section>
  <div class="hatch screen-line-b h-4" aria-hidden="true" />
</template>
