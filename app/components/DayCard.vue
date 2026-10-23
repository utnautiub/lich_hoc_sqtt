<script setup lang="ts">
import { periodLabel, suffixLabel, type DaySummary, type ScheduleData, type ViewSession } from '~/utils/schedule-core'
import { colorOf, subjectLabel, suffixDot } from '~/utils/ui'

/**
 * Danh sách buổi học của một ngày dạng hàng có đường kẻ (sát hai mép khung). Chạm một hàng để xem chi tiết.
 */
defineProps<{
  data: ScheduleData
  summary: DaySummary
  mode: 'student' | 'lecturer'
  periodTimes: Record<string, string>
}>()
const emit = defineEmits<{ (e: 'pick', v: ViewSession): void }>()
</script>

<template>
  <div>
    <p v-if="!summary.inRange" class="mono px-4 py-6 text-center text-xs text-muted-foreground">Ngoài phạm vi lịch ({{ data.meta.firstDate.split('-').reverse().join('/') }} – {{ data.meta.lastDate.split('-').reverse().join('/') }})</p>
    <template v-else>
      <div v-for="e in summary.events" :key="e.text" class="hatch mx-4 mb-3 rounded-md border px-3 py-2.5 text-sm">
        <span class="bg-background/90 font-medium">{{ e.label }}</span>
        <span class="mono bg-background/90 text-xs text-muted-foreground"> · {{ e.allDay ? 'cả ngày' : e.periods.map(periodLabel).join(', ') }}</span>
        <div v-if="e.note" class="mono bg-background/90 text-xs text-muted-foreground">{{ e.note }}</div>
      </div>

      <ul v-if="summary.items.length" class="border-t">
        <li
          v-for="(it, i) in summary.items"
          :key="i"
          class="relative grid cursor-pointer grid-cols-[4.75rem_1fr] gap-3 border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-muted/40 active:bg-muted"
          role="button"
          tabindex="0"
          :aria-label="'Xem chi tiết ' + subjectLabel(it)"
          @click="emit('pick', it)"
          @keydown.enter.prevent="emit('pick', it)"
        >
          <span class="absolute inset-y-0 left-0 w-0.5" :class="colorOf(data, it.code).dot" />
          <div>
            <div class="mono text-sm font-medium">{{ periodLabel(it.period) }}</div>
            <div v-if="periodTimes[it.period]" class="mono mt-0.5 text-xs text-muted-foreground">{{ periodTimes[it.period] }}</div>
          </div>
          <div class="min-w-0 space-y-1.5">
            <div class="text-base font-medium leading-snug text-balance">
              {{ subjectLabel(it) }}
              <Tag v-if="it.nameGuess" class="ml-1 align-middle">tên theo mã</Tag>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <Tag>{{ it.code }}{{ it.suffix }}</Tag>
              <Tag :dot="suffixDot(it.suffix)">{{ suffixLabel(data, it.suffix) }}</Tag>
              <Tag v-if="it.isMakeup">Học bù tại lớp {{ it.makeupClass }}</Tag>
              <template v-if="mode === 'lecturer'">
                <span class="mono text-xs text-muted-foreground">{{ it.classes.join(', ') }}</span>
                <span v-if="it.roles?.length" class="mono text-xs text-muted-foreground">· {{ it.roles.join('/') }}</span>
              </template>
            </div>
            <div v-if="mode === 'student' && (it.lecturers?.length || it.assistants?.length)" class="text-sm text-muted-foreground">
              {{ [...(it.lecturers ?? []), ...(it.assistants ?? [])].join(', ') }}
            </div>
          </div>
        </li>
      </ul>

      <p v-if="!summary.items.length && !summary.events.length" class="mono border-t px-4 py-8 text-center text-xs text-muted-foreground">— Không có tiết nào trong ngày này —</p>
    </template>
  </div>
</template>
