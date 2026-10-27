<script setup lang="ts">
import { Monitor, Moon, Palette, Sun } from '@lucide/vue'
import { THEME_LABELS, nextThemeLabel } from '~/utils/theme'

const { pref, toggle } = useTheme()
const currentLabel = computed(() => THEME_LABELS[pref.value])
const followingLabel = computed(() => nextThemeLabel(pref.value))
const accessibleLabel = computed(() => `Giao diện hiện tại: ${currentLabel.value}. Bấm để chuyển sang giao diện ${followingLabel.value.toLowerCase()}.`)
</script>

<template>
  <Button
    variant="outline"
    size="sm"
    class="h-9 shrink-0 gap-1.5 border-primary/25 px-2.5 text-primary hover:bg-accent hover:text-primary"
    :aria-label="accessibleLabel"
    :title="accessibleLabel"
    @click="toggle"
  >
    <Sun v-if="pref === 'light'" class="size-4" aria-hidden="true" />
    <Palette v-else-if="pref === 'warm'" class="size-4" aria-hidden="true" />
    <Moon v-else-if="pref === 'dark'" class="size-4" aria-hidden="true" />
    <Monitor v-else class="size-4" aria-hidden="true" />
    <span>{{ currentLabel }}</span>
  </Button>
</template>
