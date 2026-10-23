<script setup lang="ts">
import { CalendarDays, ChevronLeft, ChevronRight, X } from '@lucide/vue'

const props = withDefaults(defineProps<{
  modelValue: string
  min?: string
  max?: string
  placeholder?: string
  ariaLabel?: string
  clearable?: boolean
}>(), {
  placeholder: 'Chọn ngày',
  ariaLabel: 'Chọn ngày',
  clearable: true,
})

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const HEAD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const MONTHS = ['tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6', 'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12']
const root = ref<HTMLElement | null>(null)
const open = ref(false)
const displayedMonth = ref('')

function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function parseISO(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
}

function isoFromDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function monthKey(value: string): number {
  const date = parseISO(value)
  return date ? date.year * 12 + date.month - 1 : 0
}

function clampDate(value: string): string {
  if (props.min && value < props.min) return props.min
  if (props.max && value > props.max) return props.max
  return value
}

function anchorDate(): string {
  return clampDate(props.modelValue || localToday())
}

function firstOfMonth(value: string): string {
  const p = parseISO(value) ?? parseISO(localToday())!
  return `${p.year}-${String(p.month).padStart(2, '0')}-01`
}

function shiftMonth(value: string, delta: number): string {
  const p = parseISO(firstOfMonth(value))!
  const d = new Date(p.year, p.month - 1 + delta, 1, 12)
  return isoFromDate(d)
}

watch(open, (isOpen) => {
  if (isOpen) displayedMonth.value = firstOfMonth(anchorDate())
})
watch(() => props.modelValue, (value) => {
  if (open.value && value) displayedMonth.value = firstOfMonth(value)
})

const month = computed(() => {
  const p = parseISO(displayedMonth.value) ?? parseISO(firstOfMonth(anchorDate()))!
  return { year: p.year, month: p.month, title: `${MONTHS[p.month - 1]} ${p.year}` }
})

const cells = computed(() => {
  const p = month.value
  const first = new Date(p.year, p.month - 1, 1, 12)
  const mondayOffset = (first.getDay() + 6) % 7
  const start = new Date(p.year, p.month - 1, 1 - mondayOffset, 12)
  return Array.from({ length: 42 }, (_, index) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12)
    const value = isoFromDate(d)
    return {
      value,
      day: d.getDate(),
      inMonth: d.getMonth() + 1 === p.month,
      disabled: (!!props.min && value < props.min) || (!!props.max && value > props.max),
    }
  })
})

const label = computed(() => {
  const p = parseISO(props.modelValue)
  return p ? `${String(p.day).padStart(2, '0')}/${String(p.month).padStart(2, '0')}/${p.year}` : ''
})
const canGoPrev = computed(() => !props.min || monthKey(displayedMonth.value) > monthKey(firstOfMonth(props.min)))
const canGoNext = computed(() => !props.max || monthKey(displayedMonth.value) < monthKey(firstOfMonth(props.max)))

function choose(value: string) {
  if ((props.min && value < props.min) || (props.max && value > props.max)) return
  emit('update:modelValue', value)
  open.value = false
}

function clear() {
  emit('update:modelValue', '')
  open.value = false
}

function chooseToday() {
  choose(clampDate(localToday()))
}

function onDocumentPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') open.value = false
  if (event.key === 'ArrowDown' && !open.value) {
    event.preventDefault()
    open.value = true
  }
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer))
</script>

<template>
  <div ref="root" class="relative w-full min-w-0">
    <button
      type="button"
      class="flex h-11 w-full min-w-0 items-center justify-between gap-3 rounded-md border border-input bg-background px-3 text-left text-sm text-foreground shadow-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      :aria-label="label ? `${ariaLabel}: ${label}` : ariaLabel"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="open = !open"
      @keydown="onKeydown"
    >
      <span class="min-w-0 truncate" :class="label ? '' : 'text-muted-foreground'">{{ label || placeholder }}</span>
      <CalendarDays class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>

    <div
      v-if="open"
      class="absolute left-0 top-full z-[70] mt-1 w-[min(20rem,calc(100vw-2.5rem))] rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg"
      role="dialog"
      :aria-label="ariaLabel"
    >
      <div class="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          class="flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-background transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-35"
          aria-label="Tháng trước"
          :disabled="!canGoPrev"
          @click="displayedMonth = shiftMonth(displayedMonth, -1)"
        ><ChevronLeft class="size-4" /></button>
        <div class="min-w-0 text-center text-sm font-semibold capitalize">{{ month.title }}</div>
        <button
          type="button"
          class="flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-background transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-35"
          aria-label="Tháng sau"
          :disabled="!canGoNext"
          @click="displayedMonth = shiftMonth(displayedMonth, 1)"
        ><ChevronRight class="size-4" /></button>
      </div>

      <div class="grid grid-cols-7 gap-1 text-center">
        <span v-for="day in HEAD" :key="day" class="mono py-1 text-[11px] text-muted-foreground">{{ day }}</span>
      </div>
      <div class="mt-1 grid grid-cols-7 gap-1">
        <button
          v-for="cell in cells"
          :key="cell.value"
          type="button"
          data-compact
          class="flex h-9 min-h-0 items-center justify-center rounded-md border border-transparent text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-25"
          :class="[
            cell.inMonth ? '' : 'text-muted-foreground/50',
            cell.value === modelValue ? 'border-foreground bg-foreground font-semibold text-background hover:bg-foreground' : '',
            cell.value === localToday() && cell.value !== modelValue ? 'border-input font-semibold' : '',
          ]"
          :disabled="cell.disabled"
          :aria-label="cell.value"
          :aria-pressed="cell.value === modelValue"
          @click="choose(cell.value)"
        >{{ cell.day }}</button>
      </div>

      <div class="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
        <button v-if="clearable && modelValue" type="button" class="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" @click="clear"><X class="size-3.5" /> Xóa</button>
        <span v-else />
        <button type="button" class="h-9 rounded-md border border-border bg-background px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent" @click="chooseToday">Hôm nay</button>
      </div>
    </div>
  </div>
</template>
