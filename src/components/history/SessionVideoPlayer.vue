<template>
  <div class="video-player">
    <p class="video-note">{{ REPLAY_CONTENT.videoNote }}</p>
    <p v-if="state === 'loading'" role="status">{{ REPLAY_CONTENT.videoLoading }}</p>
    <div v-else-if="state !== 'available'" role="status">
      <p>{{ stateText }}</p>
      <AppButton v-if="state === 'failed'" variant="secondary" @click="load">{{ REPLAY_CONTENT.retry }}</AppButton>
    </div>
    <video v-else-if="url" controls playsinline preload="none" :src="url" :aria-label="REPLAY_CONTENT.videoLabel" @error="state = 'failed'" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppButton from '@/components/shared/AppButton.vue'
import { REPLAY_CONTENT } from '@/content/sessionReplay'
import { fetchSessionVideo } from '@/services/sessionVideo'

const props = defineProps<{ sessionId: string; wasListed: boolean }>()
const state = ref<'loading' | 'available' | 'missing' | 'expired' | 'unavailable' | 'failed'>('loading')
const url = ref('')
let disposed = false
const stateText = computed(() => {
  if (state.value === 'missing') return REPLAY_CONTENT.videoMissing
  if (state.value === 'expired') return REPLAY_CONTENT.videoExpired
  if (state.value === 'unavailable') return REPLAY_CONTENT.videoUnavailable
  return REPLAY_CONTENT.videoFailed
})

async function load() {
  url.value = ''
  state.value = 'loading'
  try {
    const result = await fetchSessionVideo(props.sessionId, props.wasListed)
    if (disposed) return
    state.value = result.kind
    if (result.kind === 'available') url.value = result.url
  } catch {
    if (!disposed) state.value = 'failed'
  }
}

onMounted(() => { void load() })
onBeforeUnmount(() => { disposed = true; url.value = '' })
</script>

<style scoped>
.video-player { display: grid; gap: var(--spacing-4); min-width: 0; }
.video-note { color: var(--text-secondary); font-size: var(--font-size-sm); }
video { width: 100%; max-height: min(65vh, 540px); background: #000; border-radius: var(--radius-lg); }
.video-player :focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
</style>
