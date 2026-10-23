<script setup lang="ts">
import { Check, ChevronDown } from '@lucide/vue'

interface AppSelectOption {
  value: string
  label: string
  disabled?: boolean
}

const props = withDefaults(defineProps<{
  modelValue: string
  options: AppSelectOption[]
  ariaLabel: string
  placeholder?: string
  disabled?: boolean
}>(), {
  placeholder: 'Chọn một mục',
  disabled: false,
})

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()
const root = ref<HTMLElement | null>(null)
const open = ref(false)
const selected = computed(() => props.options.find((option) => option.value === props.modelValue))

watch(open, async (isOpen) => {
  if (!isOpen) return
  await nextTick()
  const active = root.value?.querySelector<HTMLButtonElement>('[data-app-select-option][aria-selected="true"]')
  ;(active ?? root.value?.querySelector<HTMLButtonElement>('[data-app-select-option]:not(:disabled)'))?.focus()
})

function choose(option: AppSelectOption) {
  if (option.disabled) return
  emit('update:modelValue', option.value)
  open.value = false
  nextTick(() => root.value?.querySelector<HTMLButtonElement>('[data-app-select-trigger]')?.focus())
}

function onDocumentPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    open.value = false
    return
  }
  if (event.key === 'ArrowDown' && !open.value) {
    event.preventDefault()
    open.value = true
  }
}

function onOptionKeydown(event: KeyboardEvent, index: number) {
  const options = [...(root.value?.querySelectorAll<HTMLButtonElement>('[data-app-select-option]') ?? [])]
    .filter((button) => !button.disabled)
  let next = -1
  if (event.key === 'ArrowDown') next = Math.min(options.length - 1, index + 1)
  if (event.key === 'ArrowUp') next = Math.max(0, index - 1)
  if (event.key === 'Home') next = 0
  if (event.key === 'End') next = options.length - 1
  if (next >= 0) {
    event.preventDefault()
    options[next]?.focus()
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    open.value = false
    root.value?.querySelector<HTMLButtonElement>('[data-app-select-trigger]')?.focus()
  }
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer))
</script>

<template>
  <div ref="root" class="relative w-full min-w-0">
    <button
      data-app-select-trigger
      type="button"
      class="flex h-11 w-full min-w-0 items-center justify-between gap-3 rounded-md border border-input bg-background px-3 text-left text-sm text-foreground shadow-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
      :disabled="disabled"
      :aria-label="ariaLabel"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="open = !open"
      @keydown="onKeydown"
    >
      <span class="min-w-0 truncate" :class="selected ? '' : 'text-muted-foreground'">{{ selected?.label ?? placeholder }}</span>
      <ChevronDown class="size-4 shrink-0 text-muted-foreground transition-transform duration-150" :class="open ? 'rotate-180' : ''" aria-hidden="true" />
    </button>

    <div
      v-if="open"
      class="absolute left-0 right-0 top-full z-[70] mt-1 max-h-64 overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg"
      role="listbox"
      :aria-label="ariaLabel"
    >
      <button
        v-for="(option, index) in options"
        :key="option.value"
        data-app-select-option
        type="button"
        role="option"
        class="flex min-h-10 w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
        :class="option.value === modelValue ? 'bg-accent/70 font-medium text-accent-foreground' : ''"
        :disabled="option.disabled"
        :aria-selected="option.value === modelValue"
        @click="choose(option)"
        @keydown="onOptionKeydown($event, index)"
      >
        <Check class="size-4 shrink-0" :class="option.value === modelValue ? 'opacity-100' : 'opacity-0'" aria-hidden="true" />
        <span class="min-w-0 flex-1 break-words">{{ option.label }}</span>
      </button>
      <p v-if="!options.length" class="px-3 py-2 text-sm text-muted-foreground">Không có lựa chọn</p>
    </div>
  </div>
</template>
