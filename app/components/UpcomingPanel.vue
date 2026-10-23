<script setup lang="ts">
import { addDays, diffDays, formatShort, periodLabel, summarizeDay, upcomingEvents, upcomingExams, WEEKDAYS, weekdayIndex, type ScheduleData, type ViewSession } from '~/utils/schedule-core'
import { colorOf } from '~/utils/ui'

const props = defineProps<{ data: ScheduleData; view: ViewSession[]; today: string }>()
const emit = defineEmits<{ (e: 'open-day', date: string): void }>()

const examLimit = ref('8')
const examLimitOptions = [
  { value: '4', label: '4 kỳ gần nhất' },
  { value: '8', label: '8 kỳ gần nhất' },
  { value: '12', label: '12 kỳ gần nhất' },
  { value: 'all', label: 'Tất cả kỳ thi' },
]
const allExams = computed(() => upcomingExams(props.view, props.today, Number.MAX_SAFE_INTEGER))
const exams = computed(() => examLimit.value === 'all' ? allExams.value : allExams.value.slice(0, Number(examLimit.value)))
const events = computed(() => upcomingEvents(props.data, props.view, props.today, 4))

const week = computed(() => {
  const out: Array<{ date: string; label: string; count: number; names: string[] }> = []
  for (let i = 1; i <= 7; i++) {
    const d = addDays(props.today, i)
    const s = summarizeDay(props.data, props.view, d)
    const subjects = new Map<string, string>()
    for (const item of s.items) {
      if (!item.code || subjects.has(item.code)) continue
      subjects.set(item.code, item.subjectName ?? `Mã ${item.code}`)
    }
    out.push({
      date: d,
      label: `${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][weekdayIndex(d)]} ${formatShort(d)}`,
      count: subjects.size,
      names: [...subjects.values()],
    })
  }
  return out
})

function left(d: string): string {
  const n = diffDays(props.today, d)
  return n === 0 ? 'Hôm nay' : n === 1 ? 'Ngày mai' : `Còn ${n} ngày`
}
</script>

<template>
  <div>
    <Panel v-if="allExams.length" title="Kiểm tra / thi" :count="exams.length" flush>
      <template #action>
        <div class="flex w-40 max-w-full items-center gap-2 sm:w-44">
          <AppSelect v-model="examLimit" :options="examLimitOptions" aria-label="Số kỳ kiểm tra, thi hiển thị" />
        </div>
      </template>
      <p v-if="examLimit !== 'all' && allExams.length > exams.length" class="px-4 pb-2 text-xs text-muted-foreground">
        Đang hiện {{ exams.length }} trên {{ allExams.length }} kỳ kiểm tra / thi sắp tới.
      </p>
      <ul class="border-t">
        <li v-for="e in exams" :key="e.date + e.code" class="relative border-b last:border-b-0">
          <span class="absolute inset-y-0 left-0 w-0.5" :class="colorOf(data, e.code).dot" />
          <button type="button" class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 active:bg-muted" @click="emit('open-day', e.date)">
            <span class="min-w-0">
              <span class="block truncate text-base font-medium">{{ e.name }}</span>
              <span class="mono block text-xs text-muted-foreground">{{ WEEKDAYS[weekdayIndex(e.date)] }}, {{ formatShort(e.date) }} · {{ e.periods.map(periodLabel).join(', ') }}</span>
            </span>
            <Tag dot="bg-red-500" class="shrink-0">{{ left(e.date) }}</Tag>
          </button>
        </li>
      </ul>
    </Panel>

    <Panel v-if="events.length" title="Nghỉ lễ & sự kiện" :count="events.length" flush>
      <ul class="border-t">
        <li v-for="e in events" :key="e.text + e.from" class="border-b last:border-b-0">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 active:bg-muted" @click="emit('open-day', e.from)">
            <span class="min-w-0">
              <span class="block text-base font-medium leading-snug">{{ e.label }}</span>
              <span class="mono block text-xs text-muted-foreground">
                {{ formatShort(e.from) }}<template v-if="e.days > 1"> – {{ formatShort(e.to) }} · {{ e.days }} ngày</template>
              </span>
            </span>
            <span class="mono shrink-0 text-xs text-muted-foreground">{{ left(e.from) }}</span>
          </button>
        </li>
      </ul>
    </Panel>

    <Panel title="7 ngày tới" flush>
      <ul class="border-t">
        <li v-for="d in week" :key="d.date" class="border-b last:border-b-0">
          <button type="button" class="grid w-full grid-cols-[5.5rem_1fr] items-baseline gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 active:bg-muted" @click="emit('open-day', d.date)">
            <span class="mono text-sm font-medium">{{ d.label }}</span>
            <span class="min-w-0 text-sm" :class="d.count ? '' : 'text-muted-foreground'">
              <template v-if="d.count">
                <span class="mono font-medium">{{ d.count }} môn</span>
                <span class="block truncate text-muted-foreground">{{ d.names.join(' · ') }}</span>
              </template>
              <template v-else>—</template>
            </span>
          </button>
        </li>
      </ul>
    </Panel>
  </div>
</template>
