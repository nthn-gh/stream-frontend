<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CirclePlay } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'

/*
 * The exercise demo (an animated GIF) as a small square. No address, a blank address or a file that
 * cannot be loaded shows a quiet placeholder instead of a broken image. When the system asks for
 * reduced motion, the first frame is drawn to a canvas and the animated image is removed.
 */
const props = withDefaults(defineProps<{ url?: string | null; name: string; size?: 'sm' | 'md' }>(), { size: 'sm' })

const failed = ref(false)
const frozen = ref(false)
const image = ref<HTMLImageElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)

const source = computed(() => props.url?.trim() || '')
const hasImage = computed(() => source.value !== '' && !failed.value)
const label = computed(() => `Demo of ${props.name}`)
const placeholderText = computed(() => (source.value === '' ? 'Demo coming soon' : 'Demo not available right now'))

watch(source, () => {
  failed.value = false
  frozen.value = false
})

function freezeFirstFrame() {
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const element = image.value
  const target = canvas.value
  const context = target?.getContext('2d')
  if (!element || !target || !context) return
  target.width = element.naturalWidth
  target.height = element.naturalHeight
  context.drawImage(element, 0, 0)
  frozen.value = true
}
</script>

<template>
  <div class="demo-thumb" :class="`demo-thumb--${size}`" data-testid="exercise-demo-thumb">
    <template v-if="hasImage">
      <img
        v-if="!frozen"
        ref="image"
        class="demo-thumb__media"
        :src="source"
        :alt="label"
        loading="lazy"
        decoding="async"
        @load="freezeFirstFrame"
        @error="failed = true"
      />
      <canvas v-show="frozen" ref="canvas" class="demo-thumb__media" role="img" :aria-label="label" />
    </template>
    <div v-else class="demo-thumb__placeholder" role="img" :aria-label="placeholderText">
      <AppIcon :icon="CirclePlay" :size="size === 'md' ? 'lg' : 'md'" />
      <span v-if="size === 'md'" class="demo-thumb__text">{{ placeholderText }}</span>
    </div>
  </div>
</template>

<style scoped>
.demo-thumb {
  flex: none;
  aspect-ratio: 1;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-hover);
}

.demo-thumb--sm {
  width: 64px;
}

.demo-thumb--md {
  width: min(100%, 160px);
}

.demo-thumb__media {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.demo-thumb__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-2);
  width: 100%;
  height: 100%;
  padding: var(--spacing-2);
  color: var(--text-secondary);
  text-align: center;
}

.demo-thumb__text {
  font-size: var(--font-size-sm);
}
</style>
