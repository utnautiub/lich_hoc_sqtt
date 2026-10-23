<script setup lang="ts">
import { Moon, Search, Sun } from '@lucide/vue'
import { MAKEUP_NAV, NAV, type TabKey } from '~/utils/nav'

const props = defineProps<{ who: string; mode: 'student' | 'lecturer'; tab: TabKey }>()
const navItems = computed(() => props.mode === 'student' ? [NAV[0]!, NAV[1]!, MAKEUP_NAV, ...NAV.slice(2)] : NAV)
const emit = defineEmits<{ (e: 'update:tab', v: TabKey): void; (e: 'search'): void }>()
const { isDark, toggle } = useTheme()
</script>

<template>
  <header class="screen-line-b sticky top-0 z-30 bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
    <div class="frame flex h-12 items-center gap-3 px-4">
      <button type="button" class="mono -ml-1 flex items-center gap-2 text-sm font-semibold" aria-label="Về trang Hôm nay" @click="emit('update:tab', 'home')">
        <span class="text-lg leading-none">/</span>
        <span class="hidden sm:inline">Lịch huấn luyện</span>
      </button>
      <span class="mono min-w-0 flex-1 truncate text-xs text-muted-foreground">{{ mode === 'student' ? 'Học viên' : 'Giảng viên' }} · {{ who }}</span>

      <nav class="hidden items-center gap-1 md:flex" aria-label="Điều hướng">
        <button
          v-for="n in navItems"
          :key="n.value"
          type="button"
          class="rounded-md px-2.5 py-1 text-sm transition-colors"
          :class="tab === n.value ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'"
          :aria-current="tab === n.value ? 'page' : undefined"
          @click="emit('update:tab', n.value)"
        >
          {{ n.label }}
        </button>
      </nav>

      <button
        type="button"
        data-compact
        class="hidden h-8 items-center gap-2 rounded-md border bg-muted/40 px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground md:flex"
        aria-label="Tìm buổi học"
        @click="emit('search')"
      >
        <Search class="size-3.5" />Tìm…<kbd class="mono ml-3 rounded border bg-background px-1 text-[10px]">Ctrl K</kbd>
      </button>

      <Button variant="ghost" size="icon" class="-mr-2 size-9" :aria-label="isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'" @click="toggle">
        <Sun v-if="isDark" class="size-[18px]" />
        <Moon v-else class="size-[18px]" />
      </Button>
    </div>
  </header>
</template>
