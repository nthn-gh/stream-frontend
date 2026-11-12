// Administration data layer.
//
// An admin can read users, therapist_profiles and admin_audit_log directly. Everything else, and
// every write, goes through the SECURITY DEFINER functions wrapped here, so each action is checked
// by the database and recorded in admin_audit_log. Nothing in this file writes to a table.
//
// Every failure leaves this file as an AdminApiError whose `message` is safe to show to an admin.
// toAdminApiError() is the one place that turns database and Edge Function error codes into text.

import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import { supabase } from '@/services/supabase'
import type { Json } from '@/services/database.types'

// ---------------------------------------------------------------- types

export type VerificationStatus = 'pending' | 'verified' | 'rejected'
export type UserRole = 'admin' | 'therapist' | 'patient'

export interface AdminOverview {
  generated_at: string | null
  users_by_role: { admin: number; therapist: number; patient: number }
  therapists: { pending: number; verified: number; rejected: number; inactive: number }
  patients: { total: number; unassigned: number; unclaimed: number }
  sessions: { total: number; completed: number; stuck: number }
}

export interface AdminMessageStats {
  total: number
  unread: number
  last_24h: number
  last_sent: string | null
}

/** One row of admin_list_users(). The generated types mark these non-null; several are null in practice. */
export interface AdminUserRow {
  id: string
  email: string
  role: string
  full_name: string | null
  created_at: string
  last_sign_in_at: string | null
  therapist_profile_id: string | null
  verification_status: string | null
  is_active: boolean | null
}

/** One row of admin_list_patients(). Deliberately no clinical fields and no email. */
export interface AdminPatientRow {
  id: string
  name: string
  status: string | null
  has_account: boolean
  therapist_id: string | null
  therapist_name: string | null
  enrolled_date: string | null
  last_session: string | null
}

/** Columns of therapist_profiles (directly readable by admins) that admin_list_users() does not return. */
export interface TherapistProfileDetails {
  id: string
  clinic_name: string | null
  license_number: string | null
  deactivated_at: string | null
  verified_at: string | null
}

export interface AuditLogEntry {
  id: string
  created_at: string
  actor_id: string | null
  actor_email: string | null
  action: string
  target_type: string
  target_id: string | null
  details: Json
}

export interface AuditLogPage {
  entries: AuditLogEntry[]
  total: number
}

export const AUDIT_ACTIONS = [
  'admin.bootstrap',
  'therapist.provision',
  'therapist.verification',
  'therapist.activate',
  'therapist.deactivate',
  'patient.assign',
] as const

export interface InviteTherapistInput {
  email: string
  name: string
  clinic_name?: string
  license_number?: string
  verify_now?: boolean
}

/** The 201 body of invite-therapist. `temporary_password` is returned once: never store or log it. */
export interface InviteTherapistResult {
  therapist_id: string
  user_id: string
  email: string
  verified: boolean
  temporary_password: string
}

// ---------------------------------------------------------------- errors

export type AdminErrorCode =
  | 'admin_only'
  | 'invalid_input'
  | 'not_found'
  | 'duplicate'
  | 'session_expired'
  | 'network'
  | 'invalid_email'
  | 'name_required'
  | 'email_exists'
  | 'create_failed'
  | 'provision_failed'
  | 'provision_failed_cleanup_failed'
  | 'server'
  | 'unknown'

export class AdminApiError extends Error {
  readonly code: AdminErrorCode
  /** Form field the message belongs to, when there is one. */
  readonly field?: 'email' | 'name'
  /** Set only when an invite failed AND its rollback failed: the auth user that was left behind. */
  readonly orphanUserId?: string

  constructor(code: AdminErrorCode, message: string, extra: { field?: 'email' | 'name'; orphanUserId?: string } = {}) {
    super(message)
    this.name = 'AdminApiError'
    this.code = code
    this.field = extra.field
    this.orphanUserId = extra.orphanUserId
  }
}

const NETWORK_MESSAGE = 'Could not reach the server. Check your connection and try again.'
const SESSION_MESSAGE = 'Your session has expired. Sign in again and retry.'
const ADMIN_ONLY_MESSAGE = 'Administrator access is required for this action.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Messages raised with SQLSTATE 22023 by the admin functions, in the admin's words. */
const INVALID_INPUT_MESSAGES: Record<string, string> = {
  'therapist must be verified and active':
    'That therapist is not verified and active, so patients cannot be assigned to them. Refresh the list and choose another.',
  'invalid status': 'That verification status is not valid.',
  'name is required': 'A name is required.',
}

