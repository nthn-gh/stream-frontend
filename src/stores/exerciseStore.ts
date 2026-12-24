import { errorMessage } from '@/services/errorMessage'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/authStore'
import type {
  Exercise,
  ExerciseAssignmentDraft,
  ExercisePlanWithExercises,
  ExercisePlanStatus,
  ExerciseDifficulty,
} from '@/types'

type PlanExerciseInput = {
  difficulty: ExerciseDifficulty
  duration_seconds: number
  exercise_id: string
  order: number
  reps: number
  rom_max_degrees?: number | null
  rom_min_degrees?: number | null
  sets: number
  special_instructions?: string | null
}

type ActiveAssignmentInput = {
  exerciseId: string
  sets: number
  reps: number
  romMin?: number
  romMax?: number
}

// These live catalog names correspond to the motions Android's RepCounter can track.
// Keep the list aligned with assign_plan_exercise in the v2 migration.
const TRACKED_UPPER_LIMB_EXERCISES = new Set([
  'elbow flexion',
  'elbow extension',
  'shoulder flexion',
  'wrist bend',
])

export const useExerciseStore = defineStore('exercise', () => {
  const library = ref<Exercise[]>([])
  const assignedPlan = ref<ExerciseAssignmentDraft[]>([])
  const exercisePlans = ref<ExercisePlanWithExercises[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  function getTherapistId() {
    const authStore = useAuthStore()
    return authStore.therapistProfile?.id ?? null
  }

  async function fetchExercises(filters?: {
    category?: Exercise['category'] | 'all'
    difficulty?: Exercise['difficulty'] | ''
    search?: string
  }) {
    isLoading.value = true
    error.value = null

    try {
      let query = supabase.from('exercises').select('*').order('name', { ascending: true })

      if (filters?.category && filters.category !== 'all') {
        query = query.eq('category', filters.category)
      }

      if (filters?.difficulty) {
        query = query.eq('difficulty', filters.difficulty)
      }

      if (filters?.search) {
        query = query.ilike('name', `%${filters.search}%`)
      }

      const { data, error: fetchError } = await query

      if (fetchError) {
        throw fetchError
      }

      library.value = (data ?? []) as Exercise[]
      return library.value
    } catch (err) {
      library.value = []
      error.value = errorMessage(err, 'Unable to load exercise library')
      return []
    } finally {
      isLoading.value = false
    }
  }

  async function fetchAssignableExercises() {
    const { data, error: fetchError } = await supabase
      .from('exercises')
      .select('id, name, demo_url')
      .eq('category', 'upper_body')
      .order('name')

    if (fetchError) throw new Error(fetchError.message)
    return (data ?? []).filter((exercise) => TRACKED_UPPER_LIMB_EXERCISES.has(exercise.name.toLowerCase()))
  }

  async function fetchActiveAssignmentPlan(patientId: string) {
    // Android uses the newest created active plan even if a prior therapist authored it.
    const { data, error: fetchError } = await supabase
      .from('exercise_plans')
      .select('id, name, therapist_id, plan_exercises(exercise_id)')
      .eq('patient_id', patientId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (fetchError) throw new Error(fetchError.message)
    return data
  }

  async function notifyPlanUpdated(patientId: string, planId: string, title: string, body: string) {
    try {
      const { data: patient, error: lookupError } = await supabase
        .from('patients')
        .select('user_id')
        .eq('id', patientId)
        .maybeSingle()

      if (lookupError) throw lookupError
      if (!patient?.user_id) return false

      const { error: notificationError } = await supabase.from('notifications').insert({
        user_id: patient.user_id,
        title,
        body,
        type: 'plan_updated',
      })

      if (notificationError) throw notificationError
      return true
    } catch (cause) {
      console.warn('[exerciseStore] Unable to notify patient about the plan', { error: cause, planId })
      return false
    }
  }

  async function assignActivePlanExercise(patientId: string, input: ActiveAssignmentInput) {
    const { data: plan, error: assignmentError } = await supabase.rpc('assign_plan_exercise', {
      p_patient_id: patientId,
      p_exercise_id: input.exerciseId,
      p_sets: input.sets,
      p_reps: input.reps,
      p_rom_min: input.romMin,
      p_rom_max: input.romMax,
    }).single()

    if (assignmentError) throw new Error(assignmentError.message)

    const notificationCreated = await notifyPlanUpdated(
      patientId,
      plan.plan_id,
      'Exercise plan updated',
      `Your therapist added an exercise to "${plan.plan_name}".`,
    )
    return { planName: plan.plan_name, notificationCreated }
  }

  function addToPlan(
    exercise: Exercise,
    defaults?: Partial<Omit<ExerciseAssignmentDraft, 'client_id' | 'exercise_id'>>,
  ) {
    assignedPlan.value.push({
      client_id: crypto.randomUUID(),
      exercise_id: exercise.id,
      sets: defaults?.sets ?? 3,
      reps: defaults?.reps ?? 10,
      duration_seconds:
        defaults?.duration_seconds ?? exercise.duration_seconds ?? (exercise.duration_minutes ?? 10) * 60,
      difficulty: (defaults?.difficulty ?? exercise.difficulty) as ExerciseDifficulty,
      rom_min_degrees: defaults?.rom_min_degrees ?? null,
      rom_max_degrees: defaults?.rom_max_degrees ?? null,
      special_instructions: defaults?.special_instructions ?? null,
    })
  }

  function removePlanExercise(clientId: string) {
    assignedPlan.value = assignedPlan.value.filter((exercise) => exercise.client_id !== clientId)
  }

  function updatePlanExercise(clientId: string, updates: Partial<ExerciseAssignmentDraft>) {
    assignedPlan.value = assignedPlan.value.map((exercise) =>
      exercise.client_id === clientId ? { ...exercise, ...updates } : exercise,
    )
  }

  function clearPlan() {
    assignedPlan.value = []
  }

  async function createExercisePlan(
    planData: {
      patient_id: string
      name: string
      start_date: string
      end_date: string
      status?: ExercisePlanStatus | null
    },
    exercises: PlanExerciseInput[],
  ) {
    isLoading.value = true
    error.value = null

    try {
      const therapistId = getTherapistId()

      if (!therapistId) {
        throw new Error('Therapist profile is not loaded.')
      }

      if (exercises.length === 0) {
        throw new Error('Select at least one exercise before creating a plan.')
      }

      // The patient's therapist_id is not touched here: assignment is an admin action
      // (admin_assign_patient) and therapists cannot update patient rows. The plan insert below is
      // only allowed by the database when the patient is already assigned to this therapist.

      console.info('[exerciseStore] Assigning plan to patient', {
        patientId: planData.patient_id,
        therapistId,
      })

      const { data: plan, error: planError } = await supabase
        .from('exercise_plans')
        .insert({
          patient_id: planData.patient_id,
          therapist_id: therapistId,
          name: planData.name,
          start_date: planData.start_date,
          end_date: planData.end_date,
          status: planData.status ?? 'active',
        })
        .select('*')
        .single()

      if (planError) {
        throw planError
      }

      console.info('[exerciseStore] Created exercise_plans row', {
        planId: plan.id,
        patientId: plan.patient_id,
        therapistId: plan.therapist_id,
      })

      const { error: exercisesError } = await supabase.from('plan_exercises').insert(
        exercises.map((exercise, index) => ({
          plan_id: plan.id,
          exercise_id: exercise.exercise_id,
          sets: exercise.sets,
          reps: exercise.reps,
          duration_minutes: Math.max(1, Math.round(exercise.duration_seconds / 60)),
          duration_seconds: exercise.duration_seconds,
          difficulty: exercise.difficulty,
          special_instructions: exercise.special_instructions ?? null,
          rom_min_degrees: exercise.rom_min_degrees ?? null,
          rom_max_degrees: exercise.rom_max_degrees ?? null,
          order: exercise.order ?? index,
        })),
      )

      if (exercisesError) {
        throw exercisesError
      }

      console.info('[exerciseStore] Created plan_exercises rows', {
        count: exercises.length,
        planId: plan.id,
      })

      const exerciseLabel = exercises.length === 1 ? 'exercise' : 'exercises'
      const notificationCreated = await notifyPlanUpdated(
        planData.patient_id,
        plan.id,
        'New exercise plan assigned',
        `Your therapist assigned ${exercises.length} ${exerciseLabel} in "${planData.name}".`,
      )

      await fetchPatientPlans(planData.patient_id)
      clearPlan()

      return {
        success: true as const,
        plan,
        notificationCreated,
      }
    } catch (err) {
      error.value = errorMessage(err, 'Unable to create exercise plan')
      return { success: false as const, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function submitPlan(patientId: string, _therapistId: string, startDate: string, endDate: string, name?: string) {
    return createExercisePlan(
      {
        patient_id: patientId,
        name: name || `Exercise Plan ${new Date().toLocaleDateString()}`,
        start_date: startDate,
        end_date: endDate,
        status: 'active',
      },
      assignedPlan.value.map((exercise, index) => ({
        exercise_id: exercise.exercise_id,
        sets: exercise.sets,
        reps: exercise.reps,
        duration_seconds: exercise.duration_seconds,
        difficulty: exercise.difficulty,
        special_instructions: exercise.special_instructions,
        rom_min_degrees: exercise.rom_min_degrees,
        rom_max_degrees: exercise.rom_max_degrees,
        order: index,
      })),
    )
  }

  let planRequest = 0
  function clearPatientPlans() {
    planRequest++
    exercisePlans.value = []
    isLoading.value = false
  }

  async function fetchPatientPlans(patientId: string) {
    const request = ++planRequest
    isLoading.value = true
    error.value = null

    try {
      const therapistId = getTherapistId()

      if (!therapistId) {
        exercisePlans.value = []
        return []
      }

      const { data, error: fetchError } = await supabase
        .from('exercise_plans')
        .select(
          `
            id,
            patient_id,
            therapist_id,
            name,
            start_date,
            end_date,
            status,
            created_at,
            updated_at,
            plan_exercises:plan_exercises(
              id,
              plan_id,
              exercise_id,
              sets,
              reps,
              duration_minutes,
              duration_seconds,
              difficulty,
              special_instructions,
              order,
              rom_min_degrees,
              rom_max_degrees,
              exercise:exercises(
                id,
                name,
                description,
                category,
                difficulty,
                thumbnail_url,
                instructions,
                duration_minutes,
                duration_seconds,
                target_joints,
                video_url,
                demo_url,
                created_at
              )
            )
          `,
        )
        .eq('patient_id', patientId)
        .eq('therapist_id', therapistId)
        .order('start_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (request !== planRequest) return []
      if (fetchError) {
        throw fetchError
      }

      exercisePlans.value = (data ?? []) as unknown as ExercisePlanWithExercises[]
      return exercisePlans.value
    } catch (err) {
      if (request !== planRequest) return []
      exercisePlans.value = []
      error.value = errorMessage(err, 'Unable to load exercise plans')
      return []
    } finally {
      if (request === planRequest) isLoading.value = false
    }
  }

  return {
    library,
    assignedPlan,
    exercisePlans,
    isLoading,
    error,
    fetchExercises,
    fetchAssignableExercises,
    fetchActiveAssignmentPlan,
    assignActivePlanExercise,
    addToPlan,
    removePlanExercise,
    updatePlanExercise,
    clearPlan,
    submitPlan,
    clearPatientPlans,
    fetchPatientPlans,
    createExercisePlan,
  }
})
