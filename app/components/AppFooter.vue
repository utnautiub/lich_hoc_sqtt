<script setup lang="ts">
import { formatVN, type ScheduleData } from '~/utils/schedule-core'

defineProps<{ data: ScheduleData; remember: boolean }>()
</script>

<template>
  <footer class="px-4 pb-8 pt-6 print:hidden">
    <p class="font-semibold tracking-tight">Lịch huấn luyện</p>
    <p class="text-sm text-muted-foreground">Xem lịch học từ file Excel, xử lý hoàn toàn trên thiết bị của bạn.</p>
    <dl class="mono mt-4 grid grid-cols-[6.5rem_1fr] gap-y-1.5 text-xs">
      <dt class="text-muted-foreground">Nguồn lịch</dt>
      <dd class="min-w-0 break-words">{{ data.meta.gridSheet.trim() }}</dd>
      <template v-if="data.meta.sourceFile">
        <dt class="text-muted-foreground">File Excel</dt>
        <dd class="min-w-0 break-words">{{ data.meta.sourceFile }}</dd>
      </template>
      <dt class="text-muted-foreground">Phạm vi</dt>
      <dd>{{ formatVN(data.meta.firstDate) }} – {{ formatVN(data.meta.lastDate) }}</dd>
      <dt class="text-muted-foreground">Đã nạp</dt>
      <dd>{{ data.meta.importedAt.slice(0, 10).split('-').reverse().join('/') }}</dd>
      <dt class="text-muted-foreground">Lưu trữ</dt>
      <dd>{{ remember ? 'Trên thiết bị này' : 'Chỉ phiên hiện tại' }}</dd>
      <dt class="text-muted-foreground">Mạng</dt>
      <dd>Không gửi dữ liệu đi đâu</dd>
      <dt class="text-muted-foreground">Phiên bản</dt>
      <dd>0.5.16</dd>
      <dt class="text-muted-foreground">Chữ</dt>
      <dd>Geist</dd>
    </dl>
  </footer>
</template>
