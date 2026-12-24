import { errorMessage } from '@/services/errorMessage'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { supabase, verifyCurrentPassword } from '@/services/supabase'
import { reportStartupProgress } from '@/startup/startupProgress'
import type { TherapistProfile, TherapistProfileUpdate, User } from '@/types'

// The therapist_profiles columns a therapist may update on their own row (the database grants
// UPDATE on exactly these plus updated_at). license_number, is_active and verification_* are
// admin-only: sending any of them makes the whole update fail with 42501.
const PROFILE_UPDATE_COLUMNS = [
  'avatar_url',
  'clinic_name',
  'date_format',
  'email_alerts',
  'in_app_alerts',
  'name',
  'session_reminders_enabled',
  'time_format',
  'weekly_summary',
] as const

type AllowedProfileUpdates = Pick<TherapistProfileUpdate, (typeof PROFILE_UPDATE_COLUMNS)[number]>

/** Copies only the allowed columns, so a stray key from a caller can never reach the database. */
function pickAllowedProfileUpdates(updates: AllowedProfileUpdates): AllowedProfileUpdates {
  const allowed: Record<string, unknown> = {}
  const source: Record<string, unknown> = updates
  for (const column of PROFILE_UPDATE_COLUMNS) {
    if (source[column] !== undefined) allowed[column] = source[column]
  }
  return allowed as AllowedProfileUpdates
}

/**
 * What the signed-in therapist is allowed to do, read from their own therapist_profiles row.
 * The database enforces this (a therapist who is not verified and active sees no patient data);
 * the portal only uses it to explain the situation instead of showing empty pages.
 */
export type TherapistAccess = 'active' | 'pending' | 'rejected' | 'deactivated'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const therapistProfile = ref<TherapistProfile | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  const isAuthenticated = computed(() => Boolean(user.value))
  const isTherapist = computed(() => user.value?.role === 'therapist')
  const isAdmin = computed(() => user.value?.role === 'admin')

  const therapistAccess = computed<TherapistAccess>(() => {
    const profile = therapistProfile.value
    // Admins have no therapist profile and are not subject to verification.
    if (!profile) return 'active'
    if (profile.is_active === false) return 'deactivated'
    if (profile.verification_status === 'verified') return 'active'
    return profile.verification_status === 'rejected' ? 'rejected' : 'pending'
  })

  /** Where this account lands after signing in. */
  const homeRoute = computed(() => (isAdmin.value ? '/admin' : '/dashboard'))

  function clearState() {
    user.value = null
    therapistProfile.value = null
  }

  async function loadTherapistUser(userId: string) {
    const { data, error: userError } = await supabase.from('users').select('*').eq('id', userId).maybeSingle()

    if (userError) {
      throw userError
    }

    if (!data) {
      throw new Error('No matching record was found in public.users for this account.')
    }

    if (data.role !== 'therapist' && data.role !== 'admin') {
      throw new Error('Access denied. Therapist or admin account required.')
    }

    return data as User
  }

  async function loadTherapistProfile(userId: string) {
    const { data, error: profileError } = await supabase
      .from('therapist_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()

    if (profileError) {
      throw profileError
    }

    if (!data) {
      throw new Error('Therapist profile not found in public.therapist_profiles.')
    }

    return data as TherapistProfile
  }

  async function hydrateTherapistSession(userId: string) {
    const userData = await loadTherapistUser(userId)
    user.value = userData
    reportStartupProgress(65)

    if (userData.role === 'therapist') {
      // A pending, rejected or deactivated therapist still signs in: the database returns no
      // patient data for them, and the router sends them to /account-status (see therapistAccess).
      therapistProfile.value = await loadTherapistProfile(userId)
    } else {
      therapistProfile.value = null
    }
    reportStartupProgress(90)

    return { user: userData, profile: therapistProfile.value }
  }

  async function login(email: string, password: string) {
    isLoading.value = true
    error.value = null

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (authError) {
        throw authError
      }

      if (!authData.user) {
        throw new Error('Login failed. No auth user was returned.')
      }

      await hydrateTherapistSession(authData.user.id)

      return { success: true as const }
    } catch (err) {
      clearState()
      error.value = errorMessage(err, 'Login failed')
      return { success: false as const, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function logout() {
    isLoading.value = true

    try {
      await supabase.auth.signOut()
    } finally {
      clearState()
      isLoading.value = false
    }
  }

  async function fetchProfile() {
    if (!user.value) {
      return null
    }

    isLoading.value = true

    try {
      therapistProfile.value = await loadTherapistProfile(user.value.id)
      return therapistProfile.value
    } catch (err) {
      error.value = errorMessage(err, 'Unable to load therapist profile')
      return null
    } finally {
      isLoading.value = false
    }
  }

  async function updateProfile(updates: AllowedProfileUpdates) {
    if (!therapistProfile.value || !user.value) {
      return { success: false as const, error: 'Therapist profile is not loaded.' }
    }

    isLoading.value = true
    error.value = null

    try {
      const payload: AllowedProfileUpdates & { updated_at: string } = {
        ...pickAllowedProfileUpdates(updates),
        updated_at: new Date().toISOString(),
      }

      // Profile first: if it is refused, users.full_name is left alone and the two names stay in step.
      const { data, error: updateError } = await supabase
        .from('therapist_profiles')
        .update(payload)
        .eq('id', therapistProfile.value.id)
        .select('*')
        .single()

      if (updateError) {
        throw updateError
      }

      // users.full_name is the only client-writable column of public.users.
      if (payload.name !== undefined && payload.name !== user.value.full_name) {
        const { error: userUpdateError } = await supabase
          .from('users')
          .update({ full_name: payload.name })
          .eq('id', user.value.id)
          .select('id')
          .single()

        if (userUpdateError) {
          throw userUpdateError
        }
      }

      therapistProfile.value = data as TherapistProfile
      user.value = {
        ...user.value,
        full_name: therapistProfile.value.name,
      }
      return { success: true as const, data: therapistProfile.value }
    } catch (err) {
      error.value = errorMessage(err, 'Unable to update therapist profile')
      return { success: false as const, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    isLoading.value = true
    error.value = null

    try {
      const account = user.value
      if (!account?.email || !currentPassword ||
          !await verifyCurrentPassword(account.email, currentPassword, account.id)) {
        throw new Error('Unable to verify your current password.')
      }
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || data.session?.user.id !== account.id || user.value?.id !== account.id) {
        throw new Error('Your session changed. Sign in again.')
      }
      const { error: passwordError } = await supabase.auth.updateUser({
        current_password: currentPassword,
        password: newPassword,
      })

      if (passwordError) {
        throw passwordError
      }

      return { success: true as const }
    } catch (err) {
      error.value = errorMessage(err, 'Unable to update password')
      return { success: false as const, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function checkAuth() {
    isLoading.value = true
    error.value = null

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      reportStartupProgress(35)

      if (!session?.user?.id) {
        clearState()
        return false
      }

      await hydrateTherapistSession(session.user.id)
      return true
    } catch (err) {
      clearState()
      error.value = errorMessage(err, 'Unable to validate session')
      return false
    } finally {
      isLoading.value = false
    }
  }

  return {
    user,
    therapistProfile,
    isLoading,
    error,
    isAuthenticated,
    isTherapist,
    isAdmin,
    therapistAccess,
    homeRoute,
    login,
    logout,
    fetchProfile,
    updateProfile,
    changePassword,
    checkAuth,
  }
})
