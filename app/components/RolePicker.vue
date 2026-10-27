<script setup lang="ts">
import { ClipboardCheck, GraduationCap, Presentation, Search } from '@lucide/vue'
import { formatVN, lecturerNames, mergedSchedule, type ScheduleSet } from '~/utils/schedule-core'
import type { Profile } from '~/composables/useSchedule'

const props = defineProps<{ set: ScheduleSet; profile: Profile }>()
const emit = defineEmits<{ (e: 'confirm', role: 'student' | 'lecturer' | 'cadre', value: string, sched: number): void; (e: 'cancel'): void }>()

const role = ref<'student' | 'lecturer' | 'cadre'>(props.profile.role ?? 'student')
const sched = ref(Math.min(props.profile.sched, props.set.schedules.length - 1))
const cls = ref(props.profile.cls)
const lecturer = ref(props.profile.lecturer)
const q = ref('')

const current = computed(() => props.set.schedules[sched.value])
const sourceFiles = computed(() => [...new Set(props.set.schedules.map((s) => s.meta.sourceFile).filter((x): x is string => !!x))])
const dataCaption = computed(() => props.set.schedules.length > 1 ? `${props.set.schedules.length} lịch${sourceFiles.value.length ? ` từ ${sourceFiles.value.length} file` : ''}` : current.value?.meta.unit ?? '')
const merged = computed(() => mergedSchedule(props.set))
const lecturers = computed(() => lecturerNames(merged.value))
const filtered = computed(() => {
  const k = q.value.trim().toLowerCase()
  return k ? lecturers.value.filter((l) => l.name.toLowerCase().includes(k)) : lecturers.value
})
const canContinue = computed(() => role.value === 'cadre' || (role.value === 'student' ? !!cls.value && !!current.value?.classes.includes(cls.value) : !!lecturer.value))

function chooseSchedule(i: number) {
  sched.value = i
  if (!props.set.schedules[i]?.classes.includes(cls.value)) cls.value = ''
}

function go() {
  if (canContinue.value) emit('confirm', role.value, role.value === 'student' ? cls.value : role.value === 'lecturer' ? lecturer.value : '', sched.value)
}
</script>

