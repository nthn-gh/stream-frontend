<template>
  <div class="page">
    <PageHeader title="Messages" />

    <p v-if="error" class="t-body-sm" style="color: var(--color-error-text); margin-bottom: var(--spacing-4)">{{ error }}</p>

    <div class="sl-card messages-shell" :class="{ 'thread-open': activeConversation }">
      <div class="messages-list">
        <div class="conversation-search">
          <h2>Conversations</h2>
          <div class="input-icon-wrap">
            <AppIcon :icon="Search" size="sm" style="color: var(--text-muted)" />
            <input v-model="search" class="sl-input" style="height: 40px" placeholder="Search patients" aria-label="Search patients" />
          </div>
        </div>
        <div v-if="isLoading" style="padding: 0 var(--spacing-4); display: flex; flex-direction: column; gap: 12px">
          <AppSkeleton variant="text" height="48px" />
          <AppSkeleton variant="text" height="48px" />
          <AppSkeleton variant="text" height="48px" />
        </div>
        <div v-else style="overflow-y: auto; flex: 1">
          <button
            v-for="conversation in filteredConversations"
            :key="conversation.patientId"
            type="button"
            class="conversation-row"
            :aria-pressed="conversation.patientUserId === activePatientUserId"
            :class="{ 'is-active': conversation.patientUserId === activePatientUserId }"
            @click="selectConversation(conversation)"
          >
            <AppAvatar :name="conversation.patientName" :src="conversation.avatarUrl" size="sm" />
            <div style="flex: 1; min-width: 0; text-align: left">
              <div style="display: flex; justify-content: space-between; gap: 8px">
                <strong class="t-body-sm conversation-name" :title="conversation.patientName">{{ conversation.patientName }}</strong>
                <span class="t-caption" style="flex-shrink: 0">{{ formatTime(conversation.lastMessage?.created_at) }}</span>
              </div>
              <div class="t-caption conversation-preview">{{ conversation.lastMessage?.content || 'No messages yet' }}</div>
            </div>
            <span v-if="conversation.unreadCount" class="sl-badge sl-badge-info" style="flex-shrink: 0">{{ conversation.unreadCount }}<span class="sr-only"> unread</span></span>
          </button>
          <p v-if="!filteredConversations.length" class="t-body-sm text-secondary" style="padding: var(--spacing-4)">
            {{ search ? 'No matching patients.' : 'No patients to message yet.' }}
          </p>
        </div>
      </div>

      <div class="messages-thread">
        <template v-if="activeConversation">
          <div class="thread-header">
            <button type="button" class="back-to-list" aria-label="Back to conversations" @click="closeThread">
              <AppIcon :icon="ArrowLeft" />
            </button>
            <AppAvatar :name="activeConversation.patientName" :src="activeConversation.avatarUrl" size="sm" />
            <strong class="t-body-md thread-name" :title="activeConversation.patientName">{{ activeConversation.patientName }}</strong>
          </div>
          <div ref="threadScroll" class="thread-body">
            <div
              v-for="message in activeThread"
              :key="message.id"
              class="thread-bubble"
              :class="message.sender_id === myUserId ? 'from-me' : 'from-them'"
            >
              <p class="t-body-sm">{{ message.content }}</p>
            </div>
            <p v-if="!activeThread.length" class="t-body-sm text-secondary" style="text-align: center; padding: var(--spacing-6)">
              No messages yet.
            </p>
          </div>
          <form class="thread-composer" @submit.prevent="handleSend">
            <input v-model="draft" class="sl-input" placeholder="Type a message…" aria-label="Message" />
            <button type="submit" class="send-btn" aria-label="Send message" :disabled="isSending || !draft.trim()">
              <AppIcon :icon="Send" size="lg" />
            </button>
          </form>
        </template>
        <div v-else class="sl-empty-state" style="margin: auto">
          <MessageSquare :size="40" aria-hidden="true" style="margin-bottom: var(--spacing-4)" />
          <p class="t-body-md">Select a patient to start messaging.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { ArrowLeft, Search, Send, MessageSquare } from 'lucide-vue-next'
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
const { activePatientUserId, activeThread, isLoading, isSending, error } = storeToRefs(messageStore)

const search = ref('')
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

const filteredConversations = computed(() => {
  if (!search.value.trim()) return conversations.value
  const q = search.value.trim().toLowerCase()
  return conversations.value.filter((c) => c.patientName.toLowerCase().includes(q))
})

const activeConversation = computed(() => conversations.value.find((c) => c.patientUserId === activePatientUserId.value) ?? null)

function closeThread() {
  activePatientUserId.value = null
  nextTick(() => document.querySelector<HTMLInputElement>('.conversation-search input')?.focus())
}

async function selectConversation(conversation: ConversationSummary) {
  await messageStore.openThread(conversation.patientUserId)
  if (window.matchMedia('(max-width: 767px)').matches) {
    await nextTick()
    document.querySelector<HTMLButtonElement>('.back-to-list')?.focus()
  }
}

