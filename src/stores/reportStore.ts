// STREAM Therapist Dashboard - Report Store

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/services/supabase'
import type { Report, ReportData } from '@/types'
import {
  averageScore,
  buildTargetLookup,
  isCountedSession,
  localDayKey,
  romChange,
  sessionDate,
  sessionRom,
  sessionScore,
  type RuleSession,
  type TargetRow,
} from '@/composables/sessionRules'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'

export const useReportStore = defineStore('report', () => {
  // State
  const config = ref<Partial<Report>>({
    type: 'progress',
    patient_id: '',
    start_date: '',
    end_date: ''
  })
  const data = ref<ReportData | null>(null)
  const isGenerating = ref(false)
  const error = ref<string | null>(null)

  // Actions
  async function generateReport() {
    if (!config.value.patient_id || !config.value.start_date || !config.value.end_date) {
      error.value = 'Missing required configuration'
      return { success: false, error: error.value }
    }

    isGenerating.value = true
    error.value = null

    try {
      // Fetch patient data
      const { data: patient, error: patientError } = await supabase
        .from('patients')
        .select('*')
        .eq('id', config.value.patient_id)
        .single()

      if (patientError) throw patientError

      // The range is whole local calendar days: from the start of the first day up to, not including, the
      // start of the day after the last one. (A date-only upper bound would stop at the first midnight of
      // the last day and drop everything on it.)
      const rangeStart = startOfLocalDay(config.value.start_date)
      const rangeEnd = startOfLocalDay(config.value.end_date)
      rangeEnd.setDate(rangeEnd.getDate() + 1)

      // Only completed sessions count (composables/sessionRules.ts): an in_progress or paused row is an
      // attempt that was left, and the app writes a completed row together with its completed_at.
      const { data: sessions, error: sessionsError } = await supabase
        .from('sessions')
        .select(`
          *,
          exercise:exercises(name, category),
          session_logs(reps_completed, accuracy_score, range_of_motion, created_at)
        `)
        .eq('patient_id', config.value.patient_id)
        .eq('status', 'completed')
        .gte('completed_at', rangeStart.toISOString())
        .lt('completed_at', rangeEnd.toISOString())

      if (sessionsError) throw sessionsError

      const completedSessions = (sessions ?? []).filter(isCountedSession)

      // The score is the share of the target reps done, so the plan's reps for each session's exercise
      const planIds = [...new Set(completedSessions.map((s) => s.plan_id).filter((id): id is string => !!id))]
      let targetRows: TargetRow[] = []
      if (planIds.length) {
        const { data: planRows, error: planError } = await supabase
          .from('plan_exercises')
          .select('plan_id, exercise_id, reps, order')
          .in('plan_id', planIds)

        if (planError) throw planError
        targetRows = planRows ?? []
      }
      const targetFor = buildTargetLookup(targetRows)
      const scoreOf = (s: RuleSession) => sessionScore(s, targetFor)

      const totalSessions = completedSessions.length
      // null (a dash on screen), not 0, when nothing has a known score
      const avgScore = averageScore(completedSessions.map(scoreOf))

      // No adherence figure: assigned plans store no frequency, so there is nothing to measure it against.

      // Range of motion: one point per completed session that measured it, oldest first
      const romPoints = completedSessions
        .map((s) => ({ session: s, rom: sessionRom(s) }))
        .filter((p): p is { session: (typeof completedSessions)[number]; rom: number } => p.rom !== null)
        .sort((a, b) => (sessionDate(a.session) ?? '').localeCompare(sessionDate(b.session) ?? ''))
      const romImprovement = romChange(
        romPoints.map((p) => ({ exerciseKey: p.session.exercise_id ?? 'unknown', value: p.rom })),
      )
      const romProgress = romPoints.map((p) => ({
        date: sessionDate(p.session) as string,
        value: p.rom,
        exercise: p.session.exercise?.name || 'Unknown',
      }))

      // Completed sessions per week
      const weeklySessions = groupSessionsByWeek(completedSessions)

      // Exercise breakdown
      const exerciseBreakdown = calculateExerciseBreakdown(completedSessions, scoreOf)

      // Assemble report data
      data.value = {
        patient,
        metrics: {
          avg_score: avgScore,
          total_sessions: totalSessions,
          rom_improvement: romImprovement
        },
        chart_data: {
          rom_progress: romProgress,
          weekly_sessions: weeklySessions
        },
        exercise_breakdown: exerciseBreakdown
      }

      return { success: true, data: data.value }
    } catch (err: any) {
      error.value = err.message
      console.error('Error generating report:', err)
      return { success: false, error: error.value }
    } finally {
      isGenerating.value = false
    }
  }

  async function exportPDF(elementId: string) {
    if (!data.value) {
      error.value = 'No report data to export'
      return { success: false, error: error.value }
    }

    isGenerating.value = true

    try {
      const element = document.getElementById(elementId)
      if (!element) throw new Error('Report element not found')

      // Capture the element as canvas
      const canvas = await html2canvas(element, {
        scale: 2,
        logging: false,
        useCORS: true
      })

      // Convert to PDF
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      })

      const imgWidth = 210 // A4 width in mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width

      pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight)

      // Generate filename
      const [today = 'report'] = new Date().toISOString().split('T')
      const filename = `STREAM_Report_${data.value.patient.name.replace(/\s+/g, '_')}_${today}.pdf`

      // Download
      pdf.save(filename)

      return { success: true }
    } catch (err: any) {
      error.value = err.message
      console.error('Error exporting PDF:', err)
      return { success: false, error: error.value }
    } finally {
      isGenerating.value = false
    }
  }

  function updateConfig(updates: Partial<Report>) {
    config.value = { ...config.value, ...updates }
  }

  function clearReport() {
    data.value = null
    config.value = {
      type: 'progress',
      patient_id: '',
      start_date: '',
      end_date: ''
    }
  }

  // Helper functions

  type ReportSession = RuleSession & { exercise: { name: string } | null }

  /** Start of a local calendar day from a YYYY-MM-DD string (not UTC midnight). */
  function startOfLocalDay(day: string) {
    const [year = 1970, month = 1, date = 1] = day.split('-').map(Number)
    return new Date(year, month - 1, date)
  }

  function groupSessionsByWeek(sessions: ReportSession[]) {
    const weekMap = new Map<string, number>()

    sessions.forEach(session => {
      const date = new Date(sessionDate(session) as string)
      // Sunday of the session's local week, keyed by its local date (the UTC date can be a day off)
      const weekStart = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay())
      const weekKey = localDayKey(weekStart)

      weekMap.set(weekKey, (weekMap.get(weekKey) || 0) + 1)
    })

    return Array.from(weekMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, count]) => ({
        week,
        value: count
      }))
  }

  function calculateExerciseBreakdown(sessions: ReportSession[], scoreOf: (session: ReportSession) => number | null) {
    const exerciseMap = new Map<string, { count: number; scores: Array<number | null> }>()

    sessions.forEach(session => {
      const exerciseName = session.exercise?.name || 'Unknown'
      const current = exerciseMap.get(exerciseName) || { count: 0, scores: [] }
      // sessions with no known score count as sessions but are left out of the average, not counted as 0
      exerciseMap.set(exerciseName, { count: current.count + 1, scores: [...current.scores, scoreOf(session)] })
    })

    return Array.from(exerciseMap.entries()).map(([name, stats]) => ({
      exercise_name: name,
      sessions_count: stats.count,
      avg_score: averageScore(stats.scores)
    }))
  }

  return {
    // State
    config,
    data,
    isGenerating,
    error,
    // Actions
    generateReport,
    exportPDF,
    updateConfig,
    clearReport
  }
})
