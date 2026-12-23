import { computed } from 'vue'
import { useTheme } from '@/composables/useTheme'
import { resolveToken } from '@/services/designTokens'

// Chart.js paints literal colors onto a canvas. Resolve them after the app
// applies its saved theme and again whenever the therapist switches themes.
export function useRecordChartColors() {
  const { effectiveTheme } = useTheme()
  return computed(() => {
    const dark = effectiveTheme.value === 'dark'
    return {
      text: resolveToken('--text-secondary', dark ? '#CBD5E1' : '#374151'),
      grid: resolveToken('--border', dark ? '#334155' : '#E2E8F0'),
      blue: resolveToken('--info-dark', dark ? '#3B82F6' : '#2563EB'),
      teal: resolveToken('--teal', '#14B8A6'),
    }
  })
}
