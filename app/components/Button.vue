<script setup lang="ts">
import { computed, useAttrs } from 'vue'
import type { ClassValue } from 'clsx'
import { cn } from '../lib/utils'

defineOptions({ inheritAttrs: false })

type ButtonVariant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
type ButtonSize = 'default' | 'sm' | 'lg' | 'icon'

const props = withDefaults(defineProps<{
  variant?: ButtonVariant
  size?: ButtonSize
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
}>(), {
  variant: 'default',
  size: 'default',
  type: 'button',
  disabled: false,
})

const attrs = useAttrs()
const passthrough = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'class')))
const classes = computed(() => cn(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    default: 'border border-transparent bg-primary text-primary-foreground shadow-sm hover:opacity-90 active:opacity-80',
    destructive: 'border border-transparent bg-destructive text-white shadow-sm hover:opacity-90',
    outline: 'border border-input bg-background text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground',
    secondary: 'border border-transparent bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80',
    ghost: 'border border-transparent bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground',
    link: 'border border-transparent bg-transparent p-0 text-primary underline-offset-4 hover:underline',
  }[props.variant],
  {
    default: 'h-10 px-4 py-2',
    sm: 'h-9 rounded-md px-3',
    lg: 'h-11 rounded-md px-8',
    icon: 'size-10 p-0',
  }[props.size],
  attrs.class as ClassValue,
))
</script>

<template>
  <button v-bind="passthrough" :type="type" :disabled="disabled" :class="classes">
    <slot />
  </button>
</template>
