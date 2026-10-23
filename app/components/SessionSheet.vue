<script setup lang="ts">
import { CalendarSearch, X } from '@lucide/vue'
import { formatVN, periodLabel, sessionOrdinal, suffixLabel, WEEKDAYS, weekdayIndex, type ScheduleData, type ViewSession } from '~/utils/schedule-core'
import { colorOf, subjectLabel, suffixDot } from '~/utils/ui'

const props = defineProps<{ data: ScheduleData; view: ViewSession[]; session: ViewSession | null; periodTimes: Record<string, string>; mode: 'student' | 'lecturer' }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'filter-subject', code: string): void }>()

const ord = computed(() => (props.session ? sessionOrdinal(props.view, props.session) : { index: 0, total: 0 }))
const nextOne = computed(() => {
  const s = props.session
  if (!s) return null
  return props.view.find((x) => x.kind === 'subject' && x.code === s.code && x.classes.some((c) => s.classes.includes(c)) && (x.date > s.date || (x.date === s.date && x.period > s.period))) ?? null
})
const week = computed(() => (props.session ? (props.data.days.find((d) => d.date === props.session!.date)?.week ?? '') : ''))

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => props.session,
  (s) => {
    document.body.style.overflow = s ? 'hidden' : ''
    if (s) window.addEventListener('keydown', onKey)
    else window.removeEventListener('keydown', onKey)
  },
)
onBeforeUnmount(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="session" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" :aria-label="'Chi tiết ' + subjectLabel(session)">
      <div class="absolute inset-0 bg-black/50 backdrop-blur-[2px]" @click="emit('close')" />
      <div class="relative max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border bg-background pb-[calc(1rem+env(safe-area-inset-bottom))] text-foreground shadow-2xl sm:max-w-md sm:rounded-2xl">
        <div class="mx-auto mt-2 h-1 w-9 rounded-full bg-muted-foreground/30 sm:hidden" />
        <div class="relative flex items-start gap-3 border-b px-5 pb-4 pt-4">
          <span class="absolute inset-y-0 left-0 w-0.5" :class="colorOf(data, session.code).dot" />
          <div class="min-w-0 flex-1">
            <p class="mono text-xs text-muted-foreground">Fig. 6. Chi tiết buổi học</p>
            <h2 class="mt-1 text-lg font-semibold leading-snug tracking-tight">{{ subjectLabel(session) }}</h2>
            <div class="mt-2 flex flex-wrap items-center gap-1.5">
              <Tag>{{ session.code }}{{ session.suffix }}</Tag>
              <Tag :dot="suffixDot(session.suffix)">{{ suffixLabel(data, session.suffix) }}</Tag>
              <Tag v-if="session.nameGuess">tên theo mã</Tag>
              <Tag v-if="session.isMakeup">Học bù tại lớp {{ session.makeupClass }}</Tag>
            </div>
          </div>
          <Button variant="ghost" size="icon" class="-mr-2 size-9" aria-label="Đóng" @click="emit('close')"><X class="size-5" /></Button>
        </div>

        <dl class="grid grid-cols-[6.25rem_1fr] gap-x-3 gap-y-3 px-5 py-4 text-sm">
          <dt class="mono text-xs text-muted-foreground">NGÀY</dt>
          <dd class="font-medium">{{ WEEKDAYS[weekdayIndex(session.date)] }}, {{ formatVN(session.date) }}<span v-if="week" class="mono text-xs font-normal text-muted-foreground"> · {{ week }}</span></dd>
          <dt class="mono text-xs text-muted-foreground">TIẾT</dt>
          <dd class="font-medium">{{ periodLabel(session.period) }}<span v-if="periodTimes[session.period]" class="mono text-xs font-normal text-muted-foreground"> · {{ periodTimes[session.period] }}</span></dd>
          <dt class="mono text-xs text-muted-foreground">LỚP</dt>
          <dd class="font-medium">{{ session.isMakeup ? `Học viên lớp ${session.classes.join(', ')} · học tại lớp ${session.makeupClass}` : session.classes.join(', ') }}</dd>
          <template v-if="session.lecturers?.length || session.assistants?.length">
            <dt class="mono text-xs text-muted-foreground">GIẢNG VIÊN</dt>
            <dd class="font-medium">
              <div v-if="session.lecturers?.length">{{ session.lecturers.join(', ') }}<span class="mono text-xs font-normal text-muted-foreground"> · GV1</span></div>
              <div v-if="session.assistants?.length">{{ session.assistants.join(', ') }}<span class="mono text-xs font-normal text-muted-foreground"> · GV2</span></div>
            </dd>
          </template>
          <template v-if="mode === 'lecturer' && session.roles?.length">
            <dt class="mono text-xs text-muted-foreground">VAI TRÒ</dt>
            <dd class="font-medium">{{ session.roles.join(' / ') }}</dd>
          </template>
          <template v-if="ord.total">
            <dt class="mono text-xs text-muted-foreground">TIẾN ĐỘ</dt>
            <dd class="font-medium">
              <span class="mono">Buổi {{ ord.index }}/{{ ord.total }}</span>
              <div class="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-foreground" :style="{ width: Math.round((ord.index / ord.total) * 100) + '%' }" /></div>
            </dd>
          </template>
          <template v-if="nextOne">
            <dt class="mono text-xs text-muted-foreground">KẾ TIẾP</dt>
            <dd class="font-medium">{{ WEEKDAYS[weekdayIndex(nextOne.date)] }}, {{ formatVN(nextOne.date) }}<span class="mono text-xs font-normal text-muted-foreground"> · {{ periodLabel(nextOne.period) }}</span></dd>
          </template>
        </dl>

        <div class="px-5">
          <Button class="w-full" variant="outline" @click="emit('filter-subject', session.code as string)"><CalendarSearch class="mr-1.5 size-4" />Xem mọi buổi của môn này</Button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
