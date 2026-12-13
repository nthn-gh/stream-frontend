<template>
  <section class="history" aria-labelledby="history-heading">
    <div class="history-head">
      <h3 id="history-heading" class="h4">Session history</h3>
      <p class="history-copy">Newest first. Times are Philippine time. Reps come from what the phone saved at the end of the session.</p>
    </div>

    <div v-if="!rows.length" class="history-empty" data-testid="history-empty">
      No sessions recorded for this patient yet.
    </div>

    <template v-else>
      <AppTable caption="Session history, newest first" :columns="columns">
        <tr v-for="row in view.items" :key="row.id" data-testid="history-row">
          <th scope="row" class="cell-date">{{ dateTimeText(row.date) }}</th>
          <td>{{ row.exerciseName }}</td>
          <td data-testid="cell-reps">{{ repsText(row) }}</td>
          <td data-testid="cell-accuracy">
            <span>{{ accuracyText(row.accuracy) }}</span>
            <span v-if="accuracyNote(row.accuracy)" class="cell-note">{{ accuracyNote(row.accuracy) }}</span>
          </td>
          <td data-testid="cell-rom">{{ romText(row.rom) }}</td>
          <td data-testid="cell-duration">{{ durationText(row.durationSeconds) }}</td>
          <td>
            <AppBadge :variant="row.finished ? 'success' : 'neutral'">
              {{ row.finished ? 'Completed' : 'Not finished' }}
            </AppBadge>
          </td>
          <td data-testid="cell-checks">
            <div v-if="sessionCheckBadges(row.checks).length" class="check-badges">
              <AppBadge v-for="badge in sessionCheckBadges(row.checks)" :key="badge.label"
                :variant="badge.variant" :title="badge.title" :aria-label="badge.title">{{ badge.label }}</AppBadge>
            </div>
            <span v-else>—</span>
          </td>
          <td>
            <div v-if="row.finished && (replayIds.has(row.id) || videoIds.has(row.id))" class="media-actions">
              <AppButton v-if="replayIds.has(row.id)" variant="secondary" @click="$emit('openReplay', row.id)">{{ REPLAY_CONTENT.action }}</AppButton>
              <AppButton v-if="videoIds.has(row.id)" variant="secondary" @click="$emit('openReplay', row.id, 'video')">{{ REPLAY_CONTENT.videoAction }}</AppButton>
            </div>
            <span v-else class="cell-note">{{ REPLAY_CONTENT.missing }}</span>
          </td>
        </tr>
      </AppTable>

      <nav class="pager" aria-label="Session history pages">
        <p class="pager-status" role="status" data-testid="history-range">
          Showing {{ view.from + 1 }} to {{ view.to }} of {{ rows.length }}
          {{ rows.length === 1 ? 'session' : 'sessions' }}
        </p>
        <div v-if="view.pages > 1" class="pager-buttons">
          <AppButton variant="secondary" :disabled="view.page <= 1" @click="page = view.page - 1">Previous</AppButton>
          <span class="pager-page">Page {{ view.page }} of {{ view.pages }}</span>
          <AppButton variant="secondary" :disabled="view.page >= view.pages" @click="page = view.page + 1">Next</AppButton>
        </div>
      </nav>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AppBadge from '@/components/shared/AppBadge.vue'
import AppButton from '@/components/shared/AppButton.vue'
import AppTable from '@/components/shared/AppTable.vue'
import { REPLAY_CONTENT } from '@/content/sessionReplay'
import { sessionCheckBadges } from '@/composables/sessionChecks'
import {
  accuracyNote,
  accuracyText,
  dateTimeText,
  durationText,
  pageOf,
  repsText,
  romText,
  type HistoryRow,
} from '@/composables/sessionHistory'

const props = defineProps<{
  /** Newest first (buildHistoryRows sorts them). */
  rows: HistoryRow[]
  replayIds: Set<string>
  videoIds: Set<string>
}>()
defineEmits<{ openReplay: [sessionId: string, tab?: 'skeleton' | 'video'] }>()

const columns = [
  { key: 'date', label: 'Date' },
  { key: 'exercise', label: 'Exercise' },
  { key: 'reps', label: 'Reps done / prescribed' },
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'rom', label: 'ROM' },
  { key: 'duration', label: 'Duration' },
  { key: 'status', label: 'Status' },
  { key: 'checks', label: 'Checks' },
  { key: 'replay', label: REPLAY_CONTENT.column },
]

const page = ref(1)
// pageOf clamps, so a shorter list (another patient) never leaves the table on a page that no longer exists
const view = computed(() => pageOf(props.rows, page.value))
</script>

<style scoped>
.history-head {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
  margin-bottom: var(--spacing-4);
}

.history-copy,
.pager-status,
.pager-page,
.cell-note {
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}
.media-actions { display: flex; flex-wrap: wrap; gap: var(--spacing-2); }
.check-badges { display: flex; flex-wrap: wrap; gap: var(--spacing-1); min-width: 12rem; }

.cell-date {
  white-space: nowrap;
}

.cell-note {
  display: block;
  font-size: var(--font-size-xs);
}

.history-empty {
  padding: var(--spacing-4);
  border: 1px dashed var(--border);
  border-radius: 16px;
  text-align: center;
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

.pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-3);
  margin-top: var(--spacing-4);
}

.pager-buttons {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
}
</style>
