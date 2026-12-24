<template>
  <main class="login-page">
    <picture class="scene" aria-hidden="true">
      <source media="(orientation: portrait), (max-width: 519px)" :srcset="portrait" />
      <source media="(max-aspect-ratio: 5/3), (max-width: 950px)" :srcset="tablet" />
      <img :src="reach" alt="" width="1774" height="887" fetchpriority="high" />
    </picture>
    <div class="form-container">
      <div class="brand">
        <img :src="logoMark" alt="" width="53" height="48" />
        STREAM
      </div>
      <section class="login-panel" aria-labelledby="login-title">
        <h1 id="login-title">Portal sign in</h1>
        <p class="lead">For STREAM therapists and administrators.</p>
        <form @submit.prevent="handleLogin" class="login-form">
          <AppInput
            v-model="form.email"
            type="email"
            label="Email address"
            autocomplete="username"
            placeholder="name@clinic.com"
            :error="errors.email"
            :disabled="isLoading"
          >
            <template #iconLeft><AppIcon :icon="Mail" /></template>
          </AppInput>

          <AppInput
            v-model="form.password"
            :type="showPassword ? 'text' : 'password'"
            label="Password"
            autocomplete="current-password"
            placeholder="Enter your password"
            :error="errors.password"
            :disabled="isLoading"
          >
            <template #iconLeft><AppIcon :icon="LockKeyhole" /></template>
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
            {{ isLoading ? 'Signing in…' : 'Sign in' }}
            <AppIcon v-if="!isLoading" :icon="ArrowRight" />
          </AppButton>

          <p v-if="errors.general" role="alert" class="error-message">
            {{ errors.general }}
          </p>
        </form>
        <p class="account-help">Accounts are created by an administrator. Contact your clinic administrator for sign-in help.</p>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import reach from '@/assets/brand/reach.webp'
