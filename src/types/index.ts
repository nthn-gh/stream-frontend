import type { Database } from '@/services/database.types'

// The generated database.types.ts has no enums (the columns are plain text with CHECK constraints), so the
// allowed values are written here, as they were before the types were regenerated from the live schema.
// sessions.status: CHECK in the live database (in_progress, completed, paused, cancelled).
export type ExercisePlanStatus = 'active' | 'completed' | 'draft'
export type ExerciseDifficulty = 'easy' | 'medium' | 'hard'
export type PatientStatus = 'active' | 'needs_attention' | 'inactive'
export type SessionFormQuality = 'excellent' | 'good' | 'needs_work'
export type SessionStatus = 'in_progress' | 'completed' | 'paused' | 'cancelled'
export type UserRole = 'therapist' | 'patient' | 'admin'

type Tables = Database['public']['Tables']
type Row<T extends keyof Tables> = Tables[T]['Row']
type Insert<T extends keyof Tables> = Tables[T]['Insert']
type Update<T extends keyof Tables> = Tables[T]['Update']

export type User = Row<'users'>
export type UserInsert = Insert<'users'>
export type UserUpdate = Update<'users'>

export type Message = Row<'messages'>
export type MessageInsert = Insert<'messages'>
export type MessageUpdate = Update<'messages'>

export type Notification = Row<'notifications'>

export type TherapistProfile = Row<'therapist_profiles'>
export type TherapistProfileInsert = Insert<'therapist_profiles'>
export type TherapistProfileUpdate = Update<'therapist_profiles'>

export type Patient = Row<'patients'>
export type PatientInsert = Insert<'patients'>
export type PatientUpdate = Update<'patients'>

export type Exercise = Row<'exercises'>
export type ExerciseInsert = Insert<'exercises'>
export type ExerciseUpdate = Update<'exercises'>

export type ExercisePlan = Row<'exercise_plans'>
export type ExercisePlanInsert = Insert<'exercise_plans'>
export type ExercisePlanUpdate = Update<'exercise_plans'>

export type PlanExercise = Row<'plan_exercises'>
export type PlanExerciseInsert = Insert<'plan_exercises'>
export type PlanExerciseUpdate = Update<'plan_exercises'>

export type Session = Row<'sessions'>
export type SessionInsert = Insert<'sessions'>
export type SessionUpdate = Update<'sessions'>

export type ProgressMetric = Row<'progress_metrics'>
export type ProgressMetricInsert = Insert<'progress_metrics'>
export type ProgressMetricUpdate = Update<'progress_metrics'>

export type SessionLog = Row<'session_logs'>
export type SessionLogInsert = Insert<'session_logs'>
export type SessionLogUpdate = Update<'session_logs'>

export type Alert = Row<'alerts'>
export type AlertInsert = Insert<'alerts'>
export type AlertUpdate = Update<'alerts'>

export type SessionNote = Row<'session_notes'>
export type SessionNoteInsert = Insert<'session_notes'>
export type SessionNoteUpdate = Update<'session_notes'>

export interface AlertWithPatient extends Alert {
  patient: Pick<Patient, 'id' | 'name' | 'email' | 'avatar_url'> | null
}

export interface SessionWithExercise extends Session {
  exercise: Pick<
    Exercise,
    | 'id'
    | 'name'
    | 'category'
    | 'difficulty'
    | 'duration_seconds'
    | 'target_joints'
    | 'thumbnail_url'
    | 'video_url'
  > | null
  session_logs?: SessionLogWithExercise[]
}

export interface SessionNoteWithTherapist extends SessionNote {
  therapist: Pick<TherapistProfile, 'id' | 'name'> | null
}

export interface SessionLogWithExercise extends SessionLog {
  exercise: Pick<
    Exercise,
    'id' | 'name' | 'category' | 'difficulty' | 'target_joints' | 'thumbnail_url' | 'video_url'
  > | null
}

export interface PlanExerciseWithExercise extends PlanExercise {
  exercise: Pick<
    Exercise,
    | 'id'
    | 'name'
    | 'description'
    | 'category'
    | 'difficulty'
    | 'duration_minutes'
    | 'duration_seconds'
    | 'instructions'
    | 'target_joints'
    | 'thumbnail_url'
    | 'video_url'
    | 'demo_url'
  > | null
}

export interface ExercisePlanWithExercises extends ExercisePlan {
  plan_exercises: PlanExerciseWithExercise[]
}

export interface ExerciseAssignmentDraft {
  client_id: string
  difficulty: ExerciseDifficulty
  duration_seconds: number
  exercise_id: string
  reps: number
  rom_max_degrees: number | null
  rom_min_degrees: number | null
  sets: number
  special_instructions: string | null
}

export interface Report {
  type: 'progress' | 'sessions' | 'performance'
  patient_id: string
  start_date: string
  end_date: string
  generated_by: string
  generated_at: string
}

export interface ReportData {
  patient: Patient
  metrics: {
    /** mean session score (share of target reps, whole percent) over completed sessions; null = nothing scored yet (shown as a dash, never 0) */
    avg_score: number | null
    /** completed sessions only */
    total_sessions: number
    /** last minus first ROM of the exercise with the most readings in the range; null = no exercise has 2 readings (shown as a dash, never 0) */
    rom_improvement: number | null
  }
  chart_data: {
    rom_progress: Array<{ date: string; value: number; exercise: string }>
    weekly_sessions: Array<{ week: string; value: number }>
  }
  exercise_breakdown: Array<{
    exercise_name: string
    sessions_count: number
    avg_score: number | null
  }>
}

export interface LoginForm {
  email: string
  password: string
}

export interface ChangePasswordForm {
  current_password: string
  new_password: string
  confirm_password: string
}

export interface AssignExerciseForm {
  patient_id: string
  name: string
  start_date: string
  end_date: string
  exercises: Array<{
    exercise_id: string
    sets: number
    reps: number
    duration_seconds: number
    difficulty: ExerciseDifficulty
    rom_min_degrees?: number | null
    rom_max_degrees?: number | null
    special_instructions?: string | null
  }>
}

export interface BadgeVariant {
  variant: 'success' | 'warning' | 'error' | 'info' | 'neutral'
}

export interface StatCardProps {
  title: string
  value: string | number
  icon: unknown
  bgColor: string
  iconColor: string
}

export interface TableColumn {
  key: string
  label: string
  width?: string
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
}

export interface TabItem {
  key: string
  label: string
  icon?: unknown
}

export interface ToastMessage {
  id: string
  type: 'success' | 'error' | 'warning' | 'info'
  title: string
  message: string
  duration?: number
}

