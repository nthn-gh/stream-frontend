<template>
  <main class="login-page">
    <div class="scene" aria-hidden="true">
      <div class="artwork">
        <picture>
          <source media="(orientation: portrait), (max-width: 519px)" :srcset="portrait" />
          <source media="(max-aspect-ratio: 5/3), (max-width: 950px)" :srcset="tablet" />
          <img :src="reach" alt="" width="1774" height="887" fetchpriority="high" />
        </picture>
        <svg class="reach-guide" viewBox="0 0 840 420" fill="none">
          <path d="M182 249 L279 236 L381 174" stroke="white" stroke-opacity=".9" />
          <g
            v-for="point in ['182 249', '279 236', '381 174']"
            :key="point"
            :transform="`translate(${point})`"
          >
            <circle r="6.5" fill="#0A9C9A" fill-opacity=".75" stroke="white" stroke-width=".9" />
            <circle r="3" fill="white" />
          </g>
        </svg>
      </div>
    </div>
    <div class="caption">
      <p>Stroke rehabilitation,<br /><span>closer to home.</span></p>
      <svg viewBox="0 0 800 190" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <path
          v-for="line in 14"
          :key="line"
          :d="`M-10 ${100 + line * 6} C260 ${255 - line * 4} 425 ${50 + line * 14} 810 ${8 + line * 5}`"
        />
      </svg>
    </div>
    <div class="form-container">
      <div class="login-content">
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
          <details class="account-help">
            <summary>
              <AppIcon :icon="CircleHelp" />
              <span>
                Need help signing in?
                <small>Accounts are created by an administrator.</small>
              </span>
              <AppIcon :icon="ChevronDown" size="sm" />
            </summary>
            <p>Contact your clinic administrator to request access or get help with your password.</p>
          </details>
        </section>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import reach from '@/assets/brand/reach.webp'
