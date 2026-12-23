import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { loadRecords } from '@/reports/records'
import { buildReport, type ProgressReport } from '@/reports/model'

export const useReportStore = defineStore('report', () => {
  const auth = useAuthStore()
  const data = shallowRef<ProgressReport | null>(null)
  const isGenerating = ref(false)
  const isExporting = ref(false)
  const error = ref('')
  let generation = 0

  function clearReport() {
    generation++
    data.value = null
    error.value = ''
    isGenerating.value = false
  }

  async function generateReport(patientId: string, start: string, end: string) {
    clearReport()
    const request = generation
    const therapist = auth.therapistProfile
    if (!therapist || auth.therapistAccess !== 'active') {
      error.value = 'An active therapist profile is required.'
      return
    }
    if (!patientId || !start || !end || start > end) {
      error.value = 'Choose a patient and a valid date range.'
      return
    }
    isGenerating.value = true
    try {
      const records = await loadRecords(patientId, therapist.id, start, end)
      if (
        request === generation &&
        auth.therapistProfile?.id === therapist.id &&
        auth.therapistAccess === 'active'
      ) {
        data.value = buildReport(records, therapist)
      }
    } catch {
      if (request === generation)
        error.value = 'Could not load the complete report. Please try again.'
    } finally {
      if (request === generation) isGenerating.value = false
    }
  }

  async function exportPDF() {
    const snapshot = data.value
    if (!snapshot || isExporting.value) return
    isExporting.value = true
    error.value = ''
    try {
      const { createReportPdf } = await import('@/reports/pdf')
      const document = await createReportPdf(snapshot)
      if (
        data.value !== snapshot ||
        auth.therapistProfile?.id !== snapshot.therapistId ||
        auth.therapistAccess !== 'active'
      )
        return
      const filename = snapshot.patient.name.trim().replace(/[\s\\/:*?"<>|]+/g, '_')
      document.save(`STREAM_Report_${filename}_${snapshot.reference}.pdf`)
    } catch {
      if (data.value === snapshot)
        error.value = 'Could not create the PDF. Please try downloading again.'
    } finally {
      isExporting.value = false
    }
  }

  return { data, isGenerating, isExporting, error, generateReport, exportPDF, clearReport }
})
