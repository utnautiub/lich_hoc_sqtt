<script setup lang="ts">
import {
  classSubjects,
  formatVN,
  lecturerSubjects,
  subjectProgress,
  type ScheduleData,
  type Subject,
  type ViewSession,
} from '~/utils/schedule-core'
import type { Profile } from '~/composables/useSchedule'
import { colorOf } from '~/utils/ui'

const props = defineProps<{ data: ScheduleData; view: ViewSession[]; profile: Profile; today: string }>()
const emit = defineEmits<{ (e: 'filter-subject', code: string): void }>()

const rows = computed(() => {
  const base: Array<{ subject: Subject; role?: 'GV1' | 'GV2' }> =
    props.profile.role === 'lecturer'
      ? lecturerSubjects(props.data, props.profile.lecturer).sort((a, b) => a.subject.code.localeCompare(b.subject.code))
      : classSubjects(props.data, props.profile.cls).map((subject) => ({ subject }))
  return base.map((r) => {
    const p = subjectProgress(props.view, r.subject.code, r.subject.classes, props.today)
    return { ...r, p, pct: p.total ? Math.round((p.done / p.total) * 100) : 0 }
  })
})

function parts(s: Subject): string {
  const p: Array<[string, number | null]> = [
    ['LT', s.lt],
    ['TL/BT', s.tl],
    ['TH ngày', s.thN],
    ['TH đêm', s.thD],
    ['Học CHD', s.chd],
    ['Tự học', s.selfStudy],
    ['Thi/KT', s.exam],
  ]
  return p.filter(([, n]) => n != null).map(([k, n]) => `${k} ${n}`).join(' · ')
}
</script>

<template>
  <Panel title="Môn học" :count="rows.length" flush caption="Fig. 4. Số tiết, tín chỉ và giảng viên lấy nguyên văn từ danh mục. &quot;Buổi&quot; là số ô trong thời khóa biểu (thường 2 tiết).">
    <ul class="border-t md:grid md:grid-cols-2">
      <li v-for="r in rows" :key="r.subject.id" data-tour="subject-list" class="relative space-y-3 border-b px-4 py-4 md:odd:border-r">
        <span class="absolute inset-y-0 left-0 w-0.5" :class="colorOf(data, r.subject.code).dot" />
        <div>
          <div class="mono text-xs text-muted-foreground">{{ r.subject.code }} · {{ r.subject.group }}</div>
          <h3 class="text-base font-semibold leading-snug text-balance">{{ r.subject.name }}</h3>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <Tag v-if="r.subject.credits != null">{{ r.subject.credits }} tín chỉ</Tag>
          <Tag v-if="r.subject.totalPeriods != null">{{ r.subject.totalPeriods }} tiết</Tag>
          <Tag v-if="r.role">{{ r.role === 'GV1' ? 'Giảng viên 1' : 'Giảng viên 2' }}</Tag>
        </div>
        <p v-if="parts(r.subject)" class="mono text-xs text-muted-foreground">{{ parts(r.subject) }}</p>
        <dl class="grid grid-cols-[3.25rem_1fr] gap-y-0.5 text-sm">
          <dt class="mono text-xs text-muted-foreground">GV1</dt>
          <dd>{{ r.subject.lecturers.join(', ') || '—' }}</dd>
          <dt class="mono text-xs text-muted-foreground">GV2</dt>
          <dd>{{ r.subject.assistants.join(', ') || '—' }}</dd>
          <template v-if="profile.role === 'lecturer'">
            <dt class="mono text-xs text-muted-foreground">Lớp</dt>
            <dd>{{ r.subject.classes.join(', ') }}</dd>
          </template>
        </dl>

        <div v-if="r.p.total" class="space-y-1.5">
          <div class="h-1 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-foreground" :style="{ width: r.pct + '%' }" /></div>
          <div class="mono flex flex-wrap justify-between gap-x-3 text-xs">
            <span><b>{{ r.p.done }}</b>/{{ r.p.total }} buổi · {{ r.pct }}%</span>
            <span class="text-muted-foreground">{{ r.p.next ? 'Kế tiếp: ' + formatVN(r.p.next) : 'Đã hết buổi' }}</span>
          </div>
          <Button variant="outline" size="sm" class="w-full" @click="emit('filter-subject', r.subject.code)">Xem mọi buổi của môn này</Button>
        </div>
        <p v-else class="mono text-xs text-muted-foreground">Chưa có buổi nào trong lịch.</p>
      </li>
    </ul>
  </Panel>
</template>
