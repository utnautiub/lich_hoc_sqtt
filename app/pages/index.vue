<script setup lang="ts">
import { diffDays, lecturerNames, minutesNow, todayISO, viewForClass, viewForLecturer, type ScheduleSet, type ViewSession } from '~/utils/schedule-core'
import type { TabKey } from '~/utils/nav'
import type { Role } from '~/composables/useSchedule'

const { set, data, profile, ready, storageError, init, saveProfile, applyData, clearAll } = useSchedule()
const makeupStore = useMakeups()
const theme = useTheme()
const install = useInstall()

const changing = ref(false) // đang mở màn hình đổi vai trò/lớp
const uploading = ref(false) // đang mở màn hình tải file khác
const tab = ref<TabKey>('home')
const asOf = ref('') // ngày xem thử (để trống = hôm nay thật)
const realToday = ref(todayISO())
const nowMin = ref(minutesNow())
const detail = ref<ViewSession | null>(null) // buổi học đang xem chi tiết
const jumpDate = ref('') // yêu cầu "nhảy tới ngày" cho khối lịch ngày
const subjectPreset = ref<{ code: string; n: number } | null>(null)
const focusToken = ref(0) // tăng để đưa con trỏ vào ô tìm kiếm
const guideToken = ref(0) // tăng để mở lại hướng dẫn tương tác
let timer: ReturnType<typeof setInterval> | undefined

/** Phím tắt Ctrl/⌘ + K: mở mục Tìm và đưa con trỏ vào ô tìm kiếm. */
function onHotkey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    openSearch()
  }
}

function openSearch() {
  detail.value = null
  tab.value = 'search'
  focusToken.value++
}

function requestGuide() {
  guideToken.value++
}

