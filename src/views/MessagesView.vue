<template>
  <div class="messages-page" :class="{ 'thread-open': activeConversation }">
    <PageHeader title="Messages" class="messages-heading" />
    <p v-if="error || patientStore.error" class="message-error" role="alert">{{ error || patientStore.error }}</p>

    <div class="messages-shell">
      <AppCard class="messages-list">
        <div class="conversation-search">
          <div class="list-heading">
            <h2>Conversations</h2>
            <button
              class="unread-filter"
              type="button"
              :aria-pressed="unreadOnly"
              @click="unreadOnly = !unreadOnly"
            >
              <AppIcon :icon="unreadOnly ? Check : ListFilter" size="sm" />
              Unread
              <span v-if="unreadTotal">{{ unreadTotal }}</span>
            </button>
          </div>
          <label class="search-field">
            <AppIcon :icon="Search" size="sm" />
            <input
              ref="searchInput"
              v-model="search"
              type="search"
              placeholder="Search patients"
              aria-label="Search conversations by patient name"
            />
          </label>
        </div>

        <div v-if="initialLoading" class="skeletons">
          <AppSkeleton v-for="n in 3" :key="n" variant="text" height="64px" />
        </div>
        <div v-else class="conversation-scroll">
          <button
            v-for="conversation in filteredConversations"
            :key="conversation.patientId"
            type="button"
            class="conversation-row"
            :aria-pressed="conversation.patientUserId === activePatientUserId"
            :class="{ 'has-unread': conversation.unreadCount }"
            @click="selectConversation(conversation)"
          >
            <AppAvatar color="var(--bg-input)" :name="conversation.patientName" :src="conversation.avatarUrl" aria-hidden="true" />
            <span class="conversation-summary">
              <span class="conversation-meta">
                <strong>{{ conversation.patientName }}</strong>
                <time v-if="conversation.lastMessage" :datetime="conversation.lastMessage.created_at">
                  {{ formatTime(conversation.lastMessage.created_at) }}
                </time>
              </span>
              <span class="preview-row">
                <span class="conversation-preview">
                  <template v-if="conversation.lastMessage?.sender_id === myUserId">You: </template>
                  {{ conversation.lastMessage?.content || 'No messages yet' }}
                </span>
                <span v-if="conversation.unreadCount" class="unread-count">
                  {{ conversation.unreadCount }}<span class="sr-only"> unread</span>
                </span>
              </span>
            </span>
          </button>
          <div v-if="!filteredConversations.length" class="list-empty" role="status">
            <template v-if="search.trim()">No matching patients.</template>
            <template v-else-if="unreadOnly">No unread conversations.</template>
            <template v-else>No patients to message yet.</template>
            <button v-if="search.trim() || unreadOnly" type="button" @click="clearFilters">Show all conversations</button>
          </div>
        </div>
      </AppCard>

      <AppCard class="messages-thread">
        <template v-if="activeConversation">
          <div class="thread-header">
            <button ref="backButton" type="button" class="back-to-list" aria-label="Back to conversations" @click="closeThread">
              <AppIcon :icon="ArrowLeft" />
            </button>
            <AppAvatar color="var(--bg-input)" :name="activeConversation.patientName" :src="activeConversation.avatarUrl" aria-hidden="true" />
            <h2>{{ activeConversation.patientName }}</h2>
            <RouterLink class="patient-link" :to="`/patients/${activeConversation.patientId}`" aria-label="View patient">
              <span>View patient</span>
              <AppIcon :icon="UserRound" />
            </RouterLink>
          </div>

          <div class="thread-content">
            <div
              ref="threadScroll"
              class="thread-body"
              role="log"
              :aria-label="`Messages with ${activeConversation.patientName}`"
              tabindex="0"
              @scroll="trackScroll"
            >
              <template v-for="message in timeline" :key="message.id">
                <div v-if="message.dayLabel" class="day-divider">{{ message.dayLabel }}</div>
                <div class="message" :class="{ 'from-me': message.outgoing }">
                  <span class="sr-only">{{ message.outgoing ? 'You' : activeConversation.patientName }}:</span>
                  <p class="thread-bubble">{{ message.content }}</p>
                  <time :datetime="message.created_at">{{ message.clock }}</time>
                </div>
              </template>
              <p v-if="!timeline.length" class="no-messages">No messages yet. Send the first message below.</p>
            </div>
            <button v-if="awayFromEnd" type="button" class="latest" @click="scrollToLatest">
              <AppIcon :icon="ArrowDown" size="sm" /> Latest messages
            </button>
          </div>

          <form class="thread-composer" @submit.prevent="handleSend">
            <textarea
              :key="activeConversation.patientUserId"
              v-model="draft"
              rows="1"
              placeholder="Type a message…"
              aria-label="Message"
              @keydown.enter.exact="sendOnEnter"
            ></textarea>
            <AppButton class="send-btn" type="submit" aria-label="Send message" :loading="isSending" :disabled="!draft.trim()">
              <AppIcon v-if="!isSending" :icon="Send" size="sm" />
              <span class="send-label">Send</span>
            </AppButton>
          </form>
        </template>
        <div v-else class="empty-thread">
          <div class="empty-icon"><AppIcon :icon="MessagesSquare" size="lg" /></div>
          <h2>Select a conversation</h2>
          <p>Choose a patient to read messages or start a conversation.</p>
        </div>
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowDown, ArrowLeft, Check, ListFilter, MessagesSquare, Search, Send, UserRound } from 'lucide-vue-next'
import AppButton from '@/components/shared/AppButton.vue'
import AppCard from '@/components/shared/AppCard.vue'
import { storeToRefs } from 'pinia'
import { usePatientStore } from '@/stores/patientStore'
import { useMessageStore, type ConversationSummary } from '@/stores/messageStore'
import { useAuthStore } from '@/stores/authStore'
import AppAvatar from '@/components/shared/AppAvatar.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppSkeleton from '@/components/shared/AppSkeleton.vue'
import PageHeader from '@/components/shared/PageHeader.vue'