import tablet from '@/assets/brand/reach-tablet.webp'
import portrait from '@/assets/brand/reach-portrait.webp'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-vue-next'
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
  --ink: #10273e;
  --hint: #27475b;
  --text-primary: var(--ink);
  --text-muted: #40586a;
  --status-danger-text: #9c2424;
  color-scheme: light;
  min-height: 100svh;
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  padding: 28px clamp(22px, 22vw - 255px, 13vw) 28px 0;
  color: var(--ink);
  background: #c7e8ec;
}
.scene {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}
.scene img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 30% 37%;
}
.form-container {
  justify-self: end;
  width: clamp(354px, 33vw, 514px);
  padding: clamp(26px, 3vw, 48px);
  background: #eefaff;
  border: 1px solid #ffffffde;
  border-radius: 28px;
  box-shadow: inset 0 1px 0 #fff, 0 20px 64px #10273e38, 0 4px 12px #10273e12;
}
@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
  .form-container {
    background: linear-gradient(140deg, #ffffffd4, #ebfaff9e 53%, #dbf8f8bd);
    -webkit-backdrop-filter: blur(20px) saturate(115%);
    backdrop-filter: blur(20px) saturate(115%);
  }
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.09em;
  margin-bottom: 28px;
}
.brand img {
  width: 47px;
  height: auto;
}
h1 {
  font-size: clamp(31px, 2.75vw, 44px);
  line-height: 1.12;
  font-weight: 700;
  letter-spacing: -0.035em;
}
.lead {
  margin-top: 8px;
  font-size: 15px;
  color: var(--hint);
}
.login-form {
  display: grid;
  gap: 19px;
  margin-top: 28px;
}
.login-form :deep(.input-label) {
  font-size: 15px;
}
.login-form :deep(.input-shell) {
  padding: 0 6px 0 15px;
  gap: 12px;
  color: var(--hint);
  min-height: 54px;
  border-radius: 13px;
  border-color: #607e92;
  background: linear-gradient(115deg, #ffffffd6, #ffffff96);
  box-shadow: inset 0 2px 0 #fffe, 0 4px 12px #194d6a0c;
}
.login-form :deep(.input-control) {
  padding: 0;
}
.login-form :deep(.icon-right) {
  padding: 0;
}
.login-form :deep(.input-shell:focus-within) {
  outline: 3px solid #0a79ad55;
  border-color: #086899;
  background: #fffe;
}
.login-form :deep(.input-shell--error) {
  border-color: var(--status-danger-text);
}
.password-toggle {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  cursor: pointer;
  border-radius: 9px;
}
.btn-login {
  position: relative;
  font-size: 16px;
  border-radius: 13px;
  height: 54px;
  margin-top: 7px;
  box-shadow: 0 6px 14px #046b9626;
}
.btn-login :deep(svg) {
  position: absolute;
  right: 20px;
}
.account-help {
  margin: 22px auto 0;
  font-size: 14px;
  text-align: center;
  text-wrap: balance;
  color: var(--hint);
}
.error-message {
  color: var(--status-danger-text);
  font-size: 14px;
}
@media (max-aspect-ratio: 5/3), (max-width: 950px) {
  .scene img {
    object-position: 38% 20%;
  }
}
@media (max-height: 760px), (max-width: 1050px) {
  .brand {
    margin-bottom: 16px;
    font-size: 18px;
  }
  .brand img {
    width: 40px;
  }
  .login-form {
    margin-top: 19px;
    gap: 14px;
  }
  .login-form :deep(.input-shell) {
    min-height: 50px;
    gap: 8px;
    padding-left: 12px;
  }
  .btn-login {
    height: 50px;
    margin-top: 3px;
  }
  .account-help {
    margin-top: 16px;
    font-size: 13px;
  }
}
@media (max-width: 950px) {
  .login-page {
    padding-right: 2.5vw;
  }
  .form-container {
    padding: 24px;
    border-radius: 22px;
    width: 40vw;
  }
  h1 {
    font-size: clamp(26px, 3.6vw, 32px);
  }
}
@media (max-height: 590px) {
  .login-page {
    padding-block: 12px;
  }
  .form-container {
    padding: 16px 20px;
  }
  .lead {
    display: none;
  }
  .brand {
    margin-bottom: 8px;
    font-size: 16px;
  }
  .brand img {
    width: 34px;
  }
  .login-form {
    gap: 10px;
    margin-top: 12px;
  }
  .login-form :deep(.app-input) {
    gap: 4px;
  }
  .login-form :deep(.input-shell), .btn-login {
    min-height: 46px;
    height: 46px;
  }
  .account-help {
    margin-top: 12px;
  }
}
@media (min-width: 520px) and (max-width: 780px) and (orientation: landscape) {
  .form-container {
    width: 42vw;
    padding: 14px;
  }
  .login-form :deep(.input-control::placeholder) {
    font-size: 13px;
  }
  .login-form :deep(.input-shell) {
    padding-inline: 9px 1px;
    gap: 6px;
  }
}
@media (min-width: 520px) and (max-width: 620px) and (orientation: landscape) {
  .login-form :deep(.input-control::placeholder) {
    color: transparent;
  }
}
@media (max-height: 355px) and (orientation: landscape) {
  .login-page {
    padding-block: 6px;
  }
  .brand {
    margin-bottom: 4px;
  }
  .brand img {
    width: 28px;
  }
  .login-form {
    margin-top: 8px;
    gap: 6px;
  }
  .login-form :deep(.app-input) {
    gap: 2px;
  }
  .login-form :deep(.input-label) {
    font-size: 14px;
  }
}
/* The portrait painting puts the guided reach above the sign-in panel. */
@media (orientation: portrait), (max-width: 519px) {
  .login-page {
    padding: max(65vw, 35svh) 14px 20px;
    align-items: start;
  }
  .scene img {
    object-position: center top;
  }
  .form-container {
    width: min(100%, 460px);
    justify-self: center;
  }
}
@media (orientation: portrait) and (min-aspect-ratio: 4/5) and (min-width: 600px) {
  .login-page {
    padding-top: 56vw;
  }
  .scene img {
    object-position: center 14%;
  }
  .form-container {
    padding-block: 18px;
  }
  .lead {
    display: none;
  }
}
@media (max-width: 480px) {
  .form-container {
    padding: clamp(18px, 5.5vw, 26px);
  }
  h1 {
    font-size: 29px;
  }
  .lead {
    font-size: 14px;
  }
}
@media (max-width: 480px) and (max-height: 733px) {
  .lead {
    display: none;
  }
  .brand {
    margin-bottom: 10px;
  }
  .login-form {
    margin-top: 14px;
    gap: 12px;
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .form-container {
    background: #eefaff;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  .login-form :deep(.input-shell) {
    background: white;
    border-color: #4b6478;
  }
}
</style>