async function handleSend() {
  if (!activePatientUserId.value || !draft.value.trim()) return
  const recipient = activePatientUserId.value
  const content = draft.value
  draft.value = ''
  const result = await messageStore.sendMessage(recipient, content)
  // keep what was typed when the send failed, unless they have already started a new message
  if (!result.success && !drafts.value[recipient]) drafts.value[recipient] = content
}

function formatTime(timestamp?: string | null) {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

watch(activeThread, () => {
  nextTick(() => {
    if (threadScroll.value) threadScroll.value.scrollTop = threadScroll.value.scrollHeight
  })
})

onMounted(async () => {
  await patientStore.fetchPatients()
  await messageStore.fetchAllThreads()
  messageStore.subscribeRealtime()
})

onBeforeUnmount(() => {
  messageStore.unsubscribeRealtime()
})
</script>

<style scoped>
.input-icon-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.input-icon-wrap svg {
  position: absolute;
  left: 14px;
}
.input-icon-wrap .sl-input {
  padding-left: 40px;
}
.messages-shell {
  padding: 0;
  display: grid;
  grid-template-columns: clamp(220px, 40%, 320px) minmax(0, 1fr);
  overflow: hidden;
  height: max(510px, calc(100dvh - var(--header-height) - 2 * var(--padding-page) - 68px));
  background: var(--bg-card);
  border-color: var(--border);
  box-shadow: var(--shadow-card);
  color: var(--text-primary);
}
.messages-shell .t-caption {
  color: var(--text-muted);
}
/* .sl-input is a light-only spec class; keep the two inputs on the themed input surface. */
.messages-shell .sl-input {
  background: var(--bg-input);
  color: var(--text-primary);
  border-color: var(--border);
}
.messages-shell .sl-input::placeholder {
  color: var(--text-muted);
}
.messages-shell .sl-input:focus {
  border-color: var(--border-focus);
}
.messages-list {
  border-right: 1px solid var(--border);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.conversation-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: var(--spacing-3) var(--spacing-4);
  border: none;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text-primary);
  font-family: inherit;
  cursor: pointer;
  text-align: left;
}
.conversation-row:hover {
  background: var(--bg-hover);
}
.conversation-row.is-active {
  background: var(--primary-light);
  box-shadow: inset 3px 0 var(--teal);
}
.conversation-name,
.thread-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.conversation-preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 2px;
}
.messages-thread {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.thread-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: var(--spacing-4) var(--spacing-5);
  border-bottom: 1px solid var(--border);
}
.thread-body {
  flex: 1;
  padding: var(--spacing-5);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
}
.thread-bubble {
  max-width: 70%;
  overflow-wrap: anywhere;
  padding: 12px 16px;
  border-radius: var(--radius-lg);
}
.thread-bubble.from-them {
  background: var(--bg-hover);
  color: var(--text-primary);
  border-radius: var(--radius-lg) var(--radius-lg) var(--radius-lg) 4px;
  align-self: flex-start;
}
.thread-bubble.from-me {
  background: var(--color-primary-solid);
  color: #fff;
  border-radius: var(--radius-lg) var(--radius-lg) 4px var(--radius-lg);
  align-self: flex-end;
}
.thread-composer {
  display: flex;
  gap: 12px;
  padding: var(--spacing-4) var(--spacing-5);
  border-top: 1px solid var(--border);
}
@media (max-width: 767px) {
  .messages-shell { height: max(340px, calc(100dvh - 158px)); grid-template-columns: minmax(0, 1fr);grid-template-rows:minmax(0,1fr) }
  .thread-open .messages-list, .messages-shell:not(.thread-open) .messages-thread{display:none}
  .thread-header .back-to-list{display:grid;place-items:center;width:44px;height:44px;flex:none;cursor:pointer;color:var(--primary-text)}
  .messages-thread .thread-header{padding:8px;gap:8px}
  .messages-list { border-right:none }
  .messages-thread { min-height: 0; }
  .thread-composer { padding: var(--spacing-4); }
  .thread-composer .sl-input { min-width: 0; }
  .thread-bubble { max-width: 90%; overflow-wrap: anywhere; }
}
/* Icon-only send control: a flex box so the icon is centred, 48px to match the input beside it
   (and clear the 44px touch target). The old markup used .sl-btn-icon without .sl-btn, so it
   stayed display:block and the icon sat against the left edge. */
.send-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  padding: 0;
  border: none;
  border-radius: var(--radius-lg);
  background: var(--color-primary-solid);
  color: #fff;
  cursor: pointer;
  transition: background-color 0.15s ease, opacity 0.15s ease;
}
.send-btn:hover:not(:disabled) {
  background: var(--color-primary-hover);
}
.send-btn:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}
.send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.back-to-list{display:none}
.conversation-search{display:grid;gap:12px;padding:16px;border-bottom:1px solid var(--border)}
.conversation-search h2{font-weight:650}
.conversation-search .sl-input{min-height:44px}
.messages-thread{background:color-mix(in srgb,var(--primary-light) 23%,var(--bg-card))}
.thread-header,.thread-composer{background:var(--bg-card)}
.messages-thread .sl-empty-state{color:var(--text-secondary);text-align:center;padding:16px}
.messages-thread .sl-empty-state svg{color:var(--primary-text)}
</style>
