<script setup lang="ts">
import { Check, Share2 } from '@lucide/vue'
import { addDays, formatDayText, formatShort, summarizeDay, weekdayIndex, type ScheduleData, type ViewSession } from '~/utils/schedule-core'
import { colorOf } from '~/utils/ui'

const props = defineProps<{
  data: ScheduleData
  view: ViewSession[]
  today: string
  mode: 'student' | 'lecturer'
  who: string
  periodTimes: Record<string, string>
  simulated: boolean
  /** Ngày được yêu cầu nhảy tới từ nơi khác (vd bấm vào mục "7 ngày tới"). */
  jumpDate: string
}>()
const emit = defineEmits<{ (e: 'pick', v: ViewSession): void }>()

type Which = 'today' | 'tomorrow' | 'pick'
const which = ref<Which>('today')
const picked = ref('')
const note = ref('')

onMounted(() => {
  // sau 17h giờ máy: mặc định xem "Ngày mai" (đúng nhu cầu nhắc lịch buổi tối)
  if (!props.simulated && new Date().getHours() >= 17) which.value = 'tomorrow'
})

watch(
  () => props.jumpDate,
  (d) => {
    if (!d) return
    picked.value = d
    which.value = 'pick'
  },
)

const date = computed(() => (which.value === 'today' ? props.today : which.value === 'tomorrow' ? addDays(props.today, 1) : picked.value || props.today))
const summary = computed(() => summarizeDay(props.data, props.view, date.value))

const seg = computed({
  get: () => (which.value === 'pick' ? '' : which.value),
  set: (v: string) => {
    which.value = v === 'tomorrow' ? 'tomorrow' : 'today'
  },
})

const strip = computed(() => {
  const out: Array<{ date: string; wd: string; day: number; codes: string[]; ev: boolean }> = []
  for (let i = -1; i <= 13; i++) {
    const d = addDays(props.today, i)
    const s = summarizeDay(props.data, props.view, d)
    out.push({
      date: d,
      wd: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][weekdayIndex(d)] as string,
      day: Number(d.slice(8)),
      codes: [...new Set(s.items.map((x) => x.code as string))].slice(0, 3),
      ev: s.events.length > 0 && !s.items.length,
    })
  }
  return out
})

function choose(d: string) {
  picked.value = d
  which.value = d === props.today ? 'today' : d === addDays(props.today, 1) ? 'tomorrow' : 'pick'
}

async function share() {
  const text = formatDayText(props.data, summary.value, props.periodTimes, props.who)
  try {
    if (navigator.share) await navigator.share({ text })
    else {
      await navigator.clipboard.writeText(text)
      note.value = 'Đã sao chép lịch, dán vào Zalo/tin nhắn để gửi.'
      setTimeout(() => (note.value = ''), 3000)
    }
  } catch {
    /* người dùng đóng hộp thoại chia sẻ */
  }
}
</script>

<template>
  <Panel tour-id="day-schedule" title="Lịch ngày" :caption="`Fig. 2. ${summary.weekday}, ${formatShort(date)}${summary.week ? ' · ' + summary.week : ''}`" flush>
    <template #action>
      <Button variant="outline" size="sm" class="h-8" @click="share"><Share2 class="mr-1.5 size-3.5" />Chia sẻ</Button>
    </template>

    <div class="space-y-3 px-4 pb-4">
      <Seg
        v-model="seg"
        label="Chọn ngày xem"
        :options="[
          { value: 'today', label: 'Hôm nay' },
          { value: 'tomorrow', label: 'Ngày mai' },
        ]"
      />
      <!-- dải 15 ngày: cuộn ngang, chạm để chọn -->
      <div class="-mx-4 flex snap-x gap-1.5 overflow-x-auto px-4 pb-1" role="listbox" aria-label="Chọn một ngày">
        <button
          v-for="d in strip"
          :key="d.date"
          type="button"
          role="option"
          :aria-selected="d.date === date"
          class="flex w-[3.25rem] shrink-0 snap-start flex-col items-center rounded-lg border py-1.5 transition-colors"
          :class="[d.date === date ? 'border-foreground bg-foreground text-background' : 'bg-background hover:bg-muted/60', d.date === today && d.date !== date ? 'ring-1 ring-foreground/40' : '']"
          @click="choose(d.date)"
        >
          <span class="mono text-xs" :class="d.date === date ? 'text-background/70' : 'text-muted-foreground'">{{ d.wd }}</span>
          <span class="mono text-lg font-semibold leading-tight">{{ d.day }}</span>
          <span class="mt-0.5 flex h-1.5 items-center gap-0.5">
            <i v-for="c in d.codes" :key="c" class="size-1.5 rounded-full" :class="d.date === date ? 'bg-background' : colorOf(data, c).dot" />
            <i v-if="d.ev && !d.codes.length" class="size-1.5 rounded-full border border-current opacity-60" />
          </span>
        </button>
      </div>
      <p v-if="note" class="mono flex items-center gap-1.5 text-xs text-muted-foreground"><Check class="size-3.5" />{{ note }}</p>
    </div>

    <DayCard :data="data" :summary="summary" :mode="mode" :period-times="periodTimes" @pick="(v) => emit('pick', v)" />
  </Panel>
</template>