const patientStore = usePatientStore()
const messageStore = useMessageStore()
const authStore = useAuthStore()

const { patients } = storeToRefs(patientStore)
const { activePatientUserId, activeThread, isSending, error } = storeToRefs(messageStore)

const initialLoading = ref(true)
const search = ref('')
const unreadOnly = ref(false)
const searchInput = ref<HTMLInputElement | null>(null)
const backButton = ref<HTMLButtonElement | null>(null)
const awayFromEnd = ref(false)

// A draft belongs to its recipient, including when switching threads on mobile.
const drafts = ref<Record<string, string>>({})
const draft = computed({
  get: () => drafts.value[activePatientUserId.value ?? ''] ?? '',
  set: (value: string) => {
    if (activePatientUserId.value) drafts.value[activePatientUserId.value] = value
  },
})
const threadScroll = ref<HTMLElement | null>(null)
const myUserId = computed(() => authStore.user?.id ?? null)

const conversations = computed<ConversationSummary[]>(() =>
  patients.value
    .filter((patient) => patient.user_id)
    .map((patient) => {
      const patientUserId = patient.user_id as string
      const thread = messageStore.messagesByUser[patientUserId] ?? []
      return {
        patientId: patient.id,
        patientName: patient.name,
        patientUserId,
        avatarUrl: patient.avatar_url,
        lastMessage: thread.length ? thread[thread.length - 1]! : null,
        unreadCount: messageStore.unreadCountFor(patientUserId),
      }
    })
    .sort((a, b) => {
      const aTime = a.lastMessage?.created_at ? new Date(a.lastMessage.created_at).getTime() : 0
      const bTime = b.lastMessage?.created_at ? new Date(b.lastMessage.created_at).getTime() : 0
      return bTime - aTime
    }),
)