/** Database (PostgREST) errors: SQLSTATE in `code`. */
function fromDatabaseError(error: Record<string, unknown>): AdminApiError {
  const code = typeof error.code === 'string' ? error.code : ''
  const message = typeof error.message === 'string' ? error.message : ''

  if (code === '42501') return new AdminApiError('admin_only', ADMIN_ONLY_MESSAGE)
  if (code === '22023') {
    return new AdminApiError(
      'invalid_input',
      INVALID_INPUT_MESSAGES[message] ?? 'The request was not valid. Refresh the page and try again.',
    )
  }
  if (code === 'P0002') {
    return new AdminApiError('not_found', 'That record no longer exists. Refresh the list and try again.')
  }
  if (code === '23505') return new AdminApiError('duplicate', 'That already exists.')
  if (code === 'PGRST301' || code === 'PGRST303' || /jwt/i.test(message)) {
    return new AdminApiError('session_expired', SESSION_MESSAGE)
  }
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return new AdminApiError('network', NETWORK_MESSAGE)
  }
  return new AdminApiError('unknown', 'Something went wrong. Try again.')
}

/** invite-therapist error bodies: { error, cleanup?, user_id? }. */
function fromInviteBody(status: number, body: unknown): AdminApiError {
  const code = isRecord(body) && typeof body.error === 'string' ? body.error : ''

  switch (code) {
    case 'unauthorized':
    case 'missing_authorization':
      return new AdminApiError('session_expired', SESSION_MESSAGE)
    case 'forbidden':
      return new AdminApiError('admin_only', 'Only administrators can invite therapists.')
    case 'invalid_email':
      return new AdminApiError('invalid_email', 'Enter a valid email address.', { field: 'email' })
    case 'name_required':
      return new AdminApiError('name_required', 'Enter the therapist’s full name.', { field: 'name' })
    case 'email_exists':
      return new AdminApiError('email_exists', 'An account with this email address already exists.', {
        field: 'email',
      })
    case 'invalid_json':
      return new AdminApiError('invalid_input', 'The request could not be read. Reload the page and try again.')
    case 'create_failed':
      return new AdminApiError(
        'create_failed',
        'The sign-in account could not be created, so nothing was saved. Try again.',
      )
    case 'provision_failed': {
      const cleanupFailed = isRecord(body) && body.cleanup === 'failed'
      const orphanUserId = isRecord(body) && typeof body.user_id === 'string' ? body.user_id : undefined
      if (cleanupFailed) {
        return new AdminApiError(
          'provision_failed_cleanup_failed',
          'The therapist profile could not be created, and the new sign-in account could not be removed afterwards. ' +
            'An unusable account was left behind. Delete it in Supabase (Authentication, Users) before inviting this email again.',
          { orphanUserId },
        )
      }
      return new AdminApiError(
        'provision_failed',
        'The therapist profile could not be created. The new sign-in account was removed again, so nothing was saved. Try again.',
      )
    }
    default:
      if (status === 401) return new AdminApiError('session_expired', SESSION_MESSAGE)
      if (status === 403) return new AdminApiError('admin_only', 'Only administrators can invite therapists.')
      if (status >= 500) return new AdminApiError('server', 'The server could not complete the invite. Try again shortly.')
      return new AdminApiError('unknown', 'The invite failed. Try again.')
  }
}

/** The single mapper from anything thrown or returned by Supabase to a message an admin can read. */
export function toAdminApiError(error: unknown): AdminApiError {
  if (error instanceof AdminApiError) return error
  if (error instanceof FunctionsFetchError) return new AdminApiError('network', NETWORK_MESSAGE)
  if (error instanceof FunctionsRelayError) {
    return new AdminApiError('server', 'The server could not complete the request. Try again shortly.')
  }
  if (error instanceof TypeError) return new AdminApiError('network', NETWORK_MESSAGE)
  if (isRecord(error)) return fromDatabaseError(error)
  return new AdminApiError('unknown', 'Something went wrong. Try again.')
}

// ---------------------------------------------------------------- parsing helpers

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function section(source: unknown, key: string): Record<string, unknown> {
  if (!isRecord(source)) return {}
  const value = source[key]
  return isRecord(value) ? value : {}
}

// ---------------------------------------------------------------- reads

export async function fetchOverview(): Promise<AdminOverview> {
  const { data, error } = await supabase.rpc('admin_overview')
  if (error) throw toAdminApiError(error)

  const roles = section(data, 'users_by_role')
  const therapists = section(data, 'therapists')
  const patients = section(data, 'patients')
  const sessions = section(data, 'sessions')

  return {
    generated_at: isRecord(data) && typeof data.generated_at === 'string' ? data.generated_at : null,
    users_by_role: { admin: count(roles.admin), therapist: count(roles.therapist), patient: count(roles.patient) },
    therapists: {
      pending: count(therapists.pending),
      verified: count(therapists.verified),
      rejected: count(therapists.rejected),
      inactive: count(therapists.inactive),
    },
    patients: {
      total: count(patients.total),
      unassigned: count(patients.unassigned),
      unclaimed: count(patients.unclaimed),
    },
    sessions: { total: count(sessions.total), completed: count(sessions.completed), stuck: count(sessions.stuck) },
  }
}

