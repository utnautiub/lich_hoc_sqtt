<script setup lang="ts">
import { Download, Search } from '@lucide/vue'
import { buildMasterCatalog, fold, masterToRows, toCsv, type MasterEntry, type ScheduleSet } from '~/utils/schedule-core'
import { downloadText } from '~/utils/ui'

const props = defineProps<{ set: ScheduleSet }>()

const q = ref('')
const only = ref<'all' | 'conflict' | 'missing'>('all')
const opened = ref('')

const all = computed(() => buildMasterCatalog(props.set))
const isMissing = (e: MasterEntry) => e.inGrid && !e.names.length
const counts = computed(() => ({
  conflict: all.value.filter((e) => e.conflict).length,
  missing: all.value.filter(isMissing).length,
}))

const rows = computed(() => {
  const k = fold(q.value.trim())
  return all.value.filter((e) => {
    if (only.value === 'conflict' && !e.conflict) return false
    if (only.value === 'missing' && !isMissing(e)) return false
    if (!k) return true
    return fold(e.code + ' ' + e.names.map((n) => n.name).join(' ')).includes(k)
  })
})

function range(v: number[]): string {
  if (!v.length) return '—'
  return v.length === 1 ? String(v[0]) : `${v[0]}–${v[v.length - 1]}`
}

function exportCsv() {
  downloadText('tong-hop-ma-mon.csv', toCsv(masterToRows(all.value)))
}
</script>

<template>
  <div class="space-y-3">
    <p class="text-xs text-muted-foreground">
      Gộp mọi sheet danh mục từ các lịch đã nạp theo mã môn để dễ tra cứu và phát hiện bất thường. Khi xem lịch, tên và giảng viên của từng lớp luôn tra theo
      <b>(lớp, mã môn)</b> trong đúng danh mục của lớp đó, nên mã bị dùng chung cho nhiều môn không làm sai lịch.
    </p>

    <div class="flex flex-wrap items-center gap-2">
      <div class="relative min-w-48 flex-1">
        <Search class="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input v-model="q" class="pl-8" placeholder="Tìm mã hoặc tên môn (không cần dấu)" />
      </div>
      <Button size="sm" :variant="only === 'all' ? 'default' : 'outline'" @click="only = 'all'">Tất cả ({{ all.length }})</Button>
      <Button size="sm" :variant="only === 'conflict' ? 'default' : 'outline'" :disabled="!counts.conflict" @click="only = 'conflict'">Trùng mã ({{ counts.conflict }})</Button>
      <Button size="sm" :variant="only === 'missing' ? 'default' : 'outline'" :disabled="!counts.missing" @click="only = 'missing'">Thiếu danh mục ({{ counts.missing }})</Button>
      <Button size="sm" variant="outline" @click="exportCsv"><Download class="mr-1 size-4" />CSV</Button>
    </div>

    <div class="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Mã</TableHead>
            <TableHead>Tên môn</TableHead>
            <TableHead class="text-right">TC</TableHead>
            <TableHead class="text-right">Số tiết</TableHead>
            <TableHead class="text-right">Buổi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <template v-for="e in rows" :key="e.code">
            <TableRow class="cursor-pointer" @click="opened = opened === e.code ? '' : e.code">
              <TableCell class="mono whitespace-nowrap align-top">{{ e.code }}</TableCell>
              <TableCell class="align-top">
                <template v-if="e.names.length">
                  <div v-for="n in e.names" :key="n.name" class="leading-snug">
                    {{ n.name }}
                    <span v-if="e.conflict" class="block text-xs text-muted-foreground">{{ n.sheets.join(', ') }}</span>
                  </div>
                </template>
                <span v-else class="text-muted-foreground">(chưa có tên)</span>
                <Tag v-if="e.conflict" dot="bg-amber-500" class="mt-1">Trùng mã, khác môn</Tag>
                <Tag v-else-if="isMissing(e)" dot="bg-red-500" class="mt-1">Thiếu trong danh mục</Tag>
              </TableCell>
              <TableCell class="whitespace-nowrap text-right align-top">{{ range(e.credits) }}</TableCell>
              <TableCell class="whitespace-nowrap text-right align-top">{{ range(e.totalPeriods) }}</TableCell>
              <TableCell class="whitespace-nowrap text-right align-top">{{ e.sessions }}</TableCell>
            </TableRow>
            <TableRow v-if="opened === e.code">
              <TableCell colspan="5" class="space-y-1 bg-muted/30 text-xs">
                <div><span class="text-muted-foreground">Lớp ({{ e.classes.length }}):</span> {{ e.classes.join(', ') || '—' }}</div>
                <div><span class="text-muted-foreground">GV1:</span> {{ e.lecturers.join(', ') || '—' }}</div>
                <div><span class="text-muted-foreground">GV2:</span> {{ e.assistants.join(', ') || '—' }}</div>
              </TableCell>
            </TableRow>
          </template>
          <TableRow v-if="!rows.length">
            <TableCell colspan="5" class="py-6 text-center text-muted-foreground">Không có mã nào khớp.</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
    <p class="text-xs text-muted-foreground">TC = tín chỉ; khi một mã có nhiều giá trị khác nhau giữa các lớp/đơn vị thì hiện khoảng thấp nhất–cao nhất. Chạm một dòng để xem lớp và giảng viên.</p>
  </div>
</template>