const unreadTotal = computed(() => conversations.value.reduce((count, c) => count + c.unreadCount, 0))

const filteredConversations = computed(() => {
  const query = search.value.trim().toLowerCase()
  return conversations.value.filter((c) =>
    (!unreadOnly.value || c.unreadCount > 0) && c.patientName.toLowerCase().includes(query),
  )
})

const activeConversation = computed(() => conversations.value.find((c) => c.patientUserId === activePatientUserId.value) ?? null)

function clearFilters() {
  search.value = ''
  unreadOnly.value = false
  searchInput.value?.focus()
}

function closeThread() {
  activePatientUserId.value = null
  nextTick(() => searchInput.value?.focus())
}

function selectConversation(conversation: ConversationSummary) {
  void messageStore.openThread(conversation.patientUserId)
  nextTick(() => {
    if (backButton.value?.offsetWidth) backButton.value.focus()
  })
}

function sendOnEnter(event: KeyboardEvent) {
  if (event.isComposing) return
  event.preventDefault()
  void handleSend()
}

async function handleSend() {
  if (isSending.value || !activePatientUserId.value || !draft.value.trim()) return
  const recipient = activePatientUserId.value
  const content = draft.value
  draft.value = ''
  const result = await messageStore.sendMessage(recipient, content)
  // keep what was typed when the send failed, unless they have already started a new message
  if (!result.success && !drafts.value[recipient]) drafts.value[recipient] = content
}

const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function formatTime(timestamp: string) {
  const date = new Date(timestamp)
  return date.toDateString() === new Date().toDateString() ? clock.format(date) : shortDate.format(date)
}

const timeline = computed(() => {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  let previousDay = ''
  return activeThread.value.map((message) => {
    const date = new Date(message.created_at)
    const day = date.toDateString()
    let dayLabel = ''
    if (day !== previousDay) {
      dayLabel = day === today.toDateString() ? 'Today' : day === yesterday.toDateString() ? 'Yesterday' : fullDate.format(date)
      previousDay = day
    }
    return { ...message, dayLabel, clock: clock.format(date), outgoing: message.sender_id === myUserId.value }
  })
})

function trackScroll() {
  const el = threadScroll.value
  awayFromEnd.value = !!el && el.scrollHeight - el.scrollTop - el.clientHeight > 64
}

function scrollToLatest() {
  const el = threadScroll.value
  if (el) el.scrollTop = el.scrollHeight
  awayFromEnd.value = false
}

// Realtime refreshes replace the entire array, including for read receipts.
// Keep the reading position unless the recipient changes or a new message needs to be shown.
watch([activePatientUserId, () => activeThread.value.at(-1)?.id], ([recipient], [previous]) => {
  if (recipient !== previous || !awayFromEnd.value || activeThread.value.at(-1)?.sender_id === myUserId.value) {
    nextTick(scrollToLatest)
  }
})

// A growing composer or a resized window should keep the last reply visible.
watch(threadScroll, (el, _, onCleanup) => {
  if (!el) return
  const observer = new ResizeObserver(() => {
    if (!awayFromEnd.value) scrollToLatest()
  })
  observer.observe(el)
  onCleanup(() => observer.disconnect())
})

onMounted(async () => {
  await patientStore.fetchPatients()
  await messageStore.fetchAllThreads()
  initialLoading.value = false
  messageStore.subscribeRealtime()
})

onBeforeUnmount(() => {
  messageStore.unsubscribeRealtime()
})
</script>

