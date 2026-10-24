<script setup lang="ts">
import { CalendarPlus, Check, Clock3, GraduationCap, Trash2 } from '@lucide/vue'
import {
  findMakeupCandidates,
  formatVN,
  parseTimeRange,
  periodLabel,
  suffixLabel,
  type ScheduleData,
  type ScheduleSet,
  type ViewSession,
} from '~/utils/schedule-core'
import type { Profile } from '~/composables/useSchedule'
import type { MakeupCandidate } from '~/utils/schedule-core'

const props = defineProps<{
  set: ScheduleSet
  data: ScheduleData
  view: ViewSession[]
  profile: Profile
  today: string
}>()

const { records, add, remove } = useMakeups()
const selectedCode = ref('')
const query = ref('')
const feedback = ref('')

const subjects = computed(() => {
  const found = new Map<string, { code: string; name: string }>()
  for (const item of props.view) {
    if (item.kind !== 'subject' || !item.code) continue
    if (!found.has(item.code)) found.set(item.code, { code: item.code, name: item.subjectName ?? item.code })
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
})

watch(subjects, (items) => {
  if (!items.some((x) => x.code === selectedCode.value)) selectedCode.value = items[0]?.code ?? ''
}, { immediate: true })

const selectedSubject = computed(() => subjects.value.find((x) => x.code === selectedCode.value))
const ownerRecords = computed(() => records.value.filter((r) =>
  r.ownerSheet === props.data.meta.gridSheet
  && r.ownerUnit === props.data.meta.unit
  && r.ownerClass === props.profile.cls
  && r.ownerImportedAt === props.data.meta.importedAt,
))

const candidates = computed(() => {
  const subject = selectedSubject.value
  if (!subject) return []
  const phrase = query.value.trim().toLocaleLowerCase('vi')
  return findMakeupCandidates(
    props.set,
    props.profile.sched,
    props.profile.cls,
    subject.code,
    subject.name,
    props.today,
  ).filter((candidate) => !phrase || `${candidate.className} ${candidate.unit} ${candidate.sheet}`.toLocaleLowerCase('vi').includes(phrase))
})

function isSaved(candidate: MakeupCandidate) {
  return ownerRecords.value.some((record) =>
    record.sourceScheduleIndex === candidate.scheduleIndex
    && record.sourceClass === candidate.className
    && record.date === candidate.date
    && record.period === candidate.period
    && record.code === candidate.code
    && (record.suffix ?? '') === (candidate.suffix ?? ''),
  )
}

function timeFor(period: string) {
  const range = parseTimeRange(props.profile.periodTimes[period] ?? '')
  return range ? `${range.start}–${range.end}` : ''
}

function addCandidate(candidate: MakeupCandidate) {
  const source = props.set.schedules[candidate.scheduleIndex]
  if (!source) return
  const ok = add({
    ownerSheet: props.data.meta.gridSheet,
    ownerUnit: props.data.meta.unit,
    ownerImportedAt: props.data.meta.importedAt,
    ownerClass: props.profile.cls,
    sourceImportedAt: source.meta.importedAt,
    candidate,
  }, props.profile.remember)
  feedback.value = ok ? `Đã thêm buổi học bù ngày ${formatVN(candidate.date)} vào lịch cá nhân.` : 'Buổi này đã có trong lịch học bù.'
}

function removeRecord(id: string) {
  remove(id, props.profile.remember)
  feedback.value = 'Đã xóa buổi học bù khỏi lịch cá nhân.'
}
</script>

<template>
  <Panel title="Học bù" :count="ownerRecords.length" caption="Chọn môn đã nghỉ để tìm buổi học cùng môn ở lớp khác. Việc thêm chỉ lưu vào lịch cá nhân, không thay thế việc xin phép cán bộ hoặc giảng viên lớp tiếp nhận." flush>
    <div data-tour="makeup-search" class="space-y-4 px-4 pb-5 pt-1">
      <div class="rounded-xl border border-border bg-muted/20 p-3 sm:p-4">
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background"><GraduationCap class="size-5" /></div>
          <div class="min-w-0">
            <h3 class="font-semibold">Tìm lớp để học bù</h3>
            <p class="mt-1 text-sm text-muted-foreground">Lớp của bạn: <b class="text-foreground">{{ profile.cls }}</b>. Hệ thống tìm các buổi sắp tới có cùng tên môn trong toàn bộ sheet lịch đã nạp.</p>
          </div>
        </div>
        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <label class="flex min-w-0 flex-col gap-2 text-sm">
            <span class="mono text-xs text-muted-foreground">MÔN CẦN HỌC BÙ</span>
            <AppSelect v-model="selectedCode" :options="subjects.map((s) => ({ value: s.code, label: `${s.code} · ${s.name}` }))" aria-label="Chọn môn cần học bù" placeholder="Chọn môn học" />
          </label>
          <label class="flex min-w-0 flex-col gap-2 text-sm">
            <span class="mono text-xs text-muted-foreground">LỌC LỚP / ĐƠN VỊ</span>
            <Input v-model="query" class="h-11" placeholder="Ví dụ: ĐB7A, Tiểu đoàn 20" aria-label="Tìm lớp hoặc đơn vị" />
          </label>
        </div>
      </div>

      <p v-if="feedback" class="rounded-lg border border-border bg-background px-3 py-2 text-sm" role="status">{{ feedback }}</p>

      <section class="space-y-3">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="font-semibold">Buổi có thể học bù</h3>
          <span class="mono text-xs text-muted-foreground">{{ candidates.length }} lựa chọn</span>
        </div>
        <div v-if="!selectedSubject" class="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Lớp của bạn chưa có môn học để đối chiếu trong lịch này.</div>
        <div v-else-if="!candidates.length" class="rounded-lg border border-dashed border-border px-4 py-8 text-center">
          <CalendarPlus class="mx-auto size-6 text-muted-foreground" />
          <p class="mt-2 font-medium">Chưa tìm thấy buổi phù hợp</p>
          <p class="mt-1 text-sm text-muted-foreground">Thử môn khác, xóa bộ lọc lớp hoặc nạp thêm sheet lịch của các lớp khác.</p>
        </div>
        <ul v-else class="grid gap-3 lg:grid-cols-2">
          <li v-for="candidate in candidates" :key="candidate.id" class="min-w-0 rounded-xl border border-border bg-background p-3 sm:p-4">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="mono text-xs text-muted-foreground">{{ ['Chủ nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'][new Date(`${candidate.date}T12:00:00`).getDay()] }} · {{ formatVN(candidate.date) }}</p>
                <h4 class="mt-1 break-words font-semibold leading-snug">{{ candidate.subjectName }}</h4>
              </div>
              <span class="shrink-0 rounded-full border border-border px-2 py-1 text-xs">{{ candidate.className }}</span>
            </div>
            <div class="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span class="inline-flex items-center gap-1"><Clock3 class="size-3.5" />{{ periodLabel(candidate.period) }}<template v-if="timeFor(candidate.period)"> · {{ timeFor(candidate.period) }}</template></span>
              <span>{{ candidate.unit }}</span>
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-1.5">
              <Tag>{{ candidate.code }}{{ candidate.suffix }}</Tag>
              <Tag>{{ suffixLabel(data, candidate.suffix) }}</Tag>
              <span v-if="candidate.lecturers.length" class="text-xs text-muted-foreground">GV: {{ candidate.lecturers.join(', ') }}</span>
            </div>
            <Button class="mt-4 w-full sm:w-auto" variant="outline" :disabled="isSaved(candidate)" @click="addCandidate(candidate)">
              <Check v-if="isSaved(candidate)" class="size-4" />
              <CalendarPlus v-else class="size-4" />
              {{ isSaved(candidate) ? 'Đã thêm vào lịch' : 'Thêm vào lịch cá nhân' }}
            </Button>
          </li>
        </ul>
      </section>

      <section class="space-y-3 border-t border-border pt-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="font-semibold">Buổi học bù đã lưu</h3>
          <span class="mono text-xs text-muted-foreground">{{ ownerRecords.length }} buổi</span>
        </div>
        <p v-if="!ownerRecords.length" class="text-sm text-muted-foreground">Chưa có buổi nào. Khi thêm, buổi học bù sẽ xuất hiện trong lịch của bạn và có thể được đưa vào file .ics ở mục Cài đặt.</p>
        <ul v-else class="divide-y divide-border rounded-lg border border-border">
          <li v-for="record in [...ownerRecords].sort((a, b) => a.date.localeCompare(b.date) || a.period.localeCompare(b.period))" :key="record.id" class="flex min-w-0 items-start justify-between gap-3 p-3">
            <div class="min-w-0">
              <p class="mono text-xs text-muted-foreground">{{ formatVN(record.date) }} · {{ periodLabel(record.period) }}<template v-if="timeFor(record.period)"> · {{ timeFor(record.period) }}</template></p>
              <p class="mt-1 break-words text-sm font-medium">{{ record.subjectName }}</p>
              <p class="text-xs text-muted-foreground">Học tại {{ record.sourceClass }} · {{ record.sourceUnit }}</p>
            </div>
            <Button variant="ghost" size="icon" class="size-9 shrink-0 text-muted-foreground hover:text-destructive" :aria-label="`Xóa buổi học bù ngày ${record.date}`" @click="removeRecord(record.id)"><Trash2 class="size-4" /></Button>
          </li>
        </ul>
      </section>
    </div>
  </Panel>
</template>