onMounted(() => {
  theme.init()
  install.init()
  init()
  makeupStore.init(profile.value.remember)
  window.addEventListener('keydown', onHotkey)
  // cập nhật "hôm nay" và giờ hiện tại (qua nửa đêm, đếm ngược buổi tiếp theo)
  timer = setInterval(() => {
    realToday.value = todayISO()
    nowMin.value = minutesNow()
  }, 30_000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  window.removeEventListener('keydown', onHotkey)
})

watch(tab, () => window.scrollTo({ top: 0 }))

const today = computed(() => asOf.value || realToday.value)

const selectionOk = computed(() => {
  const d = data.value
  if (!d) return false
  if (profile.value.role === 'cadre') return !!set.value?.schedules.length
  if (profile.value.role === 'student') return d.classes.includes(profile.value.cls)
  if (profile.value.role === 'lecturer') return lecturerNames(d).some((l) => l.name === profile.value.lecturer)
  return false
})

const step = computed<'loading' | 'upload' | 'role' | 'dash' | 'cadre'>(() => {
  if (!ready.value) return 'loading'
  if (!set.value || uploading.value) return 'upload'
  if (profile.value.role === 'cadre' && !changing.value) return 'cadre'
  if (!selectionOk.value || changing.value) return 'role'
  return 'dash'
})

const mode = computed<'student' | 'lecturer'>(() => (profile.value.role === 'lecturer' ? 'lecturer' : 'student'))
const who = computed(() => (mode.value === 'student' ? profile.value.cls : profile.value.lecturer))

const baseView = computed(() => {
  const d = data.value
  if (!d || !selectionOk.value) return []
  return mode.value === 'student' ? viewForClass(d, profile.value.cls) : viewForLecturer(d, profile.value.lecturer)
})

const view = computed(() => {
  const d = data.value
  const rows = [...baseView.value]
  if (d && profile.value.role === 'student') {
    for (const makeup of makeupStore.records.value) {
      if (makeup.ownerSheet !== d.meta.gridSheet || makeup.ownerUnit !== d.meta.unit
        || makeup.ownerImportedAt !== d.meta.importedAt || makeup.ownerClass !== profile.value.cls) continue
      rows.push({
        date: makeup.date,
        period: makeup.period,
        classes: [profile.value.cls],
        kind: 'subject',
        code: makeup.code,
        suffix: makeup.suffix,
        subjectName: makeup.subjectName,
        lecturers: makeup.lecturers,
        assistants: makeup.assistants,
        isMakeup: true,
        makeupClass: makeup.sourceClass,
        makeupUnit: makeup.sourceUnit,
        makeupEntryId: makeup.id,
      })
    }
    rows.sort((a, b) => a.date.localeCompare(b.date)
      || (Number(a.period.split('-')[0]) - Number(b.period.split('-')[0])))
  }
  return rows
})

const stats = computed(() => {
  const d = data.value
  if (!d) return null
  const remaining = view.value.filter((v) => v.kind === 'subject' && v.date >= today.value).length
  const total = Math.max(1, diffDays(d.meta.firstDate, d.meta.lastDate) + 1)
  const elapsed = Math.min(total, Math.max(0, diffDays(d.meta.firstDate, today.value) + 1))
  return {
    remaining,
    week: d.days.find((x) => x.date === today.value)?.week.replace('TUẦN ', '') ?? '—',
    pct: Math.round((elapsed / total) * 100),
  }
})

function onLoaded(s: ScheduleSet, remember: boolean) {
  applyData(s, remember)
  makeupStore.clear()
  uploading.value = false
  changing.value = !selectionOk.value
  tab.value = 'home'
}

function onConfirm(role: Role, value: string, sched: number) {
  profile.value.role = role
  if (role === 'student') {
    profile.value.cls = value
    profile.value.sched = sched
  } else if (role === 'lecturer') {
    profile.value.lecturer = value
  } else {
    profile.value.cls = ''
    profile.value.lecturer = ''
  }
  changing.value = false
  detail.value = null
  tab.value = 'home'
  saveProfile()
}

function onClear() {
  if (confirm('Xóa lịch và các lựa chọn đã lưu trên thiết bị này?')) {
    makeupStore.clear()
    clearAll()
    uploading.value = false
    changing.value = false
    tab.value = 'home'
  }
}

function setPeriodTimes(v: Record<string, string>) {
  profile.value.periodTimes = v
  saveProfile()
}

/** Bấm một ngày ở "Sắp tới" hoặc biểu đồ nhiệt: quay về Hôm nay và nhảy tới ngày đó. */
function openDay(date: string) {
  tab.value = 'home'
  jumpDate.value = ''
  nextTick(() => {
    jumpDate.value = date
    window.scrollTo({ top: 0, behavior: 'smooth' })
  })
}

/** "Xem mọi buổi của môn này": sang mục Tìm với bộ lọc môn đã chọn sẵn. */
function goSubject(code: string) {
  detail.value = null
  subjectPreset.value = { code, n: Date.now() }
  tab.value = 'search'
}
</script>

<template>
  <div v-if="step === 'loading'" class="mono flex min-h-screen items-center justify-center text-xs text-muted-foreground">Đang tải…</div>

  <UploadPanel v-else-if="step === 'upload'" @loaded="onLoaded" />

  <RolePicker v-else-if="step === 'role' && set" :set="set" :profile="profile" @confirm="onConfirm" @cancel="changing = false" />

  <div v-else-if="step === 'cadre' && set" class="min-h-screen">
    <BattalionDashboard :set="set" @change-role="changing = true" @upload="uploading = true" @guide="requestGuide" />
    <GuideTour role="cadre" :tab="tab" :launch-token="guideToken" @update:tab="tab = $event" />
  </div>

  <div v-else-if="step === 'dash' && data" class="min-h-screen">
    <AppHeader v-model:tab="tab" :who="who" :mode="mode" @search="openSearch" @guide="requestGuide" />

    <div class="frame">
      <main class="pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0">
        <Alert v-if="storageError" variant="destructive" class="m-4 w-auto">
          <AlertTitle>Không lưu được trên thiết bị</AlertTitle>
          <AlertDescription>{{ storageError }}</AlertDescription>
        </Alert>

        <!-- HÔM NAY -->
        <template v-if="tab === 'home'">
          <HomeHero :data="data" :who="who" :mode="mode" :today="today" :now-min="nowMin" :simulated="!!asOf" :stats="stats" />
          <p v-if="asOf" class="mono screen-line-b flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
            <span>Đang xem như hôm nay là {{ asOf.split('-').reverse().join('/') }}</span>
            <Button variant="ghost" size="sm" class="h-7" @click="asOf = ''">Về hôm nay</Button>
          </p>
          <NextUpCard v-if="!asOf" :data="data" :view="view" :today="today" :now-min="nowMin" :period-times="profile.periodTimes" @pick="(v) => (detail = v)" />
          <FocusDay
            :data="data"
            :view="view"
            :today="today"
            :mode="mode"
            :who="who"
            :period-times="profile.periodTimes"
            :simulated="!!asOf"
            :jump-date="jumpDate"
            @pick="(v) => (detail = v)"
          />
          <UpcomingPanel :data="data" :view="view" :today="today" @open-day="openDay" />
          <SemesterHeatmap :data="data" :view="view" :today="today" @open-day="openDay" />
        </template>

        <CalendarTab v-else-if="tab === 'calendar'" :data="data" :view="view" :today="today" :mode="mode" :period-times="profile.periodTimes" @pick="(v) => (detail = v)" />

        <MakeupSessions
          v-else-if="tab === 'makeup' && profile.role === 'student' && set"
          :set="set"
          :data="data"
          :view="baseView"
          :profile="profile"
          :today="today"
        />

        <SessionTable
          v-else-if="tab === 'search'"
          :data="data"
          :view="view"
          :mode="mode"
          :label="who"
          :today="today"
          :preset="subjectPreset"
          :focus-token="focusToken"
          @pick="(v) => (detail = v)"
        />

        <SubjectList v-else-if="tab === 'subjects'" :data="data" :view="view" :profile="profile" :today="today" @filter-subject="goSubject" />

        <SettingsPanel
          v-else-if="tab === 'settings' && set"
          v-model:as-of="asOf"
          :set="set"
          :data="data"
          :view="view"
          :profile="profile"
          :who="who"
          :real-today="realToday"
          @update-times="setPeriodTimes"
          @change-role="changing = true"
          @upload="uploading = true"
          @clear="onClear"
          @guide="requestGuide"
        />

        <AppFooter v-if="tab === 'home' || tab === 'settings'" :data="data" :remember="profile.remember" />
      </main>
    </div>

    <BottomNav v-model:tab="tab" :mode="mode" />

    <SessionSheet :data="data" :view="view" :session="detail" :period-times="profile.periodTimes" :mode="mode" @close="detail = null" @filter-subject="goSubject" />
    <GuideTour :role="mode" v-model:tab="tab" :launch-token="guideToken" />
  </div>
</template>
