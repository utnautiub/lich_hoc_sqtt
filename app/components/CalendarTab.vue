<script setup lang="ts">
import { X } from '@lucide/vue'
import { summarizeDay, type ScheduleData, type ViewSession } from '~/utils/schedule-core'

const props = defineProps<{
  data: ScheduleData
  view: ViewSession[]
  today: string
  mode: 'student' | 'lecturer'
  periodTimes: Record<string, string>
}>()
const emit = defineEmits<{ (e: 'pick', v: ViewSession): void }>()

const kind = ref('week')
const selected = ref('')
const selectedSummary = computed(() => (selected.value ? summarizeDay(props.data, props.view, selected.value) : null))

watch(kind, (value) => { if (value === 'month') selected.value = '' })
</script>

<template>
  <Panel tour-id="calendar-view" title="Lịch" flush>
    <template #action>
      <Seg
        v-model="kind"
        label="Kiểu xem lịch"
        :options="[
          { value: 'week', label: 'Tuần' },
          { value: 'month', label: 'Tháng' },
        ]"
      />
    </template>

    <WeekTimetable v-if="kind === 'week'" :data="data" :view="view" :today="today" :mode="mode" :period-times="periodTimes" @pick="(v) => emit('pick', v)" />

    <template v-else>
      <MonthCalendar :data="data" :view="view" :today="today" :selected="selected" @select="(d) => (selected = d)" />
      <template v-if="selectedSummary">
        <div class="mt-4" />
        <DayHeading :summary="selectedSummary">
          <Button variant="ghost" size="icon" class="size-11 shrink-0 items-center justify-center p-0" aria-label="Đóng" @click="selected = ''"><X class="size-4" /></Button>
        </DayHeading>
        <DayCard :data="data" :summary="selectedSummary" :mode="mode" :period-times="periodTimes" @pick="(v) => emit('pick', v)" />
      </template>
    </template>
  </Panel>
</template>
