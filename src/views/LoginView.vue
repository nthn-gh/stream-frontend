<template>
  <main class="login-page">
    <picture class="scene" aria-hidden="true">
      <source media="(orientation: portrait), (max-width: 519px)" :srcset="portrait" />
      <source media="(max-aspect-ratio: 5/3), (max-width: 950px)" :srcset="tablet" />
      <img :src="reach" alt="" width="1774" height="887" fetchpriority="high" />
    </picture>
    <div class="form-container">
      <svg class="stream-lines" viewBox="0 0 218 72" fill="none" aria-hidden="true" focusable="false">
        <path d="M0 28C90 27 115 98 231 14" stroke="#0a79ad" stroke-opacity=".4" />
        <path d="M0 22C90 13 130 86 226 -17" stroke="#0f897e" stroke-opacity=".48" />
        <circle cx="159" cy="31" r="3.8" fill="#1aa89b" />
        <circle cx="126" cy="56" r="3.5" fill="#0a79ad" />
      </svg>
      <div class="brand">
        <img :src="logoMark" alt="" width="53" height="48" />
        STREAM
      </div>
      <section class="login-panel" aria-labelledby="login-title">
        <h1 id="login-title">Portal sign in</h1>
        <p class="lead">For therapists and administrators</p>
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
        <p class="account-help">
          <AppIcon :icon="Info" size="sm" />
          <span>Accounts are created by an administrator. <br />Contact your clinic for sign-in help.</span>
        </p>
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
import { ArrowRight, Eye, EyeOff, Info, LockKeyhole, Mail } from 'lucide-vue-next'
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
  --ink: #102b42;
  --hint: #354f61;
  --text-primary: var(--ink);
  --text-muted: #506577;
  --status-danger-text: #962020;
  color-scheme: light;
  min-height: 100svh;
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  padding: 26px clamp(26px, 18vw - 160px, 14vw) 26px 0;
  color: var(--ink);
  background: #c7e8ec;
}
.scene {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}
.scene img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 30% 37%;
  filter: saturate(0.88);
}
/* Keep daylight on the people, with deeper contrast behind the glass. */
.scene::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, #0f40530a 30%, #103e591a 48%, #0c365e77 71%, #03294799),
    linear-gradient(0deg, #0c324336, transparent 50%);
}
.form-container {
  position: relative;
  isolation: isolate;
  justify-self: end;
  width: clamp(374px, 33vw, 478px);
  padding: 36px clamp(28px, 3vw, 42px) 32px;
  border: 1px solid #ffffffdc;
  border-radius: 21px;
  background: #eff9fd;
  box-shadow: 0 18px 60px #021a3440, inset 0 1px 0 #ffffffad;
}
@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
  .form-container {
    background: linear-gradient(135deg, #fffffff0, #eefaffcd 53%, #e8fbfac4);
    -webkit-backdrop-filter: blur(24px);
    backdrop-filter: blur(24px);
  }
}
.stream-lines {
  position: absolute;
  z-index: -1;
  inset: 0 0 auto auto;
  width: 48%;
  stroke-width: 1.25;
  border-top-right-radius: inherit;
  mask-image: linear-gradient(90deg, transparent, black 60%);
  pointer-events: none;
}
.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.1em;
  margin-bottom: 27px;
}
.brand img {
  width: 43px;
  height: auto;
}
h1 {
  font-size: clamp(30px, 2.45vw, 36px);
  line-height: 1.18;
  font-weight: 700;
  letter-spacing: -0.035em;
}
.lead {
  margin-top: 5px;
  font-size: 15px;
  line-height: 1.45;
  color: var(--hint);
}
.login-form {
  display: grid;
  gap: 18px;
  margin-top: 26px;
}
.login-form :deep(.input-label) {
  font-size: 14px;
  font-weight: 600;
}
.login-form :deep(.input-shell) {
  padding: 0 4px 0 14px;
  gap: 11px;
  color: #456478;
  min-height: 50px;
  border-radius: 10px;
  border-color: #738995;
  background: #ffffffce;
  box-shadow: inset 0 1px 0 white, 0 2px 3px #102d4405;
}
.login-form :deep(svg) {
  width: 18px;
  height: 18px;
  stroke-width: 1.85;
}
.login-form :deep(.input-control),
.login-form :deep(.icon-right) {
  padding: 0;
}
.login-form :deep(.input-control::placeholder) {
  font-size: 15px;
}
.login-form :deep(.input-shell:focus-within) {
  box-shadow: 0 0 0 3px #0a79ad33;
  border-color: #086899;
  background: white;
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
  border-radius: 8px;
}
.password-toggle:hover {
  color: #08628d;
  background: #0a79ad10;
}
.btn-login {
  height: 51px;
  margin-top: 5px;
  font-size: 16px;
  gap: 10px;
  border-radius: 10px;
  box-shadow: 0 3px 8px #0d466a22;
}
.btn-login:focus-visible,
.password-toggle:focus-visible {
  outline: 3px solid #08628d;
  outline-offset: 3px;
}
.account-help {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 23px;
  padding-top: 19px;
  border-top: 1px solid #1a465c30;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--hint);
}
.account-help :deep(svg) {
  margin-top: 3px;
  color: #305d76;
}
.error-message {
  color: var(--status-danger-text);
  font-size: 14px;
  overflow-wrap: anywhere;
}
@media (max-aspect-ratio: 5/3), (max-width: 950px) {
  .scene img {
    object-position: 38% 20%;
  }
}
@media (max-height: 690px), (max-width: 1100px) {
  .form-container {
    padding: 26px;
    border-radius: 18px;
  }
  .brand {
    font-size: 18px;
    margin-bottom: 18px;
  }
  .brand img {
    width: 38px;
  }
  .login-form {
    margin-top: 20px;
    gap: 15px;
  }
  .account-help {
    margin-top: 18px;
    padding-top: 15px;
    font-size: 13px;
  }
}
@media (max-width: 950px) {
  .login-page {
    padding-right: 2.5vw;
  }
  .form-container {
    width: 41vw;
    padding: 22px;
  }
  h1 {
    font-size: clamp(26px, 3.6vw, 31px);
  }
}
@media (max-height: 600px), (max-width: 480px) and (max-height: 733px) {
  .login-page {
    padding-block: 10px;
  }
  .form-container {
    padding: 16px 20px;
  }
  .brand {
    margin-bottom: 9px;
    font-size: 16px;
  }
  .brand img {
    width: 34px;
  }
  .lead {
    display: none;
  }
  .login-form {
    gap: 10px;
    margin-top: 14px;
  }
  .login-form :deep(.app-input) {
    gap: 4px;
  }
  .login-form :deep(.input-shell),
  .btn-login {
    min-height: 46px;
    height: 46px;
  }
  .account-help {
    margin-top: 14px;
    padding-top: 12px;
  }
}
@media (max-width: 780px) and (orientation: landscape) {
  .form-container {
    width: 42vw;
    padding: 14px;
  }
  .login-form :deep(.input-shell) {
    padding-inline: 9px 1px;
    gap: 6px;
  }
  .login-form :deep(.input-control::placeholder) {
    font-size: 13px;
  }
}
@media (max-width: 780px), (max-height: 600px) {
  .account-help br,
  .account-help :deep(svg) {
    display: none;
  }
}
@media (max-width: 620px) and (orientation: landscape) {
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
}
/* Place the form below the guided reach on the portrait artwork. */
@media (orientation: portrait), (max-width: 519px) {
  .login-page {
    padding: max(65vw, 35svh) 15px 20px;
    align-items: start;
  }
  .scene img {
    object-position: center top;
  }
  .scene::after {
    background: linear-gradient(180deg, transparent 22%, #0a35544d 43%, #06293e96);
  }
  .form-container {
    width: min(100%, 448px);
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
    padding: clamp(17px, 5.5vw, 24px);
  }
  h1 {
    font-size: 28px;
  }
  .lead {
    font-size: 14px;
  }
  .login-form :deep(.input-shell) {
    gap: 8px;
    padding-left: 11px;
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .form-container {
    background: #eff9fd;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  .login-form :deep(.input-shell) {
    background: white;
    border-color: #4b6478;
  }
}
</style>
