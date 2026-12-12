<template>
  <div class="page">
    <!-- Success Toast -->
    <transition name="fade">
      <div v-if="successMessage" class="success-toast">
        {{ successMessage }}
      </div>
    </transition>

    <PageHeader title="Settings" subtitle="Manage your profile and preferences" />

    <!-- Tabs -->
    <div class="settings-tabs">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        @click="activeTab = tab.key"
        class="tab-button"
        :class="{ 'tab-button--active': activeTab === tab.key }"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- Content Area -->
    <div class="settings-content">
      <!-- Profile Tab -->
      <div v-if="activeTab === 'profile'">
        <AppCard class="dash-card">
          <h3 class="h4" style="margin-bottom: var(--spacing-6)">Profile Information</h3>

          <div class="profile-layout">
            <!-- Avatar -->
            <div class="avatar-section">
              <div class="avatar-large">
                {{ initials }}
              </div>
              <AppButton
                variant="secondary"
                class="btn-ghost"
                style="margin-top: var(--spacing-3)"
                disabled
                title="Photo upload isn't available yet"
              >
                Change Photo
              </AppButton>
              <p class="caption" style="color: var(--text-muted); margin-top: var(--spacing-2); text-align: center">
                Not available yet
              </p>
            </div>

            <!-- Form Fields -->
            <div class="form-fields">
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">Full Name</label>
                  <input v-model="profileForm.name" type="text" class="form-input" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="settings-email">Email</label>
                  <input
                    id="settings-email"
                    :value="user?.email ?? ''"
                    type="email"
                    class="form-input form-input--readonly"
                    readonly
                    aria-describedby="settings-email-note"
                  />
                  <p id="settings-email-note" class="form-note">Your sign-in email cannot be changed here.</p>
                </div>
              </div>

              <div class="form-row">
                <div v-if="therapistProfile" class="form-group">
                  <label class="form-label" for="settings-license">License Number</label>
                  <input
                    id="settings-license"
                    :value="therapistProfile.license_number || 'Not on file'"
                    type="text"
                    class="form-input form-input--readonly"
                    readonly
                    aria-describedby="settings-license-note"
                  />
                  <p id="settings-license-note" class="form-note">
                    Your license number is managed by an administrator. Contact them if it needs to change.
                  </p>
                </div>
                <p v-else class="form-note">
                  Administrator accounts have no therapist profile, so there is nothing to edit here. You can
                  change your password under Security.
                </p>
              </div>

              <div class="form-actions">
                <AppButton variant="secondary" class="btn-ghost" @click="resetProfileForm">Cancel</AppButton>
                <AppButton variant="primary" :disabled="isSaving || !therapistProfile" @click="saveProfile">
                  {{ isSaving ? 'Saving...' : 'Save Changes' }}
                </AppButton>
              </div>
            </div>
          </div>
        </AppCard>
      </div>

      <!-- Security Tab -->
      <div v-if="activeTab === 'security'" class="settings-section">
        <AppCard class="dash-card">
          <h3 class="h4" style="margin-bottom: var(--spacing-4)">Change Password</h3>

          <div class="form-container">
            <div class="form-group">
              <label class="form-label">Current Password</label>
              <input v-model="securityForm.currentPassword" type="password" class="form-input" />
            </div>

            <div class="form-group">
              <label class="form-label">New Password</label>
              <input v-model="securityForm.newPassword" type="password" class="form-input" />
            </div>

            <div class="form-group">
              <label class="form-label">Confirm New Password</label>
              <input v-model="securityForm.confirmPassword" type="password" class="form-input" />
            </div>

            <div class="form-actions">
              <AppButton variant="secondary" class="btn-ghost" @click="resetSecurityForm">Cancel</AppButton>
              <AppButton variant="primary" :disabled="isSaving" @click="updatePassword">
                {{ isSaving ? 'Updating...' : 'Update Password' }}
              </AppButton>
            </div>
          </div>
        </AppCard>

        <AppCard class="dash-card">
          <h3 class="h4" style="margin-bottom: var(--spacing-2)">Two-Factor Authentication</h3>
          <p class="caption" style="color: var(--text-muted); margin-bottom: var(--spacing-4)">
            Add an extra layer of security to your account
          </p>

          <AppButton variant="secondary" class="btn-ghost" disabled title="Two-factor authentication isn't available yet">
            Enable 2FA
          </AppButton>
          <p class="caption" style="color: var(--text-muted); margin-top: var(--spacing-2)">Not available yet</p>
        </AppCard>
      </div>

      <!-- Notifications Tab -->
      <div v-if="activeTab === 'notifications'">
        <AppCard class="dash-card">
          <h3 class="h4" style="margin-bottom: var(--spacing-6)">Notification Preferences</h3>

          <div class="notification-list">
            <div class="notification-item">
              <div class="notification-info">
                <p class="h4">Patient Alerts</p>
                <p class="caption" style="color: var(--text-muted); margin-top: var(--spacing-1)">
                  Get notified when patients miss sessions or show low adherence
                </p>
              </div>
              <label class="toggle">
                <input type="checkbox" v-model="notificationForm.patientAlerts" />
                <span class="toggle-slider"></span>
              </label>
            </div>

            <div class="notification-item">
              <div class="notification-info">
                <p class="h4">Email Notifications</p>
                <p class="caption" style="color: var(--text-muted); margin-top: var(--spacing-1)">
                  Receive email updates about your practice
                </p>
              </div>
              <label class="toggle">
                <input type="checkbox" v-model="notificationForm.emailNotifications" />
                <span class="toggle-slider"></span>
              </label>
            </div>

            <div class="notification-item">
              <div class="notification-info">
                <p class="h4">Session Reminders</p>
                <p class="caption" style="color: var(--text-muted); margin-top: var(--spacing-1)">
                  Get reminders about upcoming patient sessions
                </p>
              </div>
              <label class="toggle">
                <input type="checkbox" v-model="notificationForm.sessionReminders" />
                <span class="toggle-slider"></span>
              </label>
            </div>
          </div>

          <div
            class="form-actions"
            style="
              margin-top: var(--spacing-6);
              border-top: 1px solid var(--border);
            "
          >
            <AppButton variant="primary" :disabled="isSaving" @click="saveNotifications">
              {{ isSaving ? 'Saving...' : 'Save Preferences' }}
            </AppButton>
          </div>
        </AppCard>
      </div>

      <!-- Preferences Tab -->
      <div v-if="activeTab === 'preferences'">
        <AppCard class="dash-card">
          <h3 class="h4" style="margin-bottom: var(--spacing-4)">Display Preferences</h3>

          <div class="form-container">
            <div class="form-group">
              <label class="form-label">Theme</label>
              <select v-model="preferencesForm.theme" class="sl-select">
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">Date Format</label>
              <select v-model="preferencesForm.dateFormat" class="sl-select">
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">Time Format</label>
              <select v-model="preferencesForm.timeFormat" class="sl-select">
                <option value="12h">12 Hour</option>
                <option value="24h">24 Hour</option>
              </select>
            </div>

            <div class="form-actions">
              <AppButton variant="primary" :disabled="isSaving" @click="savePreferences">
                {{ isSaving ? 'Saving...' : 'Save Preferences' }}
              </AppButton>
            </div>
          </div>
        </AppCard>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { storeToRefs } from 'pinia'
