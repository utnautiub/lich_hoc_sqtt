<script setup lang="ts">
import { computed, useAttrs } from 'vue'
import type { ClassValue } from 'clsx'
import { cn } from '../lib/utils'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{ variant?: 'default' | 'destructive' }>(), { variant: 'default' })
const attrs = useAttrs()
const passthrough = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'class')))
const classes = computed(() => cn(
  'relative w-full rounded-lg border p-4 text-sm',
  props.variant === 'destructive' ? 'border-destructive/40 bg-destructive/5 text-destructive [&>svg]:text-destructive' : 'border-border bg-card text-card-foreground',
  attrs.class as ClassValue,
))
</script>

<template><div v-bind="passthrough" role="alert" :class="classes"><slot /></div></template>
