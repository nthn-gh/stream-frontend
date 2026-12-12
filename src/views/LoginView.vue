<template>
  <div class="login-page">
    <!-- Left Panel - Brand -->
    <div class="brand-panel">
      <div class="brand-content">
        <img :src="logoMarkWhite" alt="" aria-hidden="true" class="brand-mark" />
        <h1 class="brand-title">STREAM</h1>
        <p class="brand-subtitle">Your recovery, guided by AI</p>
      </div>
    </div>
    
    <!-- Right Panel - Login Form -->
    <div class="form-panel">
      <div class="form-container">
        <div class="form-header">
          <h2 class="h1">Therapist Portal</h2>
          <p style="color: var(--text-muted); margin-top: var(--spacing-2);">Sign in to access your dashboard</p>
        </div>
        
        <form @submit.prevent="handleLogin" class="login-form">
          <AppInput
            v-model="form.email"
            type="email"
            label="Email"
            placeholder="therapist@example.com"
            :error="errors.email"
            :disabled="isLoading"
          />
          
          <AppInput
            v-model="form.password"
            :type="showPassword ? 'text' : 'password'"
            label="Password"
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
          
          <div class="form-options">
            <label class="remember-me">
              <input type="checkbox" v-model="rememberMe" />
              <span class="caption">Remember me</span>
            </label>
            <a href="#" class="forgot-link caption">Forgot Password?</a>
          </div>
          
          <AppButton
            type="submit"
            variant="primary"
            class="btn-login"
            :disabled="isLoading"
          >
            <span v-if="isLoading" class="loading-spinner"></span>
            <span v-else>Log In</span>
          </AppButton>
          
          <p v-if="errors.general" class="error-message">
            {{ errors.general }}
          </p>

          <p class="signup-link caption">
            Accounts are created by an administrator. Ask your clinic administrator for access.
          </p>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { Eye, EyeOff } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
import { useAuthStore } from '@/stores/authStore'
import AppInput from '@/components/shared/AppInput.vue'
import AppButton from '@/components/shared/AppButton.vue'
import logoMarkWhite from '@/assets/brand/stream-mark-white.png'

const router = useRouter()
const authStore = useAuthStore()

const form = reactive({
  email: '',
  password: ''
})

const errors = reactive({
  email: '',
  password: '',
  general: ''
})

const showPassword = ref(false)
const rememberMe = ref(false)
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
  } catch (error: any) {
    errors.general = error.message || 'An unexpected error occurred'
  } finally {
    isLoading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  background: var(--bg-app);
}

.brand-panel {
  display: none;
  background: var(--color-primary-solid);
  width: 50%;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-12);
}

@media (min-width: 1024px) {
  .brand-panel {
    display: flex;
  }
}

.brand-content {
  max-width: 480px;
  text-align: center;
}

.brand-mark {
  display: block;
  width: 96px;
  height: 96px;
  object-fit: contain;
  margin: 0 auto var(--spacing-8);
}

.brand-title {
  /* Spec Display Large (design/stream-portal.html .t-display-lg): 48px / 58px. */
  font-size: var(--font-size-5xl);
  line-height: 58px;
  font-weight: 700;
  color: white;
  margin-bottom: var(--spacing-4);
  letter-spacing: 0.1em;
}

.brand-subtitle {
  font-size: var(--font-size-2xl);
  color: white;
}

.form-panel {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-8);
  background: var(--bg-card);
}

.form-container {
  width: 100%;
  max-width: 440px;
}

.form-header {
  text-align: center;
  margin-bottom: var(--spacing-8);
}

.form-header .h1 {
  color: var(--text-primary);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-6);
}

.form-options {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.remember-me {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  cursor: pointer;
}

.remember-me input[type="checkbox"] {
  width: 16px;
  height: 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  cursor: pointer;
}

.remember-me span {
  color: var(--text-secondary);
}

.forgot-link {
  color: var(--text-link);
  text-decoration: none;
  font-weight: 500;
}

.forgot-link:hover {
  text-decoration: underline;
}

/* .btn-login kept, trimmed to just width/height: AppButton's native
   primary variant now provides the correct background/color/border,
   but has no full-width option, so this fills that one gap. */
.btn-login {
  width: 100%;
  height: 48px;
}

.loading-spinner {
  width: 20px;
  height: 20px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.error-message {
  color: var(--status-danger-text);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--spacing-3);
  background: var(--status-danger-bg);
  border-radius: var(--radius-md);
}

.signup-link {
  text-align: center;
  color: var(--text-secondary);
}

.password-toggle {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  padding: var(--spacing-1);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 0.15s;
}

.password-toggle:hover {
  color: var(--text-primary);
}
@media (max-width: 1180px) {
  .form-options { gap: var(--spacing-2); flex-wrap: wrap; }
  .remember-me,.forgot-link { min-height: 44px; }
  .forgot-link { display: inline-flex; align-items: center; }
  .password-toggle { min-width: 44px; min-height: 44px; }
}
</style>