<style scoped>
.messages-page {
  --page-gap: var(--spacing-5);
  display: flex;
  flex-direction: column;
  gap: var(--page-gap);
  height: calc(100dvh - var(--header-height) - 2 * var(--padding-page));
  color: var(--text-primary);
}
.message-error {
  padding: 12px 16px;
  color: var(--status-danger-text);
  background: var(--status-danger-bg);
  border-radius: var(--radius-md);
  overflow-wrap: anywhere;
}
.messages-shell {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: clamp(320px, 35%, 420px) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: var(--page-gap);
}
.messages-shell .app-card {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}
h2 {
  font-size: var(--font-size-lg);
  font-weight: 700;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.list-heading, .unread-filter, .conversation-meta, .preview-row,
.thread-header, .patient-link, .thread-composer, .latest {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
}
.list-heading, .conversation-meta, .preview-row { justify-content: space-between; }
.list-heading { flex-wrap: wrap; }
.unread-filter, .patient-link, .back-to-list, .latest, .list-empty button {
  justify-content: center;
  font-size: var(--font-size-sm);
  font-weight: 600;
  min-height: 44px;
  border-radius: 10px;
  color: var(--primary-text);
}
.unread-filter:hover, .patient-link:hover, .back-to-list:hover, .conversation-row:hover {
  background: var(--bg-hover);
}
.messages-shell :is(button, a, .thread-body):focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: -2px;
}

/* Patient list */
.conversation-search {
  padding: 12px 16px 16px;
  border-bottom: 1px solid var(--border);
}
.unread-filter { gap: 6px; padding-inline: 8px; }
.unread-filter span {
  background: var(--primary-light);
  border-radius: 6px;
  min-width: 22px;
  padding: 2px 5px;
  font-size: 13px;
}
.unread-filter[aria-pressed="true"] span { background: var(--bg-card); }
.unread-filter[aria-pressed="true"] { background: var(--primary-light); }
.search-field {
  position: relative;
  display: flex;
  align-items: center;
  margin-top: 8px;
}
.search-field .app-icon {
  position: absolute;
  left: 14px;
  color: var(--text-muted);
  pointer-events: none;
}
.search-field input, .thread-composer textarea {
  width: 100%;
  min-width: 0;
  background: var(--bg-input);
  color: var(--text-primary);
  border: 1px solid var(--border);
  border-radius: 12px;
  font-size: 16px;
}
.search-field input { padding: 0 12px 0 40px; height: 44px; }
.search-field input::placeholder, .thread-composer textarea::placeholder { color: var(--text-muted); }
.search-field input:focus, .thread-composer textarea:focus {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}
.skeletons { display: grid; gap: 12px; padding: 16px; }
.conversation-scroll, .thread-body {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
/* Contain the visually hidden unread labels inside this scroll area. */
.conversation-scroll { position: relative; padding: 8px; }
.conversation-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  text-align: left;
  width: 100%;
  min-height: 76px;
  padding: 14px 12px;
  color: var(--text-primary);
  border-radius: 12px;
}
.conversation-row + .conversation-row { margin-top: 2px; }
.conversation-row[aria-pressed="true"] {
  background: color-mix(in srgb, var(--primary) 8%, var(--bg-card));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--primary) 28%, var(--border));
}
.messages-shell .sl-avatar {
  color: var(--text-secondary);
  border: 1px solid var(--border);
}
.conversation-summary { min-width: 0; }
.conversation-meta { align-items: baseline; }
.conversation-meta strong {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
time {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  flex: none;
}
.preview-row { margin-top: 5px; }
.conversation-preview {
  font-size: var(--font-size-sm);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-height: 1.45;
  overflow-wrap: anywhere;
  overflow: hidden;
  color: var(--text-muted);
}
.has-unread strong { font-weight: 700; }
.has-unread .conversation-preview { color: var(--text-primary); font-weight: 600; }
.has-unread time { color: var(--primary-text); font-weight: 600; }
.conversation-row[aria-pressed="true"] :is(.conversation-preview, time) { color: var(--text-secondary); }
.unread-count {
  flex: none;
  background: var(--primary-light);
  color: var(--primary-text);
  font-weight: 700;
  font-size: 12px;
  line-height: 22px;
  min-width: 22px;
  padding-inline: 6px;
  border-radius: 12px;
  text-align: center;
}
.list-empty, .empty-thread, .no-messages {
  padding: 24px;
  color: var(--text-secondary);
  text-align: center;
  font-size: var(--font-size-sm);
}
.list-empty { display: grid; justify-items: center; }

/* The thread scrolls between a fixed recipient header and composer. */
.thread-header {
  flex: none;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border);
}
.thread-header h2 { min-width: 0; max-height: 24dvh; overflow-y: auto; }
.patient-link { flex: none; margin-left: auto; padding-inline: 10px; }
.back-to-list { display: none; }
.thread-content {
  flex: 1;
  min-height: 0;
  position: relative;
}
.thread-body {
  height: 100%;
  padding: 20px clamp(18px, 2vw, 32px);
  background: var(--bg-app);
}
.day-divider {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 16px;
}
.day-divider:not(:first-child) { margin-top: 24px; }
.day-divider::before, .day-divider::after {
  content: '';
  height: 1px;
  background: var(--border);
  flex: 1;
}
.message {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
}
.message + .message { margin-top: 14px; }
.thread-bubble {
  max-width: min(80%, 60ch);
  padding: 12px 16px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 16px 16px 16px 4px;
  color: var(--text-primary);
  font-size: 15px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.from-me { align-items: flex-end; }
.from-me .thread-bubble {
  background: color-mix(in srgb, var(--primary) 12%, var(--bg-card));
  color: var(--text-primary);
  border-color: color-mix(in srgb, var(--primary) 20%, var(--border));
  border-radius: 16px 16px 4px;
}
.message time { margin-inline: 4px; }
.latest {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  padding-inline: 16px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-card);
}
.no-messages { margin: 0; }
.thread-composer {
  flex: none;
  align-items: flex-end;
  padding: 16px 20px;
  gap: 12px;
  border-top: 1px solid var(--border);
}
.thread-composer textarea {
  field-sizing: content;
  resize: none;
  padding: 11px 14px;
  min-height: 48px;
  max-height: clamp(72px, 16dvh, 156px);
  line-height: 24px;
}
.send-btn { flex: none; height: 48px; min-width: 48px; border-radius: 12px; }
.empty-thread { margin: auto; max-width: 380px; line-height: 1.6; }
.empty-thread h2 { margin-bottom: 6px; color: var(--text-primary); }
.empty-icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  margin: 0 auto 16px;
  border-radius: 18px;
  color: var(--primary-text);
  background: var(--primary-light);
}

