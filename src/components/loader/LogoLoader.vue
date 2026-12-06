<script setup lang="ts">
/**
 * Vue wrapper around the SVG logo loader (see logo-loader.ts and MOTION_SPEC.md).
 * Drive it with the `progress` / `status` props, or call the exposed methods.
 * The loader is transparent; the parent provides the background.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mountLogoLoader, type LoaderStatus, type LogoLoader } from './logo-loader'

const props = withDefaults(
  defineProps<{
    /** Real progress, 0-100. Dropping back to 0 starts a new loading cycle. */
    progress?: number
    status?: LoaderStatus
    /** Catch-up speed of the visible animation (1 = approved timing). */
    speed?: number
  }>(),
  { progress: 0, status: 'loading', speed: 1 },
)

const emit = defineEmits<{ complete: [] }>()

const host = ref<HTMLElement | null>(null)
let loader: LogoLoader | null = null
let lastProgress = 0

function onComplete() {
  emit('complete')
}

onMounted(() => {
  if (!host.value) return
  loader = mountLogoLoader(host.value, { speed: props.speed })
  loader.element.addEventListener('startuploader:complete', onComplete)
  loader.setProgress(props.progress)
  lastProgress = props.progress
  if (props.status !== 'loading') loader.setStatus(props.status)
})

onBeforeUnmount(() => {
  loader?.element.removeEventListener('startuploader:complete', onComplete)
  loader?.destroy()
  loader = null
})

watch(
  () => props.progress,
  (value) => {
    if (!loader) return
    if (value === 0 && lastProgress > 0) loader.resetLoader()
    loader.setProgress(value)
    lastProgress = value
  },
)
watch(
  () => props.status,
  (value) => loader?.setStatus(value),
)

defineExpose({
  setProgress: (value: number) => loader?.setProgress(value),
  setStatus: (value: LoaderStatus) => loader?.setStatus(value),
  resetLoader: () => loader?.resetLoader(),
  whenComplete: () => loader?.whenComplete() ?? Promise.resolve(),
})
</script>

<template>
  <div ref="host" class="logo-loader-host" />
</template>

<style scoped>
.logo-loader-host {
  display: grid;
  place-items: center;
}
</style>
