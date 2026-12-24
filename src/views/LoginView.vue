<template>
  <main class="login-page">
    <div class="scene" aria-hidden="true">
      <div class="art"><img :src="reach" alt="" width="1254" height="1254" fetchpriority="high" /></div>
    </div>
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
  --hint: #35566c;
  --text-primary: var(--ink);
  --text-muted: #485f72;
  --status-danger-text: #9c2424;
  color-scheme: light;
  min-height: 100svh;
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  padding: 48px 0;
  color: var(--ink);
  background:
    radial-gradient(ellipse 64% 65% at 78% 38%, #f8fcff 3%, #e7f8ff88 64%, transparent),
    linear-gradient(136deg, #aee5f8 19%, #d6f3ff 52%, #c9f1ec 82%, #a0ebe2);
}
.scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  z-index: -1;
  pointer-events: none;
}
.scene::before,
.scene::after {
  content: '';
  position: absolute;
  inset: 0;
}
.scene::before {
  background: url('@/assets/brand/coast.svg') bottom / 100% 91% no-repeat;
  opacity: 0.78;
}
.scene::after {
  background: url('@/assets/brand/sweep.svg') right -3vw bottom -7vh / 80% 61% no-repeat;
  mask-image: linear-gradient(90deg, transparent 46%, black 64%);
}
.art {
  width: 58%;
  height: 100%;
  max-height: 64vw;
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
}
.art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 44% 38%;
  /* Let the window light blend into the sign-in area, keeping the reaching hand clear. */
  mask-image:
    linear-gradient(90deg, black 56%, #000c 68%, transparent 98%),
    radial-gradient(ellipse 24% 38% at 76% 32%, black 50%, transparent 100%);
}
.form-container {
  width: min(34vw, 460px);
  justify-self: center;
  margin-left: 50%;
}
.brand {
  display: flex;
  align-items: center;
  gap: 11px;
  font-size: 23px;
  font-weight: 700;
  letter-spacing: 0.09em;
  margin-bottom: clamp(28px, 5vh, 54px);
}
h1 {
  font-size: clamp(36px, 3.2vw, 48px);
  line-height: 1.12;
  font-weight: 700;
  letter-spacing: -0.035em;
}
.lead {
  margin-top: 10px;
  color: var(--hint);
}
.login-form {
  display: grid;
  gap: 20px;
  margin-top: 32px;
}
.login-form :deep(.input-label) {
  font-size: 15px;
}
.login-form :deep(.input-shell) {
  padding: 0 6px 0 16px;
  gap: 12px;
  color: var(--hint);
  min-height: 56px;
  border-radius: 13px;
  border-color: #668599;
  background: linear-gradient(113deg, #ffffffbd, #ffffff61);
  backdrop-filter: blur(16px);
  box-shadow:
    inset 0 2px 0 #fffe,
    0 5px 13px #194d6a0e;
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
@media (max-aspect-ratio: 100/64) {
  .art {
    --fade: clamp(0px, 100svh - 64vw, 8vw);
    mask-image: linear-gradient(transparent, black var(--fade), black calc(100% - var(--fade)), transparent);
  }
}
@media (max-width: 1100px) {
  .art {
    width: 55%;
    max-height: 58vw;
    --fade: clamp(0px, 100svh - 58vw, 7vw);
  }
  .form-container {
    width: 39vw;
  }
}
@media (max-width: 900px) and (orientation: landscape) {
  .art {
    width: 51%;
    max-height: 54vw;
    mask-image: linear-gradient(transparent, black 12%, black 85%, transparent);
  }
  .form-container {
    width: 44vw;
  }
  h1 {
    font-size: clamp(26px, 4vw, 34px);
  }
}
@media (max-width: 519px), (orientation: portrait) {
  .login-page {
    --banner: min(69vw, 43svh);
    padding: var(--banner) 0 28px;
    align-items: start;
    background: linear-gradient(153deg, #b9eaff, #e5f7ff 52%, #daf6ef);
  }
  .scene::after {
    display: none;
  }
  .scene::before {
    background-size: 150% 46%;
    opacity: 0.58;
  }
  .art {
    width: 100%;
    height: calc(var(--banner) + 20px);
    max-height: none;
    top: 0;
    transform: none;
    mask-image: none;
  }
  .art img {
    object-position: center 34%;
    mask-image: linear-gradient(black 62%, #000b 75%, transparent 99%);
  }
  .form-container {
    width: min(calc(100% - 40px), 430px);
    margin: 0;
  }
  .brand {
    font-size: 18px;
    gap: 8px;
    margin-bottom: 18px;
  }
  .brand img {
    width: 42px;
  }
  h1 {
    font-size: clamp(29px, 8vw, 36px);
  }
  .lead {
    font-size: 15px;
  }
  .login-form {
    margin-top: 22px;
    gap: 16px;
  }
  .login-form :deep(.input-shell) {
    gap: 8px;
    min-height: 50px;
    padding-left: 12px;
  }
  .btn-login {
    height: 50px;
  }
  .account-help {
    margin-top: 18px;
  }
}
@media (max-height: 760px) {
  .login-page {
    --banner: min(60vw, 32svh);
  }
  .brand {
    margin-bottom: 16px;
  }
  .lead {
    display: none;
  }
  .login-form {
    margin-top: 16px;
    gap: 14px;
  }
}
@media (max-height: 540px) and (min-width: 520px) and (orientation: landscape) {
  .scene::after {
    display: none;
  }
  .login-page {
    padding: 8px 0 16px;
  }
  .brand {
    font-size: 17px;
    margin-bottom: 6px;
  }
  .brand img {
    width: 36px;
  }
  .login-form {
    gap: 10px;
    margin-top: 12px;
  }
  .login-form :deep(.input-shell) {
    min-height: 46px;
    padding-left: 10px;
    gap: 6px;
  }
  .btn-login {
    height: 46px;
    margin-top: 2px;
  }
  .account-help {
    margin-top: 12px;
    font-size: 13px;
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .login-form :deep(.input-shell) {
    background: white;
    border-color: #4b6478;
  }
}
</style>