import AppCard from '@/components/shared/AppCard.vue'
import AppButton from '@/components/shared/AppButton.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { useTheme, type Theme } from '@/composables/useTheme'
import { useToast } from '@/composables/useToast'

const authStore = useAuthStore()
const { therapistProfile, user } = storeToRefs(authStore)
const { theme, setTheme } = useTheme()
const toast = useToast()

const activeTab = ref('profile')
const isSaving = ref(false)
const successMessage = ref('')

const tabs = [
  { key: 'profile', label: 'Profile' },
  { key: 'security', label: 'Security' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'preferences', label: 'Preferences' },
]

// Only the name is editable here. Email is the sign-in identity and license_number is
// admin-only in the database, so both are shown read-only straight from the store.
const profileForm = ref({
  name: therapistProfile.value?.name || '',
})

const securityForm = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const notificationForm = ref({
  patientAlerts: therapistProfile.value?.in_app_alerts ?? true,
  emailNotifications: therapistProfile.value?.email_alerts ?? true,
  sessionReminders: therapistProfile.value?.session_reminders_enabled ?? true,
})

const preferencesForm = ref({
  theme: theme.value,
  dateFormat: therapistProfile.value?.date_format || 'MM/DD/YYYY',
  timeFormat: therapistProfile.value?.time_format || '12h',
})

