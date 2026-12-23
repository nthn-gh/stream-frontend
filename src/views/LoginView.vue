<template>
  <main class="login-page">
    <div class="form-container">
      <div class="brand">
        <img :src="logoMark" alt="" width="48" height="48" />
        STREAM
      </div>
      <section class="login-panel" aria-labelledby="login-title">
        <h1 id="login-title">Therapist Portal</h1>
        <form @submit.prevent="handleLogin" class="login-form">
          <AppInput
            v-model="form.email"
            type="email"
            label="Email"
            autocomplete="username"
            placeholder="therapist@example.com"
            :error="errors.email"
            :disabled="isLoading"
          />

          <AppInput
            v-model="form.password"
            :type="showPassword ? 'text' : 'password'"
            label="Password"
            autocomplete="current-password"
            placeholder="Enter your password"
            :error="errors.password"
            :disabled="isLoading"
          >
            <template #iconRight>
              <button
                type="button"
                @click="showPassword = !showPassword"
                class="password-toggle"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
              >
                <AppIcon :icon="showPassword ? EyeOff : Eye" />
              </button>
            </template>
          </AppInput>

          <AppButton type="submit" variant="primary" class="btn-login" :disabled="isLoading">
            {{ isLoading ? 'Signing in…' : 'Log In' }}
          </AppButton>

          <p v-if="errors.general" role="alert" class="error-message">
            {{ errors.general }}
          </p>
        </form>
        <p class="account-help">
          Accounts are created by an administrator. Contact your clinic administrator for access or
          password help.
        </p>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { Eye, EyeOff } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
import { useAuthStore } from '@/stores/authStore'
import AppInput from '@/components/shared/AppInput.vue'
import AppButton from '@/components/shared/AppButton.vue'
import logoMark from '@/assets/brand/stream-mark.png'

const router = useRouter()
const authStore = useAuthStore()

const form = reactive({
  email: '',
  password: '',
})

const errors = reactive({
  email: '',
  password: '',
  general: '',
})

const showPassword = ref(false)
const isLoading = ref(false)

const validateForm = () => {
  errors.email = ''
  errors.password = ''
  errors.general = ''

  if (!form.email) {
    errors.email = 'Email is required'
    return false
  }

  if (!/\S+@\S+\.\S+/.test(form.email)) {
    errors.email = 'Please enter a valid email'
    return false
  }

  if (!form.password) {
    errors.password = 'Password is required'
    return false
  }

  if (form.password.length < 6) {
    errors.password = 'Password must be at least 6 characters'
    return false
  }

  return true
}

const handleLogin = async () => {
  if (!validateForm()) return

  isLoading.value = true

  try {
    const result = await authStore.login(form.email, form.password)

    if (result.success) {
      router.push(authStore.homeRoute)
    } else {
      errors.general = result.error || 'Login failed. Please check your credentials.'
    }
  } catch (error) {
    errors.general = (error instanceof Error && error.message) || 'An unexpected error occurred'
  } finally {
    isLoading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: var(--spacing-6) var(--spacing-4);
  background: var(--bg-app);
}
.form-container {
  width: min(100%, 440px);
}
.brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-3);
  margin-bottom: var(--spacing-6);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.1em;
}
.login-panel {
  background: var(--bg-card);
  padding: clamp(20px, 5vw, 36px);
  border: 1px solid var(--border);
  border-top: 3px solid var(--teal);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}
h1 {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.login-form {
  display: grid;
  gap: var(--spacing-5);
  margin-top: var(--spacing-6);
}
.password-toggle {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  color: var(--text-secondary);
  cursor: pointer;
}
.error-message {
  color: var(--status-danger-text);
  font-size: 14px;
}
.account-help {
  font-size: 14px;
  color: var(--text-muted);
  margin-top: var(--spacing-6);
  padding-top: var(--spacing-5);
  border-top: 1px solid var(--border);
}
</style>
