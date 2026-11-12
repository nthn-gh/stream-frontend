// State for the Administration module.
//
// Reads come from the admin_* functions (plus the two tables an admin may read directly). Every
// write goes through src/services/adminApi.ts and is therefore recorded in admin_audit_log.
// Nothing here writes to a table, and nothing here is persisted: the store lives in memory and is
// cleared when the admin leaves /admin. Credentials (the invite's temporary password) never enter it.

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as adminApi from '@/services/adminApi'
import type {
  AdminMessageStats,
  AdminOverview,
  AdminPatientRow,
  AdminUserRow,
  TherapistProfileDetails,
  VerificationStatus,
} from '@/services/adminApi'

/** A therapist as the Therapists tab shows it: admin_list_users() joined to therapist_profiles. */
export interface TherapistRow {
  userId: string
  /** therapist_profiles.id; null only if a therapist-role user somehow has no profile. */
  profileId: string | null
  name: string
  email: string
  clinicName: string | null
  licenseNumber: string | null
  /** null when the database value is missing or not one of the three known states. */
  verification: VerificationStatus | null
  /** null when unknown (no profile). */
  isActive: boolean | null
  createdAt: string
  lastSignInAt: string | null
}

interface ActionResult {
  ok: boolean
  error?: string
}

function isVerificationStatus(value: string | null): value is VerificationStatus {
  return value === 'pending' || value === 'verified' || value === 'rejected'
}