export async function fetchMessageStats(): Promise<AdminMessageStats> {
  const { data, error } = await supabase.rpc('admin_message_stats')
  if (error) throw toAdminApiError(error)

  const stats = isRecord(data) ? data : {}
  return {
    total: count(stats.total),
    unread: count(stats.unread),
    last_24h: count(stats.last_24h),
    last_sent: typeof stats.last_sent === 'string' ? stats.last_sent : null,
  }
}

export async function listUsers(): Promise<AdminUserRow[]> {
  const { data, error } = await supabase.rpc('admin_list_users')
  if (error) throw toAdminApiError(error)
  return (data ?? []) as AdminUserRow[]
}

export async function listPatients(): Promise<AdminPatientRow[]> {
  const { data, error } = await supabase.rpc('admin_list_patients')
  if (error) throw toAdminApiError(error)
  return (data ?? []) as AdminPatientRow[]
}

export async function listTherapistProfileDetails(): Promise<TherapistProfileDetails[]> {
  const { data, error } = await supabase
    .from('therapist_profiles')
    .select('id, clinic_name, license_number, deactivated_at, verified_at')
  if (error) throw toAdminApiError(error)
  return data ?? []
}

export async function fetchAuditLog(options: {
  page: number
  pageSize: number
  action?: string
}): Promise<AuditLogPage> {
  const from = (options.page - 1) * options.pageSize
  let query = supabase
    .from('admin_audit_log')
    .select('id, created_at, actor_id, actor_email, action, target_type, target_id, details', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + options.pageSize - 1)
  if (options.action) query = query.eq('action', options.action)

  const { data, error, count: total } = await query
  if (error) throw toAdminApiError(error)
  return { entries: data ?? [], total: total ?? 0 }
}

// ---------------------------------------------------------------- writes (all audited by the database)

export async function setTherapistVerification(
  therapistId: string,
  status: VerificationStatus,
  note?: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_therapist_verification', {
    p_therapist_id: therapistId,
    p_status: status,
    p_note: note?.trim() || undefined,
  })
  if (error) throw toAdminApiError(error)
}

export async function setTherapistActive(therapistId: string, active: boolean, reason?: string): Promise<void> {
  const { error } = await supabase.rpc('admin_set_therapist_active', {
    p_therapist_id: therapistId,
    p_active: active,
    p_reason: reason?.trim() || undefined,
  })
  if (error) throw toAdminApiError(error)
}

/** Pass null to unassign. The target therapist must be verified and active or the database refuses. */
export async function assignPatient(patientId: string, therapistId: string | null): Promise<void> {
  const { error } = await supabase.rpc('admin_assign_patient', {
    p_patient_id: patientId,
    // The generated argument type is `string`; the function accepts NULL to unassign.
    p_therapist_id: therapistId as string,
  })
  if (error) throw toAdminApiError(error)
}

/**
 * Creates a therapist account through the invite-therapist Edge Function.
 * The returned temporary password exists only in the caller's memory: this function never logs it.
 */
export async function inviteTherapist(input: InviteTherapistInput): Promise<InviteTherapistResult> {
  const { data, error } = await supabase.functions.invoke('invite-therapist', {
    body: {
      email: input.email.trim(),
      name: input.name.trim(),
      clinic_name: input.clinic_name?.trim() || undefined,
      license_number: input.license_number?.trim() || undefined,
      verify_now: input.verify_now === true,
    },
  })

  if (error) {
    if (error instanceof FunctionsHttpError) {
      // The useful part is the JSON body of the response, not error.message.
      const response = error.context as Response
      let body: unknown = null
      try {
        body = await response.json()
      } catch {
        body = null
      }
      throw fromInviteBody(response.status, body)
    }
    throw toAdminApiError(error)
  }

  if (
    !isRecord(data) ||
    typeof data.temporary_password !== 'string' ||
    typeof data.therapist_id !== 'string' ||
    typeof data.user_id !== 'string'
  ) {
    throw new AdminApiError(
      'unknown',
      'The account may have been created, but the server reply could not be read. Check the Therapists list before trying again.',
    )
  }

  return {
    therapist_id: data.therapist_id,
    user_id: data.user_id,
    email: typeof data.email === 'string' ? data.email : input.email.trim(),
    verified: data.verified === true,
    temporary_password: data.temporary_password,
  }
}
