// STREAM Therapist Dashboard - Patient Store

import { errorMessage } from '@/services/errorMessage'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/authStore'
import type {
  Patient,
  SessionLog,
  ProgressMetric,
  SessionNote,
  SessionWithExercise,
} from '@/types'

const sessionSelect = `
  *,
  exercise:exercises(name, category),
  session_logs(id, reps_completed, accuracy_score, range_of_motion, notes, created_at, validation_status, validation_reason)
`
const legacySessionSelect = `
  *,
  exercise:exercises(name, category),
  session_logs(id, reps_completed, accuracy_score, range_of_motion, notes, created_at)
`

function missingValidationColumns(error: { code: string; message: string }) {
  return (error.code === '42703' || error.code === 'PGRST204') &&
    /validation_(status|reason)/i.test(error.message)
}

export const usePatientStore = defineStore('patient', () => {
  // State
  const patients = ref<Patient[]>([])
  const selectedPatient = ref<Patient | null>(null)
  // fetchPatientSessions joins exercise + session_logs onto each row, so
  // this is SessionWithExercise (which declares session_logs), not the
  // bare Session row type -- consumers like PatientProfileView's
  // accuracy chart read session.session_logs.
  const patientSessions = ref<SessionWithExercise[]>([])
  const patientProgress = ref<ProgressMetric[]>([])
  const patientNotes = ref<SessionNote[]>([])
  const patientSessionLogs = ref<SessionLog[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  // Actions
  async function fetchPatients(filters?: { status?: string; search?: string }) {
    isLoading.value = true
    error.value = null

    try {
      const authStore = useAuthStore()
      const therapistId = authStore.therapistProfile?.id
      if (!therapistId) {
        console.warn('fetchPatients: no therapist profile loaded, returning empty')
        patients.value = []
        return
      }

      let query = supabase
        .from('patients')
        .select('*')
        .or(`therapist_id.eq.${therapistId},therapist_id.is.null`)
        .order('name', { ascending: true })

      // Apply filters
      if (filters?.status && filters.status !== 'all') {
        query = query.eq('status', filters.status)
      }

      if (filters?.search) {
        query = query.ilike('name', `%${filters.search}%`)
      }

      const { data, error: fetchError } = await query

      if (fetchError) throw fetchError

      patients.value = data || []
    } catch (err) {
      error.value = errorMessage(err)
      console.error('Error fetching patients:', err)
    } finally {
      isLoading.value = false
    }
  }

  // Ignore outstanding reads and writes when a record closes, including A → B → A navigation.
  let recordVersion = 0
  function closeRecord() {
    recordVersion++
    selectedPatient.value = null
    patientSessions.value = []
    patientNotes.value = []
    isLoading.value = false
    error.value = null
  }

  async function fetchPatientById(id: string) {
    closeRecord()
    const version = recordVersion
    isLoading.value = true
    error.value = null

    try {
      const { data, error: fetchError } = await supabase
        .from('patients')
        .select('*')
        .eq('id', id)
        .single()

      if (version !== recordVersion) return null
      if (fetchError) throw fetchError

      if (data.id !== id || data.therapist_id !== useAuthStore().therapistProfile?.id) {
        throw new Error('This patient record is unavailable.')
      }
      selectedPatient.value = data
      return data
    } catch (err) {
      if (version !== recordVersion) return null
      error.value = errorMessage(err)
      console.error('Error fetching patient:', err)
      return null
    } finally {
      if (version === recordVersion) isLoading.value = false
    }
  }

  async function updateStrokeType(patientId: string, code: string, other: string | null) {
    const { data: updatedAt, error: saveError } = await supabase.rpc('update_patient_stroke_type', {
      p_patient_id: patientId,
      p_stroke_type_code: code,
      p_stroke_type_other: other ?? undefined,
    })

    if (saveError) throw new Error(saveError.message)
    if (!updatedAt) throw new Error('The server did not confirm the update. Reload the patient record and try again.')

    const changes = { stroke_type_code: code, stroke_type_other: other, updated_at: updatedAt }
    if (selectedPatient.value?.id === patientId) Object.assign(selectedPatient.value, changes)
    const listedPatient = patients.value.find((patient) => patient.id === patientId)
    if (listedPatient) Object.assign(listedPatient, changes)
  }

  async function fetchPatientSessions(patientId: string) {
    const version = recordVersion
    isLoading.value = true

    try {
      const query = (columns: string) => supabase
        .from('sessions')
        .select(columns)
        .eq('patient_id', patientId)
        .order('started_at', { ascending: false })
      let { data, error: fetchError } = await query(sessionSelect)
      if (fetchError && missingValidationColumns(fetchError)) {
        // During the additive migration rollout, old rows still use D-012's eligibility rules.
        const legacy = await query(legacySessionSelect)
        data = legacy.data
        fetchError = legacy.error
      }

      if (version !== recordVersion) return
      if (fetchError) throw fetchError

      // The session_logs sub-select only grabs a handful of columns, not
      // every column SessionLogWithExercise's Row type declares -- this
      // matches the pre-existing `as any[]` bypass, just typed for
      // consumers instead of erasing the type entirely.
      patientSessions.value = (data as unknown as SessionWithExercise[]) || []
    } catch (err) {
      if (version !== recordVersion) return
      error.value = errorMessage(err)
      console.error('Error fetching sessions:', err)
    } finally {
      if (version === recordVersion) isLoading.value = false
    }
  }

  async function fetchPatientProgress(patientId: string, startDate?: string, endDate?: string) {
    isLoading.value = true

    try {
      let query = supabase
        .from('progress_metrics')
        .select('*')
        .eq('patient_id', patientId)
        .order('date', { ascending: true })

      if (startDate) {
        query = query.gte('date', startDate)
      }

      if (endDate) {
        query = query.lte('date', endDate)
      }

      const { data, error: fetchError } = await query

      if (fetchError) throw fetchError

      patientProgress.value = data || []
    } catch (err) {
      error.value = errorMessage(err)
      console.error('Error fetching progress:', err)
    } finally {
      isLoading.value = false
    }
  }

  async function fetchPatientNotes(patientId: string) {
    const version = recordVersion
    isLoading.value = true

    try {
      const { data, error: fetchError } = await supabase
        .from('session_notes')
        .select(
          `
          *,
          therapist:therapist_profiles(name)
        `,
        )
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false })

      if (version !== recordVersion) return
      if (fetchError) throw fetchError

      patientNotes.value = data || []
    } catch (err) {
      if (version !== recordVersion) return
      error.value = errorMessage(err)
      console.error('Error fetching notes:', err)
    } finally {
      if (version === recordVersion) isLoading.value = false
    }
  }

  async function fetchPatientSessionLogs(patientId: string) {
    try {
      const { data: sessions, error: sessionError } = await supabase
        .from('sessions')
        .select('id')
        .eq('patient_id', patientId)

      if (sessionError) throw sessionError

      const ids = sessions?.map((s) => s.id) ?? []
      if (!ids.length) {
        patientSessionLogs.value = []
        return
      }

      const { data, error: fetchError } = await supabase
        .from('session_logs')
        .select('*')
        .in('session_id', ids)
        .order('created_at', { ascending: false })

      if (fetchError) throw fetchError
      patientSessionLogs.value = (data as SessionLog[]) || []
    } catch (err) {
      error.value = errorMessage(err)
      console.error('Error fetching session logs:', err)
    }
  }

  async function addNote(patientId: string, therapistId: string, note: string, sessionId: string | null = null) {
    const auth = useAuthStore()
    if (selectedPatient.value?.id !== patientId || selectedPatient.value.therapist_id !== therapistId ||
        auth.therapistProfile?.id !== therapistId || auth.therapistAccess !== 'active') {
      return { success: false, error: 'Reopen the patient record before saving.' }
    }
    const version = recordVersion
    isLoading.value = true

    try {
      const { data, error: insertError } = await supabase
        .from('session_notes')
        .insert({
          patient_id: patientId,
          therapist_id: therapistId,
          note,
          session_id: sessionId,
        })
        .select()
        .single()

      if (insertError) throw insertError

      // The insert already returned the saved row. A second request could fail after a
      // successful save, or deliver the previous patient's notes into a new chart.
      if (version === recordVersion && data.patient_id === patientId) {
        const saved = { ...data, therapist: { name: auth.therapistProfile?.name } }
        patientNotes.value = [saved, ...patientNotes.value.filter((row) => row.id !== saved.id)]
      }

      return { success: true, data }
    } catch (err) {
      return { success: false, error: errorMessage(err) }
    } finally {
      if (version === recordVersion) isLoading.value = false
    }
  }

  return {
    // State
    patients,
    selectedPatient,
    patientSessions,
    patientProgress,
    patientNotes,
    patientSessionLogs,
    isLoading,
    error,
    // Actions
    fetchPatients,
    closeRecord,
    fetchPatientById,
    updateStrokeType,
    fetchPatientSessions,
    fetchPatientProgress,
    fetchPatientNotes,
    fetchPatientSessionLogs,
    addNote,
  }
})
