<template>
  <AppModal
    :model-value="modelValue"
    :title="created ? 'Therapist account created' : 'Invite therapist'"
    :closable="!isSubmitting && !created"
    @update:model-value="handleModelUpdate"
  >
    <!-- Step 2: the one-time password. Not closable by Esc or backdrop, so it cannot be lost by accident. -->
    <div v-if="created" class="invite-result">
      <p class="t-body invite-result__lead">
        An account was created for <strong>{{ created.email }}</strong>.
        {{
          created.verified
            ? 'It is verified, so the therapist can see patients as soon as they are assigned.'
            : 'Verification is pending. The therapist can sign in and will gain access to assigned patients after verification.'
        }}
      </p>

      <div class="invite-password">
        <label :for="passwordId" class="invite-label">Temporary password</label>
        <div class="invite-password__row">
          <input
            :id="passwordId"
            ref="passwordInput"
            class="sl-input invite-password__value"
            type="text"
            readonly
            autocomplete="off"
            spellcheck="false"
            data-autofocus
            :value="temporaryPassword"
            :aria-describedby="warningId"
            @focus="selectPassword"
          />
          <AppButton variant="secondary" @click="copyPassword">
            <AppIcon :icon="copied ? Check : Copy" />
            <span>{{ copied ? 'Copied' : 'Copy' }}</span>
          </AppButton>
        </div>
        <p class="sr-only" role="status" aria-live="polite">{{ copyStatus }}</p>
      </div>

      <div :id="warningId" class="adm-banner adm-banner--warning invite-warning">
        <span>
          <strong>This password will not be shown again.</strong> Copy it now and give it to the therapist
          privately. Ask them to change it in Settings under Security when they first sign in.
        </span>
      </div>
    </div>

    <!-- Step 1: the form -->
    <form v-else :id="formId" class="invite-form" novalidate @submit.prevent="submit">
      <p class="t-body-sm invite-form__intro">
        Create an account and profile. You’ll receive a temporary password to share privately.
      </p>

      <div class="invite-grid">
        <div class="invite-field">
          <label :for="nameId" class="invite-label">Full name <span aria-hidden="true" class="invite-required">*</span></label>
          <input
            :id="nameId"
            v-model="form.name"
            class="sl-input invite-input"
            type="text"
            required
            maxlength="120"
            autocomplete="off"
            data-autofocus
            :aria-invalid="Boolean(errors.name)"
            :aria-describedby="errors.name ? `${nameId}-error` : undefined"
          />
          <p v-if="errors.name" :id="`${nameId}-error`" class="invite-error">{{ errors.name }}</p>
        </div>

        <div class="invite-field">
          <label :for="emailId" class="invite-label">Email <span aria-hidden="true" class="invite-required">*</span></label>
          <input
            :id="emailId"
            v-model="form.email"
            class="sl-input invite-input"
            type="email"
            required
            maxlength="254"
            autocomplete="off"
            :aria-invalid="Boolean(errors.email)"
            :aria-describedby="errors.email ? `${emailId}-error` : undefined"
          />
          <p v-if="errors.email" :id="`${emailId}-error`" class="invite-error">{{ errors.email }}</p>
        </div>

        <div class="invite-field">
          <label :for="clinicId" class="invite-label">Clinic</label>
          <input :id="clinicId" v-model="form.clinic" class="sl-input invite-input" type="text" maxlength="160" autocomplete="off" />
        </div>

        <div class="invite-field">
          <label :for="licenseId" class="invite-label">Licence number</label>
          <input
            :id="licenseId"
            v-model="form.license"
            class="sl-input invite-input"
            type="text"
            maxlength="64"
            autocomplete="off"
            :aria-describedby="`${licenseId}-hint`"
          />
          <p :id="`${licenseId}-hint`" class="invite-hint">Check this number carefully. It cannot be edited here later.</p>
        </div>
      </div>

      <div class="invite-policy">
      <label class="adm-check invite-verify">
        <input v-model="form.verifyNow" type="checkbox" :aria-describedby="`${formId}-verify-hint`" />
        <span>Verify now</span>
      </label>
      <p :id="`${formId}-verify-hint`" class="invite-hint">
        Select only after checking the licence. Pending accounts cannot access patient data.
      </p>
      </div>

      <div v-if="submitError" class="adm-banner adm-banner--error invite-submit-error" role="alert">
        <span>
          {{ submitError }}
          <template v-if="orphanUserId">
            <br />
            User id to check: <code class="invite-code">{{ orphanUserId }}</code>
          </template>
        </span>
      </div>
    </form>

    <template #footer>
      <template v-if="created">
        <AppButton variant="primary" @click="close">I have saved the password</AppButton>
      </template>
      <template v-else>
        <AppButton variant="secondary" :disabled="isSubmitting" @click="close">Cancel</AppButton>
        <AppButton variant="primary" type="submit" :form="formId" :loading="isSubmitting">
          {{ isSubmitting ? 'Creating account…' : 'Create account' }}
        </AppButton>
      </template>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, useId, watch } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import { inviteTherapist, toAdminApiError } from '@/services/adminApi'
import AppButton from '@/components/shared/AppButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import AppModal from '@/components/shared/AppModal.vue'

/*
 * The temporary password returned by invite-therapist is shown ONCE, here.
 * It lives only in `temporaryPassword` below: it is never logged, never put in a store, the URL or
 * browser storage, and it is overwritten the moment the dialog closes or the component unmounts.
 */
const props = defineProps<{ modelValue: boolean }>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  /** A therapist account now exists; the parent should refresh its lists. */
  invited: []
}>()

