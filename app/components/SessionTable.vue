<script setup lang="ts">
import { Download, RotateCcw, Search } from '@lucide/vue'
import {
  filterView,
  formatVN,
  periodLabel,
  rangePreset,
  suffixLabel,
  toCsv,
  WEEKDAYS,
  weekdayIndex,
  type Filters,
  type RangePreset,
  type ScheduleData,
  type ViewSession,
} from '~/utils/schedule-core'
import { colorOf, downloadText, subjectLabel, SUFFIX_OPTIONS, suffixDot } from '~/utils/ui'

const props = defineProps<{
  data: ScheduleData
  view: ViewSession[]
  mode: 'student' | 'lecturer'
  label: string
  today: string
  /** Yêu cầu lọc sẵn một môn (từ nút "Xem mọi buổi của môn này"); `n` đổi mỗi lần để kích hoạt lại. */
  preset: { code: string; n: number } | null
  /** Tăng lên để đưa con trỏ vào ô tìm kiếm (phím tắt Ctrl+K). */
  focusToken: number
}>()
const emit = defineEmits<{ (e: 'pick', v: ViewSession): void }>()

const empty = (): Filters => ({ q: '', code: 'all', suffixes: [], from: '', to: '', includeEvents: false })
const f = ref<Filters>(empty())
const shown = ref(60)
const advanced = ref(false)

watch(
  () => props.preset,
  (p) => {
    if (!p) return
    f.value = { ...empty(), code: p.code }
    advanced.value = true
  },
  { immediate: true },
)

watch(
  () => props.focusToken,
  () => nextTick(() => document.getElementById('session-search')?.focus()),
)

const PRESETS: Array<{ key: RangePreset; label: string }> = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'tomorrow', label: 'Ngày mai' },
  { key: 'thisWeek', label: 'Tuần này' },
  { key: 'nextWeek', label: 'Tuần sau' },
  { key: 'thisMonth', label: 'Tháng này' },
  { key: 'upcoming', label: 'Sắp tới' },
]

function activePreset(): RangePreset | '' {
  for (const p of PRESETS) {
    const r = rangePreset(p.key, props.today)
    if (r.from === f.value.from && r.to === f.value.to) return p.key
  }
  return ''
}

function applyPreset(k: RangePreset) {
  if (activePreset() === k) {
    f.value.from = ''
    f.value.to = ''
    return
  }
  const r = rangePreset(k, props.today)
  f.value.from = r.from
  f.value.to = r.to
}

const codes = computed(() => {
  const m = new Map<string, string>()
  for (const v of props.view) if (v.kind === 'subject' && v.code && !m.has(v.code)) m.set(v.code, v.subjectName ?? '')
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
})

const rows = computed(() => filterView(props.view, f.value))
const visible = computed(() => rows.value.slice(0, shown.value))
watch(f, () => (shown.value = 60), { deep: true })

const groups = computed(() => {
  const m = new Map<string, ViewSession[]>()
  for (const v of visible.value) {
    const a = m.get(v.date)
    if (a) a.push(v)
    else m.set(v.date, [v])
  }
  return [...m.entries()]
})

const activeCount = computed(() => (f.value.code !== 'all' ? 1 : 0) + (f.value.suffixes.length ? 1 : 0) + (f.value.includeEvents ? 1 : 0))

function onAdvToggle(e: Event) {
  advanced.value = (e.target as HTMLDetailsElement).open
}

function toggleSuffix(v: string) {
  const s = f.value.suffixes
  f.value.suffixes = s.includes(v) ? s.filter((x) => x !== v) : [...s, v]
}

function weekOf(date: string): string {
  return props.data.days.find((d) => d.date === date)?.week ?? ''
}

function who(v: ViewSession): string {
  if (props.mode === 'lecturer') return `${v.classes.join(', ')}${v.roles?.length ? ' · ' + v.roles.join('/') : ''}`
  return [...(v.lecturers ?? []), ...(v.assistants ?? [])].join(', ')
}

