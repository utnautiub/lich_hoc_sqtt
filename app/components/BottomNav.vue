<script setup lang="ts">
import { MAKEUP_NAV, NAV, type TabKey } from '~/utils/nav'

const props = defineProps<{ tab: TabKey; mode: 'student' | 'lecturer' }>()
const navItems = computed(() => props.mode === 'student' ? [NAV[0]!, NAV[1]!, MAKEUP_NAV, ...NAV.slice(2)] : NAV)
const emit = defineEmits<{ (e: 'update:tab', v: TabKey): void }>()
</script>

<template>
  <nav class="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden" aria-label="Điều hướng">
    <ul class="grid" :class="mode === 'student' ? 'grid-cols-6' : 'grid-cols-5'">
      <li v-for="n in navItems" :key="n.value">
        <button
          type="button"
          class="relative flex min-w-0 w-full flex-col items-center gap-1 px-0.5 pb-2 pt-2.5 text-[11px] leading-tight transition-colors sm:text-xs"
          :class="tab === n.value ? 'font-medium text-foreground' : 'text-muted-foreground'"
          :aria-current="tab === n.value ? 'page' : undefined"
          @click="emit('update:tab', n.value)"
        >
          <span v-if="tab === n.value" class="absolute inset-x-5 -top-px h-0.5 rounded-full bg-foreground" />
          <component :is="n.icon" class="size-5" :stroke-width="tab === n.value ? 2.25 : 1.75" />
          {{ n.label }}
        </button>
      </li>
    </ul>
  </nav>
</template>