export const useAdminStore = defineStore('admin', () => {
  // ---- overview
  const overview = ref<AdminOverview | null>(null)
  const overviewLoading = ref(false)
  const overviewError = ref<string | null>(null)

  const messageStats = ref<AdminMessageStats | null>(null)
  const messageStatsError = ref<string | null>(null)

  // ---- directory
  const users = ref<AdminUserRow[]>([])
  const usersLoaded = ref(false)
  const usersLoading = ref(false)
  const usersError = ref<string | null>(null)
  const profileDetails = ref<Map<string, TherapistProfileDetails>>(new Map())
  /** Clinic and licence come from a second read; if only that fails the list still shows. */
  const profileDetailsError = ref<string | null>(null)

  const patients = ref<AdminPatientRow[]>([])
  const patientsLoaded = ref(false)
  const patientsLoading = ref(false)
  const patientsError = ref<string | null>(null)

  const therapists = computed<TherapistRow[]>(() =>
    users.value
      .filter((user) => user.role === 'therapist')
      .map((user) => {
        const details = user.therapist_profile_id ? profileDetails.value.get(user.therapist_profile_id) : undefined
        return {
          userId: user.id,
          profileId: user.therapist_profile_id,
          name: user.full_name?.trim() || user.email,
          email: user.email,
          clinicName: details?.clinic_name ?? null,
          licenseNumber: details?.license_number ?? null,
          verification: isVerificationStatus(user.verification_status) ? user.verification_status : null,
          isActive: user.is_active,
          createdAt: user.created_at,
          lastSignInAt: user.last_sign_in_at,
        }
      }),
  )

  /** The only therapists a patient may be assigned to: verified AND active (the database enforces it too). */
  const assignableTherapists = computed(() =>
    therapists.value
      .filter((therapist) => therapist.profileId && therapist.verification === 'verified' && therapist.isActive === true)
      .sort((a, b) => a.name.localeCompare(b.name)),
  )

  // ---- loaders

  async function loadOverview() {
    overviewLoading.value = true
    overviewError.value = null
    messageStatsError.value = null

    const [overviewResult, messagesResult] = await Promise.allSettled([
      adminApi.fetchOverview(),
      adminApi.fetchMessageStats(),
    ])

    if (overviewResult.status === 'fulfilled') {
      overview.value = overviewResult.value
    } else {
      overviewError.value = adminApi.toAdminApiError(overviewResult.reason).message
    }

    if (messagesResult.status === 'fulfilled') {
      messageStats.value = messagesResult.value
    } else {
      messageStatsError.value = adminApi.toAdminApiError(messagesResult.reason).message
    }

    overviewLoading.value = false
  }

  async function loadUsers() {
    usersLoading.value = true
    usersError.value = null
    profileDetailsError.value = null

    const [usersResult, detailsResult] = await Promise.allSettled([
      adminApi.listUsers(),
      adminApi.listTherapistProfileDetails(),
    ])

    if (usersResult.status === 'fulfilled') {
      users.value = usersResult.value
      usersLoaded.value = true
    } else {
      usersError.value = adminApi.toAdminApiError(usersResult.reason).message
    }

    if (detailsResult.status === 'fulfilled') {
      profileDetails.value = new Map(detailsResult.value.map((row) => [row.id, row]))
    } else {
      profileDetailsError.value = adminApi.toAdminApiError(detailsResult.reason).message
    }

    usersLoading.value = false
  }

  async function loadPatients() {
    patientsLoading.value = true
    patientsError.value = null
    try {
      patients.value = await adminApi.listPatients()
      patientsLoaded.value = true
    } catch (error) {
      patientsError.value = adminApi.toAdminApiError(error).message
    } finally {
      patientsLoading.value = false
    }
  }

  /** After a write: re-read what it could have changed. The overview is refreshed in the background. */
  async function reconcile(options: { users?: boolean; patients?: boolean }) {
    const tasks: Promise<void>[] = []
    if (options.users) tasks.push(loadUsers())
    if (options.patients) tasks.push(loadPatients())
    await Promise.all(tasks)
    if (overview.value) void loadOverview()
  }

  // ---- writes (optimistic, then always reconciled with a refetch)

  function patchUser(profileId: string, patch: Partial<AdminUserRow>) {
    users.value = users.value.map((user) =>
      user.therapist_profile_id === profileId ? { ...user, ...patch } : user,
    )
  }

  async function setTherapistVerification(
    profileId: string,
    status: VerificationStatus,
    note?: string,
  ): Promise<ActionResult> {
    const before = users.value
    patchUser(profileId, { verification_status: status })
    try {
      await adminApi.setTherapistVerification(profileId, status, note)
      await reconcile({ users: true })
      return { ok: true }
    } catch (error) {
      users.value = before
      await reconcile({ users: true })
      return { ok: false, error: adminApi.toAdminApiError(error).message }
    }
  }

  async function setTherapistActive(profileId: string, active: boolean, reason?: string): Promise<ActionResult> {
    const before = users.value
    patchUser(profileId, { is_active: active })
    try {
      await adminApi.setTherapistActive(profileId, active, reason)
      // Deactivating does not unassign patients, but refresh both so every tab agrees.
      await reconcile({ users: true, patients: patientsLoaded.value })
      return { ok: true }
    } catch (error) {
      users.value = before
      await reconcile({ users: true })
      return { ok: false, error: adminApi.toAdminApiError(error).message }
    }
  }

  async function assignPatient(patientId: string, therapistProfileId: string | null): Promise<ActionResult> {
    const before = patients.value
    const therapistName =
      therapists.value.find((therapist) => therapist.profileId === therapistProfileId)?.name ?? null
    patients.value = patients.value.map((patient) =>
      patient.id === patientId
        ? { ...patient, therapist_id: therapistProfileId, therapist_name: therapistName }
        : patient,
    )
    try {
      await adminApi.assignPatient(patientId, therapistProfileId)
      await reconcile({ patients: true })
      return { ok: true }
    } catch (error) {
      patients.value = before
      // The list may be stale (for example the therapist was deactivated meanwhile): re-read both.
      await reconcile({ patients: true, users: true })
      return { ok: false, error: adminApi.toAdminApiError(error).message }
    }
  }

  function clear() {
    overview.value = null
    overviewError.value = null
    messageStats.value = null
    messageStatsError.value = null
    users.value = []
    usersLoaded.value = false
    usersError.value = null
    profileDetails.value = new Map()
    profileDetailsError.value = null
    patients.value = []
    patientsLoaded.value = false
    patientsError.value = null
  }

  return {
    overview,
    overviewLoading,
    overviewError,
    messageStats,
    messageStatsError,
    users,
    usersLoaded,
    usersLoading,
    usersError,
    profileDetailsError,
    patients,
    patientsLoaded,
    patientsLoading,
    patientsError,
    therapists,
    assignableTherapists,
    loadOverview,
    loadUsers,
    loadPatients,
    setTherapistVerification,
    setTherapistActive,
    assignPatient,
    clear,
  }
})
