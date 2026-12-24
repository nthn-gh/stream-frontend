<template>
  <div class="replay-player">
    <p class="replay-disclosure">{{ REPLAY_CONTENT.disclosure }}</p>
    <p class="replay-copy">{{ REPLAY_CONTENT.explanation }}</p>
    <p v-if="state === 'loading'" role="status">{{ REPLAY_CONTENT.loading }}</p>
    <div v-else-if="state !== 'available'" role="status">
      <p>{{ stateText }}</p>
      <AppButton v-if="state === 'failed'" variant="secondary" @click="load">{{ REPLAY_CONTENT.retry }}</AppButton>
    </div>
    <template v-else-if="replay">
      <p class="replay-copy">{{ REPLAY_CONTENT.until(expiryDate) }}</p>
      <svg class="replay-stage" viewBox="0 0 1000 1000" preserveAspectRatio="none" role="img"
        :aria-label="REPLAY_CONTENT.imageLabel(timeText(currentMs), visibleCount)">
        <line v-for="[a, b] in links" :key="`${a}-${b}`"
          :x1="joint(a).x" :y1="joint(a).y" :x2="joint(b).x" :y2="joint(b).y"
          :class="['replay-limb', { 'replay-limb--uncertain': !visible(a) || !visible(b) }]" />
        <circle v-for="(_, index) in REPLAY_CONTENT.jointNames" :key="index" :cx="joint(index).x" :cy="joint(index).y"
          r="13" :class="['replay-joint', { 'replay-joint--uncertain': !visible(index) }]" />
      </svg>
      <p class="replay-copy">{{ REPLAY_CONTENT.legend }}</p>
      <p class="replay-summary">{{ REPLAY_CONTENT.summary(timeText(replay.durationMs), replay.frameCount, replay.lowConfidenceJoints) }}</p>
      <p v-if="reducedMotion" class="replay-copy">{{ REPLAY_CONTENT.reducedMotion }}</p>
      <div class="replay-controls">
        <AppButton variant="secondary" @click="restart">{{ REPLAY_CONTENT.restart }}</AppButton>
        <AppButton variant="secondary" @click="step(-1)">{{ REPLAY_CONTENT.previous }}</AppButton>
        <AppButton variant="secondary" @click="togglePlay">{{ playing ? REPLAY_CONTENT.pause : REPLAY_CONTENT.play }}</AppButton>
        <AppButton variant="secondary" @click="step(1)">{{ REPLAY_CONTENT.next }}</AppButton>
      </div>
      <label class="replay-seek">{{ REPLAY_CONTENT.slider }}
        <input type="range" min="0" :max="replay.durationMs" step="1" :value="currentMs"
          :aria-valuetext="timeText(currentMs)" @input="seek(Number(($event.target as HTMLInputElement).value))" />
      </label>
      <div class="replay-footer">
        <span>{{ timeText(currentMs) }} / {{ timeText(replay.durationMs) }}</span>
        <label class="replay-speed">{{ REPLAY_CONTENT.speed }}
          <select v-model.number="speed" class="sl-select" @change="pause">
            <option v-for="option in REPLAY_CONTENT.speeds" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
      </div>
      <p class="sr-only" aria-live="polite" aria-atomic="true">{{ announcedTime }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { usePortalDates } from '@/composables/usePortalDates'
import AppButton from '@/components/shared/AppButton.vue'
import { LOW_VISIBILITY, frameIndexAtTime, interpolatedFrameAtTime, type ReplayJoint } from '@/composables/sessionReplayFrames'
import { REPLAY_CONTENT } from '@/content/sessionReplay'
import { fetchSessionReplay, type SessionReplay } from '@/services/sessionReplay'

const props = defineProps<{ sessionId: string }>()
const links: Array<[number, number]> = [[0, 1], [0, 2], [2, 4], [1, 3], [3, 5], [0, 6], [1, 7], [6, 7]]
const replay = ref<SessionReplay | null>(null)
const state = ref<'loading' | 'available' | 'missing' | 'unreadable' | 'unavailable' | 'failed'>('loading')
const currentMs = ref(0)
const speed = ref(1)
const playing = ref(false)
const reducedMotion = ref(false)
const announcedTime = ref('')
let lastAnnouncedSecond = -1
let frameRequest = 0
let startedAt = 0
let startedFrom = 0
let disposed = false

const stateText = computed(() => {
  if (state.value === 'missing') return REPLAY_CONTENT.missing
  if (state.value === 'unreadable') return REPLAY_CONTENT.unreadable
  if (state.value === 'unavailable') return REPLAY_CONTENT.unavailable
  return REPLAY_CONTENT.failed
})
const { dateText } = usePortalDates('Asia/Manila')
const expiryDate = computed(() => replay.value ? dateText(replay.value.expiresAt) : '')
const currentFrame = computed(() => replay.value ? interpolatedFrameAtTime(replay.value.frames, currentMs.value) : null)
const visibleCount = computed(() => currentFrame.value?.joints.filter((point) => point.visibility >= LOW_VISIBILITY).length ?? 0)
function joint(i: number): ReplayJoint { return currentFrame.value?.joints[i] ?? { x: 0, y: 0, visibility: 0 } }
function visible(i: number) { return joint(i).visibility >= LOW_VISIBILITY }
function timeText(ms: number) { return REPLAY_CONTENT.time(ms) }
function announce(force = false) {
  const second = Math.floor(currentMs.value / 1000)
  if (force || second !== lastAnnouncedSecond) {
    announcedTime.value = timeText(currentMs.value)
    lastAnnouncedSecond = second
  }
}

async function load() {
  pause()
  replay.value = null
  state.value = 'loading'
  try {
    const result = await fetchSessionReplay(props.sessionId)
    if (disposed) return
    state.value = result.kind
    if (result.kind === 'available') {
      replay.value = result.replay
      currentMs.value = 0
      announce(true)
    }
  } catch {
    if (!disposed) state.value = 'failed'
  }
}
function pause() {
  playing.value = false
  cancelAnimationFrame(frameRequest)
}
function seek(ms: number) {
  pause()
  currentMs.value = Math.min(replay.value?.durationMs ?? 0, Math.max(0, ms))
  announce(true)
}
function restart() { seek(0) }
function step(direction: -1 | 1) {
  if (!replay.value) return
  const frames = replay.value.frames
  const index = frameIndexAtTime(frames, currentMs.value)
  const next = direction < 0
    ? Math.max(0, frames[index]!.relativeMs < currentMs.value ? index : index - 1)
    : Math.min(frames.length - 1, index + 1)
  seek(frames[next]!.relativeMs)
}
function tick(now: number) {
  if (!playing.value || !replay.value) return
  currentMs.value = Math.min(replay.value.durationMs, startedFrom + (now - startedAt) * speed.value)
  announce()
  if (currentMs.value >= replay.value.durationMs) { pause(); return }
  frameRequest = requestAnimationFrame(tick)
}
function togglePlay() {
  if (playing.value) { pause(); return }
  if (!replay.value) return
  if (currentMs.value >= replay.value.durationMs) currentMs.value = 0
  startedFrom = currentMs.value
  startedAt = performance.now()
  playing.value = true
  frameRequest = requestAnimationFrame(tick)
}

onMounted(() => {
  reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  void load()
})
onBeforeUnmount(() => { disposed = true; pause(); replay.value = null })
</script>

<style scoped>
.replay-player { display: grid; gap: var(--spacing-4); min-width: 0; }
.replay-disclosure { font-weight: 700; color: var(--text-primary); }
.replay-copy, .replay-summary { color: var(--text-secondary); font-size: var(--font-size-sm); }
.replay-stage { display: block; width: min(100%, 320px); aspect-ratio: 3 / 4; background: var(--bg-input); border: 1px solid var(--border); border-radius: var(--radius-lg); }
.replay-limb { stroke: var(--text-primary); stroke-width: 8; stroke-linecap: round; }
.replay-limb--uncertain { stroke: var(--text-secondary); stroke-dasharray: 12 12; }
.replay-joint { fill: var(--text-primary); }
.replay-joint--uncertain { fill: var(--text-secondary); opacity: .45; }
.replay-controls { display: flex; flex-wrap: wrap; gap: var(--spacing-2); }
.replay-seek { display: grid; gap: var(--spacing-2); min-width: 0; color: var(--text-primary); }
.replay-seek input { width: 100%; min-height: 44px; accent-color: var(--color-primary-solid); }
.replay-footer { display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: var(--spacing-4); color: var(--text-secondary); }
.replay-speed { display: grid; gap: var(--spacing-2); min-width: 120px; }
.replay-speed select { min-height: 44px; color: var(--text-primary); background-color: var(--bg-input); border-color: var(--border); }
.replay-player :focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
</style>