import tablet from '@/assets/brand/reach-tablet.webp'
import portrait from '@/assets/brand/reach-portrait.webp'
import { ArrowRight, ChevronDown, CircleHelp, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-vue-next'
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
  --text-primary: #0e2d45;
  --text-muted: #587085;
  --status-danger-text: #a02129;
  color-scheme: light;
  min-height: 100svh;
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: 57% 43%;
  color: var(--text-primary);
  background: #c7e8ec;
}
.scene {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
  container-type: size;
}
.artwork {
  height: 100%;
}
.reach-guide {
  display: none;
}
.scene img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 45% 31%;
}
/* Scale the guide and illustration together, using the selected asset's aspect ratio. */
@supports (width: 1cqh) {
  .artwork {
    position: absolute;
    width: max(100%, 200cqh);
    height: auto;
    top: 31%;
    left: 45%;
    transform: translate(-45%, -31%);
  }
  .scene img {
    height: auto;
  }
  .reach-guide {
    position: absolute;
    inset: 0 auto auto 0;
    display: block;
    width: 100%;
    max-width: none;
    filter: drop-shadow(0 1px 1.5px #06435e99);
  }
  @media (max-aspect-ratio: 5/3), (max-width: 950px) {
    .artwork {
      width: max(100%, 133.334cqh);
    }
  }
  @media (orientation: portrait), (max-width: 519px) {
    .artwork {
      width: max(100%, 52.782cqh);
      top: 0;
      left: 50%;
      transform: translateX(-50%);
    }
    /* Portrait artwork is cropped to the left 62.5% of the original. */
    .reach-guide {
      width: 160%;
    }
  }
}
.scene::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #063e5e0a 30%, #05325126 54%, #052d4add 85%, #052843);
}
.caption {
  position: relative;
  align-self: end;
  overflow: hidden;
  padding: 5vw 5vw clamp(60px, 10svh, 130px);
  color: white;
  font-size: clamp(32px, 3.5vw, 64px);
  line-height: 1.12;
  font-weight: 600;
  letter-spacing: -0.028em;
}
.caption span {
  color: #a4f3e9;
}
.caption svg {
  position: absolute;
  inset: auto 0 0;
  width: 100%;
  height: 53%;
  stroke: #78e0e6;
  opacity: 0.42;
  stroke-width: 0.85;
}
.form-container {
  display: grid;
  place-items: center;
  grid-template-columns: minmax(0, 1fr);
  padding: 40px 4vw;
  background: #f5fafc;
  border-left: 1px solid white;
}
@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
  .form-container {
    background: linear-gradient(155deg, #f0fbffde, #ffffffed 59%, #daf7f8da);
    -webkit-backdrop-filter: blur(28px) saturate(95%);
    backdrop-filter: blur(28px) saturate(95%);
  }
}
.login-content {
  width: min(100%, 420px);
  min-width: 0;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.11em;
  margin-bottom: clamp(36px, 6svh, 70px);
}
.brand img {
  width: 48px;
  height: auto;
}
h1 {
  font-size: clamp(34px, 3vw, 44px);
  line-height: 1.14;
  font-weight: 700;
  letter-spacing: -0.045em;
}
.lead {
  margin-top: 10px;
  font-size: 16px;
  line-height: 1.5;
  color: #405e73;
}
.login-form {
  display: grid;
  gap: 22px;
  margin-top: 33px;
}
.login-form :deep(.input-label) {
  font-size: 15px;
}
.login-form :deep(.input-shell) {
  padding: 0 5px 0 16px;
  gap: 12px;
  color: #506f82;
  min-height: 54px;
  border-radius: 11px;
  border-color: #788fa0;
  background: #ffffffed;
  box-shadow: 0 2px 3px #0f365508;
}
.login-form :deep(.input-control),
.login-form :deep(.icon-right) {
  padding: 0;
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
  min-height: 54px;
  margin-top: 7px;
  font-size: 16px;
  gap: 12px;
  border-radius: 11px;
  box-shadow: 0 4px 10px #0649671c;
}
.btn-login:focus-visible,
.password-toggle:focus-visible,
summary:focus-visible {
  outline: 3px solid #08628d;
  outline-offset: 3px;
}
.account-help {
  margin-top: 32px;
  border-top: 1px solid #c4d6e1;
  padding-top: 12px;
  color: #405e73;
  font-size: 14px;
}
summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  color: #175472;
  font-weight: 600;
  cursor: pointer;
  list-style: none;
}
summary small {
  display: block;
  margin-top: 2px;
  font-size: 13px;
  font-weight: 400;
  color: #405e73;
}
summary::-webkit-details-marker {
  display: none;
}
summary:hover {
  color: #08628d;
}
summary :deep(svg:last-child) {
  margin-left: auto;
}
details[open] summary :deep(svg:last-child) {
  transform: rotate(180deg);
}
.account-help p {
  padding: 8px 12px 8px 30px;
}
.error-message {
  color: var(--status-danger-text);
  font-size: 14px;
  overflow-wrap: anywhere;
}
@media (max-width: 1100px), (max-height: 710px) {
  .form-container {
    padding: 22px 3vw;
  }
  .brand {
    margin-bottom: 25px;
    font-size: 19px;
  }
  .brand img {
    width: 40px;
  }
  .lead {
    font-size: 15px;
  }
  .login-form {
    gap: 16px;
    margin-top: 24px;
  }
  .login-form :deep(.input-shell),
  .btn-login {
    min-height: 50px;
  }
  .account-help {
    margin-top: 22px;
    padding-top: 8px;
  }
}
@media (max-width: 860px), (max-height: 600px) {
  .form-container {
    padding: 16px 2.8vw;
  }
  .brand {
    margin-bottom: 16px;
    font-size: 17px;
  }
  .brand img {
    width: 35px;
  }
  h1 {
    font-size: 29px;
  }
  .lead {
    margin-top: 5px;
    font-size: 14px;
  }
  .login-form {
    gap: 12px;
    margin-top: 18px;
  }
  .login-form :deep(.app-input) {
    gap: 5px;
  }
  .login-form :deep(.input-shell) {
    gap: 9px;
    padding-inline: 11px 2px;
  }
  .login-form :deep(.input-control::placeholder) {
    font-size: 14px;
  }
  .login-form :deep(.input-label) {
    font-size: 14px;
  }
  .btn-login {
    margin-top: 3px;
  }
  .account-help {
    margin-top: 18px;
    padding-top: 4px;
  }
}
@media (max-height: 495px) and (orientation: landscape), (max-width: 690px) and (orientation: landscape) {
  .caption,
  .lead {
    display: none;
  }
  .form-container {
    grid-column: 2;
    padding: 10px 2vw;
  }
  .brand {
    margin-bottom: 7px;
  }
  .brand img {
    width: 30px;
  }
  h1 {
    font-size: 25px;
  }
  .login-form {
    gap: 8px;
    margin-top: 10px;
  }
  .login-form :deep(.app-input) {
    gap: 3px;
  }
  .login-form :deep(.input-shell),
  .btn-login {
    min-height: 46px;
  }
  .account-help {
    margin-top: 12px;
    padding-top: 0;
  }
}
@media (max-width: 670px) and (orientation: landscape) {
  .login-form :deep(.input-shell > svg) {
    display: none;
  }
}
/* Keep the reach and the therapist's supporting hand above the glass. */
@media (orientation: portrait), (max-width: 519px) {
  .login-page {
    display: flex;
    flex-direction: column;
    padding-top: max(62vw, 36svh);
  }
  .scene {
    height: 100svh;
  }
  .scene img {
    object-position: center top;
  }
  .scene::after,
  .caption {
    display: none;
  }
  .form-container {
    border-left: 0;
    border-top: 1px solid white;
    border-radius: 28px 28px 0 0;
    flex: 1;
    padding: 28px 6vw;
  }
}
@media (max-width: 480px) and (max-height: 750px), (orientation: portrait) and (min-aspect-ratio: 4/5) {
  .form-container {
    padding-block: 16px;
  }
  .brand {
    margin-bottom: 10px;
  }
  .lead {
    display: none;
  }
  .account-help {
    margin-top: 12px;
  }
}
@media (orientation: portrait) and (min-aspect-ratio: 4/5) {
  .login-page {
    padding-top: 47vw;
  }
  .artwork {
    top: -13vw;
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .form-container {
    background: #f5fafc;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  .login-form :deep(.input-shell) {
    background: white;
    border-color: #4b6478;
  }
}
</style>
