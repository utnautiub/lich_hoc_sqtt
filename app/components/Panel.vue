<script setup lang="ts">
/**
 * Khối nội dung kiểu chanhdai.com: tiêu đề lớn + số đếm nhỏ dạng mono, đường kẻ ngang hết màn hình,
 * và dải sọc chéo ngăn cách ở dưới. `flush` = nội dung sát hai mép khung (dùng cho danh sách có đường kẻ).
 */
defineProps<{ title?: string; count?: number | string; caption?: string; flush?: boolean; noHatch?: boolean; tourId?: string }>()
</script>

<template>
  <section :data-tour="tourId" class="screen-line-b">
    <header v-if="title || $slots.action" class="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-5">
      <h2 v-if="title" class="text-balance text-xl font-semibold tracking-tight sm:text-2xl">
        {{ title }}<sup v-if="count != null" class="mono ml-1 align-super text-xs font-normal text-muted-foreground">({{ count }})</sup>
      </h2>
      <slot name="action" />
    </header>
    <div :class="flush ? 'pb-1' : 'px-4 pb-5'"><slot /></div>
    <p v-if="caption" class="mono px-4 pb-4 text-xs text-muted-foreground">{{ caption }}</p>
  </section>
  <div v-if="!noHatch" class="hatch screen-line-b h-4" aria-hidden="true" />
</template>