@media (max-width: 859px) {
  .messages-shell { grid-template-columns: minmax(0, 1fr); }
  .thread-open .messages-list, .messages-page:not(.thread-open) .messages-thread { display: none; }
  .back-to-list { display: flex; align-items: center; flex: none; width: 44px; }
  .thread-header { padding: 12px; gap: 8px; }
}
@media (max-width: 767px) {
  .messages-page { --padding-page: var(--spacing-4); --page-gap: var(--spacing-4); }
}
@media (max-width: 560px) {
  .thread-header { padding: 10px 6px; gap: 6px; }
  .thread-header h2 { font-size: 16px; }
  .thread-header .sl-avatar { width: 36px; height: 36px; }
  .patient-link { width: 44px; }
  .patient-link span, .send-label { display: none; }
  .thread-body { padding: 16px 12px; }
  .thread-bubble { max-width: 90%; padding: 10px 13px; }
  .thread-composer { gap: 8px; padding: 12px; }
  .send-btn { width: 48px; padding: 0; }
  .conversation-row { padding-inline: 10px; gap: 10px; }
}
@media (max-width: 859px), (max-height: 560px) {
  .thread-open .messages-heading {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
@media (max-height: 560px) {
  .thread-header, .thread-composer { padding-block: 6px; }
  .messages-page { --page-gap: 8px; }
  .conversation-search { padding-block: 4px 8px; }
  .search-field { margin-top: 0; }
}
@media (max-height: 560px) and (min-width: 620px) and (max-width: 859px) {
  .conversation-search { display: flex; align-items: center; gap: 16px; }
  .search-field { flex: 1; }
}
</style>