// Watch for theme changes and apply immediately
watch(() => preferencesForm.value.theme, (newTheme) => {
  setTheme(newTheme as Theme)
})

const initials = computed(() => {
  if (!therapistProfile.value?.name) return 'T'
  const parts = therapistProfile.value.name.split(' ')
  return parts
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
})

const showSuccess = (message: string) => {
  successMessage.value = message
  setTimeout(() => {
    successMessage.value = ''
  }, 3000)
}

const saveProfile = async () => {
  isSaving.value = true

  try {
    const result = await authStore.updateProfile({
      name: profileForm.value.name,
    })

    if (!result.success) {
      throw new Error(result.error ?? 'Unknown error')
    }

    showSuccess('Profile updated successfully!')
  } catch (error) {
    console.error('Error updating profile:', error)
    toast.error('Failed to update profile. Please try again.')
  } finally {
    isSaving.value = false
  }
}

const updatePassword = async () => {
  // Validate passwords
  if (!securityForm.value.currentPassword || !securityForm.value.newPassword) {
    toast.error('Please fill in all password fields')
    return
  }

  if (securityForm.value.newPassword !== securityForm.value.confirmPassword) {
    toast.error('New passwords do not match')
    return
  }

  if (securityForm.value.newPassword.length < 8) {
    toast.error('Password must be at least 8 characters long')
    return
  }

  isSaving.value = true

  try {
    const result = await authStore.changePassword(
      securityForm.value.currentPassword,
      securityForm.value.newPassword,
    )

    if (!result.success) {
      throw new Error(result.error ?? 'Unknown error')
    }

    // Clear form
    securityForm.value = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    }

    showSuccess('Password updated successfully!')
  } catch (error) {
    console.error('Error updating password:', error)
    toast.error('Failed to update password. Please check your current password and try again.')
  } finally {
    isSaving.value = false
  }
}

const saveNotifications = async () => {
  isSaving.value = true

  try {
    const result = await authStore.updateProfile({
      email_alerts: notificationForm.value.emailNotifications,
      in_app_alerts: notificationForm.value.patientAlerts,
      session_reminders_enabled: notificationForm.value.sessionReminders,
    })

    if (!result.success) {
      throw new Error(result.error ?? 'Unknown error')
    }

    showSuccess('Notification preferences saved!')
  } catch (error) {
    console.error('Error updating notifications:', error)
    toast.error('Failed to update notification preferences. Please try again.')
  } finally {
    isSaving.value = false
  }
}

const savePreferences = async () => {
  isSaving.value = true

  try {
    // Theme applies live via the watch above and is its own real (if
    // localStorage-only, not therapist_profiles-backed) persistence --
    // only date/time format go through the profile update here.
    const result = await authStore.updateProfile({
      date_format: preferencesForm.value.dateFormat,
      time_format: preferencesForm.value.timeFormat,
    })

    if (!result.success) {
      throw new Error(result.error ?? 'Unknown error')
    }

    showSuccess('Display preferences saved!')
  } catch (error) {
    console.error('Error updating preferences:', error)
    toast.error('Failed to update preferences. Please try again.')
  } finally {
    isSaving.value = false
  }
}

const resetProfileForm = () => {
  profileForm.value = {
    name: therapistProfile.value?.name || '',
  }
}

const resetSecurityForm = () => {
  securityForm.value = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  }
}
</script>

<style scoped>
/* AppCard hardcodes bg-white/border-slate-200/shadow-md with no
   dark-mode handling (same gap fixed in DashboardView.vue). */
.dash-card {
  background: var(--bg-card);
  border-color: var(--border);
  box-shadow: var(--shadow-card);
}

.page {
  display: flex;
  flex-direction: column;
  /* published so PageHeader can subtract the flex gap from its 32px bottom margin */
  --page-gap: var(--spacing-6);
  gap: var(--page-gap);
}