function exportCsv() {
  const head = ['Ngày', 'Thứ', 'Tuần', 'Tiết', 'Mã môn', 'Loại', 'Môn học / Sự kiện', props.mode === 'lecturer' ? 'Lớp · Vai trò' : 'Giảng viên']
  const body = rows.value.map((v) => [
    formatVN(v.date),
    WEEKDAYS[weekdayIndex(v.date)]!,
    weekOf(v.date),
    periodLabel(v.period),
    v.kind === 'subject' ? `${v.code}${v.suffix ?? ''}` : '',
    v.kind === 'subject' ? suffixLabel(props.data, v.suffix) : 'Sự kiện',
    v.kind === 'subject' ? subjectLabel(v) : (v.text ?? ''),
    v.kind === 'subject' ? who(v) : '',
  ])
  downloadText(`lich-${props.label.replace(/\s+/g, '-')}.csv`, toCsv([head, ...body]))
}
</script>

<template>
  <Panel title="Tìm buổi học" :count="rows.length" flush>
    <template #action>
      <div class="flex flex-wrap justify-end gap-1.5">
        <Button variant="outline" size="sm" class="h-10 shrink-0 whitespace-nowrap px-3" @click="f = empty()"><RotateCcw class="mr-1 size-3.5" />Xóa lọc</Button>
        <Button variant="outline" size="sm" class="h-10 shrink-0 whitespace-nowrap px-3" :disabled="!rows.length" @click="exportCsv"><Download class="mr-1 size-3.5" />CSV</Button>
      </div>
    </template>

    <div data-tour="search-filters" class="space-y-3 px-4 pb-4">
      <div class="relative">
        <Search class="absolute left-3 top-3 size-4 text-muted-foreground" />
        <Input id="session-search" v-model="f.q" class="h-11 pl-9 text-base" placeholder="Tìm môn học (không cần gõ dấu)" aria-label="Tìm môn học" />
      </div>

      <div class="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="group" aria-label="Khoảng ngày">
        <button
          v-for="p in PRESETS"
          :key="p.key"
          type="button"
          class="shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors"
          :class="activePreset() === p.key ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground'"
          @click="applyPreset(p.key)"
        >
          {{ p.label }}
        </button>
      </div>

      <details class="rounded-lg border" :open="advanced" @toggle="onAdvToggle">
        <summary class="flex cursor-pointer list-none items-center justify-between p-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          Lọc thêm
          <span class="mono text-xs text-muted-foreground">{{ activeCount ? activeCount + ' đang bật' : 'môn · loại tiết · ngày' }}</span>
        </summary>
        <div class="space-y-3 border-t p-3">
          <AppSelect
            v-model="f.code"
            aria-label="Lọc theo môn"
            :options="[
              { value: 'all', label: 'Tất cả môn học' },
              ...codes.map(([code, name]) => ({ value: code, label: name ? `${code} · ${name}` : code })),
            ]"
          />
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="o in SUFFIX_OPTIONS"
              :key="o.value"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors"
              :class="f.suffixes.includes(o.value) ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground'"
              @click="toggleSuffix(o.value)"
            >
              <i class="size-1.5 rounded-full" :class="suffixDot(o.value)" />{{ o.label }}
            </button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <label class="mono flex min-w-0 flex-col gap-2 text-xs text-muted-foreground">Từ ngày
              <AppDatePicker v-model="f.from" :min="data.meta.firstDate" :max="data.meta.lastDate" aria-label="Lọc từ ngày" placeholder="Chọn ngày bắt đầu" />
            </label>
            <label class="mono flex min-w-0 flex-col gap-2 text-xs text-muted-foreground">Đến ngày
              <AppDatePicker v-model="f.to" :min="data.meta.firstDate" :max="data.meta.lastDate" aria-label="Lọc đến ngày" placeholder="Chọn ngày kết thúc" />
            </label>
          </div>
          <AppCheckbox v-model="f.includeEvents">Hiện cả ngày lễ / sự kiện</AppCheckbox>
        </div>
      </details>
    </div>

    <!-- điện thoại: hàng gom theo ngày -->
    <div class="md:hidden">
      <section v-for="[date, list] in groups" :key="date">
        <h3 class="mono flex items-baseline justify-between border-y bg-muted/40 px-4 py-1.5 text-xs">
          <span class="font-medium">{{ WEEKDAYS[weekdayIndex(date)] }}, {{ formatVN(date) }}</span>
          <span class="text-muted-foreground">{{ weekOf(date) }}</span>
        </h3>
        <ul>
          <template v-for="(v, i) in list" :key="i">
            <li v-if="v.kind === 'event'" class="hatch border-b px-4 py-2.5 text-sm"><span class="bg-background/90 italic text-muted-foreground">{{ periodLabel(v.period) }} · {{ v.text }}<template v-if="v.note"> — {{ v.note }}</template></span></li>
            <li
              v-else
              class="relative grid cursor-pointer grid-cols-[4.25rem_1fr] gap-3 border-b px-4 py-3 transition-colors hover:bg-muted/40 active:bg-muted"
              role="button"
              tabindex="0"
              @click="emit('pick', v)"
              @keydown.enter.prevent="emit('pick', v)"
            >
              <span class="absolute inset-y-0 left-0 w-0.5" :class="colorOf(data, v.code).dot" />
              <span class="mono text-sm font-medium">{{ periodLabel(v.period) }}</span>
              <div class="min-w-0 space-y-1.5">
                <div class="text-base font-medium leading-snug">{{ subjectLabel(v) }}<Tag v-if="v.nameGuess" class="ml-1 align-middle">tên theo mã</Tag></div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <Tag>{{ v.code }}{{ v.suffix }}</Tag>
                  <Tag :dot="suffixDot(v.suffix)">{{ suffixLabel(data, v.suffix) }}</Tag>
                  <Tag v-if="v.isMakeup">Học bù tại lớp {{ v.makeupClass }}</Tag>
                </div>
                <div v-if="who(v)" class="text-sm text-muted-foreground">{{ who(v) }}</div>
              </div>
            </li>
          </template>
        </ul>
      </section>
      <p v-if="!rows.length" class="mono border-t px-4 py-10 text-center text-xs text-muted-foreground">— Không có buổi nào khớp bộ lọc —</p>
    </div>

    <!-- máy tính: bảng -->
    <div class="hidden border-t md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead class="pl-4">Ngày</TableHead>
            <TableHead>Tiết</TableHead>
            <TableHead>Môn học</TableHead>
            <TableHead>Loại</TableHead>
            <TableHead class="pr-4">{{ mode === 'lecturer' ? 'Lớp · Vai trò' : 'Giảng viên' }}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="(v, i) in visible" :key="i" :class="v.kind === 'subject' ? 'cursor-pointer' : ''" @click="v.kind === 'subject' && emit('pick', v)">
            <TableCell class="mono whitespace-nowrap pl-4 text-xs">{{ WEEKDAYS[weekdayIndex(v.date)] }}<br /><span class="text-muted-foreground">{{ formatVN(v.date) }} · {{ weekOf(v.date) }}</span></TableCell>
            <TableCell class="mono whitespace-nowrap text-xs">{{ periodLabel(v.period) }}</TableCell>
            <template v-if="v.kind === 'subject'">
              <TableCell>
                <div class="flex items-center gap-2 font-medium"><i class="size-2 shrink-0 rounded-full" :class="colorOf(data, v.code).dot" />{{ subjectLabel(v) }}<Tag v-if="v.nameGuess">tên theo mã</Tag></div>
                <div class="mono text-xs text-muted-foreground">{{ v.code }}{{ v.suffix }}</div>
                <div v-if="v.isMakeup" class="mt-1 text-xs text-muted-foreground">Học bù tại lớp {{ v.makeupClass }}<template v-if="v.makeupUnit"> · {{ v.makeupUnit }}</template></div>
              </TableCell>
              <TableCell><Tag :dot="suffixDot(v.suffix)" class="whitespace-nowrap">{{ suffixLabel(data, v.suffix) }}</Tag></TableCell>
              <TableCell class="pr-4 text-sm">{{ who(v) }}</TableCell>
            </template>
            <template v-else>
              <TableCell colspan="3" class="hatch pr-4 text-sm italic"><span class="bg-background/90 text-muted-foreground">{{ v.text }}<template v-if="v.note"> — {{ v.note }}</template></span></TableCell>
            </template>
          </TableRow>
          <TableRow v-if="!rows.length">
            <TableCell colspan="5" class="mono py-10 text-center text-xs text-muted-foreground">— Không có buổi nào khớp bộ lọc —</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>

    <div v-if="rows.length > shown" class="px-4 py-4 text-center">
      <Button variant="outline" class="h-11 border border-input bg-background px-4 shadow-sm ring-1 ring-border/60 hover:bg-accent" @click="shown += 60">Xem thêm ({{ rows.length - shown }} dòng nữa)</Button>
    </div>
  </Panel>
</template>