const formId = useId()
const nameId = useId()
const emailId = useId()
const clinicId = useId()
const licenseId = useId()
const passwordId = useId()
const warningId = useId()

const form = reactive({ name: '', email: '', clinic: '', license: '', verifyNow: false })
const errors = reactive({ name: '', email: '' })
const submitError = ref('')
const orphanUserId = ref('')
const isSubmitting = ref(false)

const created = ref<{ email: string; verified: boolean } | null>(null)
const temporaryPassword = ref('')
const copied = ref(false)
const copyStatus = ref('')
const passwordInput = ref<HTMLInputElement | null>(null)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function reset() {
  temporaryPassword.value = ''
  created.value = null
  copied.value = false
  copyStatus.value = ''
  form.name = ''
  form.email = ''
  form.clinic = ''
  form.license = ''
  form.verifyNow = false
  errors.name = ''
  errors.email = ''
  submitError.value = ''
  orphanUserId.value = ''
}

function validate() {
  errors.name = form.name.trim() ? '' : 'Enter the therapist’s full name.'
  errors.email = !form.email.trim()
    ? 'Enter the therapist’s email address.'
    : EMAIL_RE.test(form.email.trim())
      ? ''
      : 'Enter a valid email address.'
  return !errors.name && !errors.email
}

async function focusFirstInvalid() {
  await nextTick()
  const id = errors.name ? nameId : errors.email ? emailId : null
  if (id) document.getElementById(id)?.focus()
}

async function submit() {
  if (isSubmitting.value) return
  submitError.value = ''
  orphanUserId.value = ''

  if (!validate()) {
    await focusFirstInvalid()
    return
  }

  isSubmitting.value = true
  try {
    const result = await inviteTherapist({
      name: form.name,
      email: form.email,
      clinic_name: form.clinic,
      license_number: form.license,
      verify_now: form.verifyNow,
    })
    temporaryPassword.value = result.temporary_password
    created.value = { email: result.email, verified: result.verified }
    emit('invited')
    await nextTick()
    passwordInput.value?.focus()
  } catch (error) {
    const apiError = toAdminApiError(error)
    if (apiError.field) {
      errors[apiError.field] = apiError.message
      await focusFirstInvalid()
    } else {
      submitError.value = apiError.message
      orphanUserId.value = apiError.orphanUserId ?? ''
    }
  } finally {
    isSubmitting.value = false
  }
}

function selectPassword() {
  passwordInput.value?.select()
}

async function copyPassword() {
  try {
    await navigator.clipboard.writeText(temporaryPassword.value)
    copied.value = true
    copyStatus.value = 'Temporary password copied to the clipboard.'
  } catch {
    // Clipboard access can be refused (permissions, insecure origin): leave the text selected instead.
    copied.value = false
    passwordInput.value?.focus()
    selectPassword()
    copyStatus.value = 'Could not copy automatically. The password is selected: press Ctrl+C or Command+C.'
  }
}

function close() {
  if (isSubmitting.value) return
  emit('update:modelValue', false)
}

function handleModelUpdate(value: boolean) {
  if (!value) close()
}

// Whenever the dialog is not open, nothing from the last invite is kept in memory.
watch(
  () => props.modelValue,
  (open) => {
    if (!open) reset()
  },
)
onBeforeUnmount(reset)
</script>

<style scoped>
.invite-result,
.invite-form {
  overflow-wrap: anywhere;
}
.invite-policy {
  margin-top: 20px;
  padding: 12px 16px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
}
.invite-form__intro,
.invite-result__lead {
  color: var(--text-secondary);
}
.invite-result__lead strong {
  color: var(--text-primary);
  font-weight: var(--weight-semibold);
}

.invite-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-4);
  margin-top: var(--spacing-4);
}
.invite-field {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  min-width: 0;
}
.invite-label {
  font-size: var(--font-size-sm);
  line-height: 24px;
  font-weight: var(--weight-medium);
  color: var(--text-primary);
}
.invite-required {
  color: var(--status-danger-text);
}
.invite-input,
.invite-password__value {
  width: 100%;
  height: 44px;
  border-radius: 11px;
  background: var(--bg-input);
  border-color: var(--border);
  color: var(--text-primary);
}
.invite-input:focus,
.invite-password__value:focus {
  background: var(--bg-card);
}
.invite-input[aria-invalid='true'] {
  border-color: var(--error);
}
.invite-error {
  font-size: 13px;
  line-height: 20px;
  color: var(--status-danger-text);
}
/* --status-danger-text is tuned for its own tinted background; on the dark card use the lighter --error. */
.dark .invite-error,
.dark .invite-required {
  color: var(--error);
}
.invite-hint {
  font-size: 13px;
  line-height: 20px;
  color: var(--text-muted);
}

.invite-verify {
  font-weight: 600;
}
.invite-submit-error {
  margin-top: var(--spacing-4);
}
.invite-code {
  font-family: 'DM Mono', monospace;
  overflow-wrap: anywhere;
  user-select: all;
}

.invite-password {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  margin-top: var(--spacing-6);
}
.invite-password__row {
  display: flex;
  gap: var(--spacing-3);
}
.invite-password__value {
  flex: 1;
  min-width: 0;
  font-family: 'DM Mono', monospace;
  letter-spacing: 0.04em;
}
.invite-password__row .app-button {
  flex: none;
  gap: var(--spacing-2);
}
.invite-warning {
  margin-top: var(--spacing-4);
}

@media (max-width: 600px) {
  .invite-grid {
    grid-template-columns: 1fr;
  }
  .invite-password__row {
    flex-direction: column;
  }
}
</style>