.settings-tabs {
  display: flex;
  gap: var(--spacing-2);
  border-bottom: 2px solid var(--border);
  margin-bottom: var(--spacing-4);
}

.tab-button {
  padding: var(--spacing-3) var(--spacing-4);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  margin-bottom: -2px;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
}

.tab-button:hover {
  color: var(--primary-text);
}

.tab-button--active {
  color: var(--primary-text);
  border-bottom-color: var(--primary);
}

.settings-content {
  flex: 1;
}

.settings-section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-6);
}

/* Profile Layout */
.profile-layout {
  display: flex;
  gap: var(--spacing-8);
}

.avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
}

.avatar-large {
  width: 96px;
  height: 96px;
  border-radius: var(--radius-lg);
  background: var(--primary-light);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-3xl);
  font-weight: 700;
  color: var(--primary-text);
}

.form-fields {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-5);
}

.form-container {
  max-width: 480px;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-5);
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--spacing-6);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.form-label {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--text-primary);
}

.form-input,
.form-textarea {
  height: 40px;
  padding: 0 var(--spacing-3);
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  font-family: inherit;
  outline: none;
  transition: border-color 0.15s;
}

.form-input:focus,
.form-textarea:focus {
  border-color: var(--border-focus);
}

.form-input--readonly {
  background: var(--bg-hover);
  color: var(--text-secondary);
  cursor: default;
}

.form-note {
  font-size: var(--font-size-xs);
  line-height: 16px;
  color: var(--text-muted);
}

.form-textarea {
  height: auto;
  padding: var(--spacing-3);
  resize: vertical;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--spacing-2);
  margin-top: var(--spacing-2);
}

/* .btn-primary removed: every "primary" action button in this file now
   renders through AppButton's own native primary variant. .btn-ghost
   is kept -- transparent background + var(--text-secondary) text isn't
   AppButton's native secondary look (var(--bg-card) filled,
   var(--text-primary) text), so no clean native match exists. */
.btn-ghost {
  background: none;
  border: 1px solid var(--border);
  cursor: pointer;
  height: 40px;
  padding: 0 var(--spacing-4);
  border-radius: var(--radius-md);
  font: inherit;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  font-weight: 600;
  transition:
    background 0.15s,
    border-color 0.15s;
}

.btn-ghost:hover {
  background: var(--bg-hover);
  border-color: var(--primary);
  color: var(--primary-text);
}

.btn-ghost:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Notifications */
.notification-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-5);
}

.notification-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--spacing-4);
  padding: var(--spacing-4) 0;
}

.notification-info {
  flex: 1;
}

/* Toggle Switch */
.toggle {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
  flex-shrink: 0;
}

.toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: var(--border);
  border-radius: var(--radius-full);
  transition: 0.3s;
}

.toggle-slider:before {
  position: absolute;
  content: '';
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  border-radius: 50%;
  transition: 0.3s;
}

.toggle input:checked + .toggle-slider {
  background: var(--gradient-primary);
}

.toggle input:checked + .toggle-slider:before {
  transform: translateX(20px);
}

.toggle input:focus + .toggle-slider {
  box-shadow: 0 0 0 2px var(--primary-light);
}

/* Success Toast */
.success-toast {
  position: fixed;
  top: var(--spacing-6);
  right: var(--spacing-6);
  background: var(--gradient-success);
  color: white;
  padding: var(--spacing-3) var(--spacing-5);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  font-weight: 600;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  z-index: 1000;
  animation: slideIn 0.3s ease-out;
}

@keyframes slideIn {
  from {
    transform: translateX(400px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
@media (max-width: 767px) {
  .settings-tabs { overflow-x: auto; }
  .tab-button { flex: none; min-height: 44px; white-space: nowrap; }
  .profile-layout { flex-direction: column; }
  .avatar-section { align-items: flex-start; }
  .form-row { grid-template-columns: minmax(0, 1fr); }
  .form-fields,.form-group,.settings-content { min-width: 0; }
  .form-actions { flex-wrap: wrap; }
  .form-input { min-width: 0; min-height: 44px; }
}
</style>