<template>
  <div class="min-h-screen">
    <header class="screen-line-b pt-[env(safe-area-inset-top)]">
      <div class="frame mono flex h-12 items-center gap-2 px-4 text-sm font-semibold"><span class="text-lg leading-none text-primary">/</span>Lịch huấn luyện</div>
    </header>

    <div class="frame min-h-[calc(100vh-3rem)] pb-28">
      <section class="screen-line-b px-4 pb-7 pt-8">
        <p class="mono text-xs text-muted-foreground">Fig. 1. Vai trò</p>
        <h1 class="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Bạn là ai?</h1>
        <p class="mono mt-2 text-xs text-muted-foreground">
          {{ dataCaption }}
          <template v-if="merged.meta.firstDate"> · {{ formatVN(merged.meta.firstDate) }} – {{ formatVN(merged.meta.lastDate) }}</template>
        </p>
      </section>
      <div class="hatch screen-line-b h-4" aria-hidden="true" />

      <section class="screen-line-b grid grid-cols-1 gap-3 px-4 py-5 sm:grid-cols-3">
        <button
          type="button"
          class="rounded-xl border p-4 text-left transition-colors"
          :class="role === 'student' ? 'border-primary bg-accent/70 text-primary ring-1 ring-primary/15' : 'hover:bg-muted/50'"
          :aria-pressed="role === 'student'"
          @click="role = 'student'"
        >
          <GraduationCap class="mb-3 size-5" />
          <div class="font-semibold">Học viên</div>
          <div class="text-sm text-muted-foreground">Xem lịch của lớp mình</div>
        </button>
        <button
          type="button"
          class="rounded-xl border p-4 text-left transition-colors"
          :class="role === 'lecturer' ? 'border-primary bg-accent/70 text-primary ring-1 ring-primary/15' : 'hover:bg-muted/50'"
          :aria-pressed="role === 'lecturer'"
          @click="role = 'lecturer'"
        >
          <Presentation class="mb-3 size-5" />
          <div class="font-semibold">Giảng viên</div>
          <div class="text-sm text-muted-foreground">Các buổi mình phụ trách</div>
        </button>
        <button
          type="button"
          class="rounded-xl border p-4 text-left transition-colors"
          :class="role === 'cadre' ? 'border-primary bg-accent/70 text-primary ring-1 ring-primary/15' : 'hover:bg-muted/50'"
          :aria-pressed="role === 'cadre'"
          @click="role = 'cadre'"
        >
          <ClipboardCheck class="mb-3 size-5" />
          <div class="font-semibold">Cán bộ tiểu đoàn</div>
          <div class="text-sm text-muted-foreground">Tổng hợp lớp, lọc lịch và ghi nhận kiểm tra</div>
        </button>
      </section>

      <section class="screen-line-b space-y-5 px-4 py-5">
        <template v-if="role === 'student'">
          <div v-if="set.schedules.length > 1" class="space-y-2">
            <Label class="mono text-xs text-muted-foreground">1. ĐƠN VỊ / SHEET LỊCH</Label>
            <div class="grid gap-2 sm:grid-cols-2">
              <button
                v-for="(s, i) in set.schedules"
                :key="`${i}|${s.meta.sourceFile ?? ''}|${s.meta.unit}|${s.meta.gridSheet}`"
                type="button"
                class="rounded-lg border p-3 text-left transition-colors"
                :aria-pressed="sched === i"
                :class="sched === i ? 'border-primary bg-accent/70 text-primary ring-1 ring-primary/15' : 'hover:bg-muted/50'"
                @click="chooseSchedule(i)"
              >
                <div class="font-medium">{{ s.meta.unit || 'Lịch' }}</div>
                <div class="mono text-xs text-muted-foreground">{{ s.meta.gridSheet.trim() }} · {{ s.classes.length }} lớp</div>
                <div v-if="s.meta.sourceFile" class="mt-1 break-all text-xs text-muted-foreground">Nguồn: {{ s.meta.sourceFile }}</div>
              </button>
            </div>
          </div>
          <div class="space-y-2">
            <Label class="mono text-xs text-muted-foreground">{{ set.schedules.length > 1 ? '2. ' : '' }}LỚP CỦA BẠN</Label>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Button v-for="c in current?.classes ?? []" :key="c" :variant="cls === c ? 'default' : 'outline'" class="mono" :aria-pressed="cls === c" @click="cls = c">{{ c }}</Button>
            </div>
          </div>
        </template>
        <template v-else-if="role === 'lecturer'">
          <Label for="lec-q" class="mono text-xs text-muted-foreground">GIẢNG VIÊN ({{ lecturers.length }} TÊN TRONG DANH MỤC)</Label>
          <div class="relative">
            <Search class="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input id="lec-q" v-model="q" class="pl-9 text-base" placeholder="Gõ để tìm, ví dụ: Dũng" />
          </div>
          <div class="max-h-72 overflow-y-auto rounded-lg border">
            <button
              v-for="l in filtered"
              :key="l.name"
              type="button"
              class="flex w-full items-center justify-between gap-2 border-b px-3 py-2.5 text-left text-sm last:border-b-0"
              :class="lecturer === l.name ? 'bg-primary text-primary-foreground' : 'hover:bg-muted/50'"
              @click="lecturer = l.name"
            >
              <span class="font-medium">{{ l.name }}</span>
              <span class="mono text-right text-xs opacity-70">{{ l.units.map((u) => u.replace('Tiểu đoàn ', 'TĐ ')).join(', ') }} · {{ l.subjects }} môn</span>
            </button>
            <p v-if="!filtered.length" class="p-3 text-sm text-muted-foreground">Không có tên nào khớp.</p>
          </div>
          <p class="text-xs text-muted-foreground">
            Danh mục chỉ ghi tên ngắn của giảng viên (có nơi ghi "V. Đông", nơi ghi "Văn Đông"), nên hai người trùng tên sẽ hiển thị chung một mục và cùng một người có thể xuất hiện hai mục.
          </p>
        </template>
        <template v-else>
          <div class="rounded-xl border border-border p-4">
            <div class="flex items-start gap-3">
              <ClipboardCheck class="mt-0.5 size-5 shrink-0" />
              <div>
                <p class="font-semibold">Màn hình quản lý cấp tiểu đoàn</p>
                <p class="mt-1 text-sm text-muted-foreground">Xem lớp thuộc từng sheet lịch, lọc theo ngày, theo dõi lớp có buổi học, đánh dấu đã kiểm tra, ghi chú và xuất báo cáo. Không cần chọn riêng một lớp.</p>
                <p class="mt-2 text-xs text-muted-foreground">Sổ kiểm tra lưu trên thiết bị đang dùng; chưa có đồng bộ tài khoản giữa nhiều người.</p>
              </div>
            </div>
          </div>
        </template>
      </section>
    </div>

    <div class="fixed inset-x-0 bottom-0 z-20 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div class="frame flex gap-2 border-x-0 px-4 py-3">
        <Button v-if="profile.role" variant="outline" class="flex-1" @click="emit('cancel')">Hủy</Button>
        <Button class="flex-1" :disabled="!canContinue" @click="go">Xem lịch</Button>
      </div>
    </div>
  </div>
</template>
