import { computed } from 'vue'
import { useAuthStore } from '@/stores/authStore'

type DisplayPreferences = { date_format?: string | null; time_format?: string | null }
type DateInput = Date | string | null | undefined

// Date-only fields (enrolment and plan boundaries) are calendar days, never UTC instants.
export function createPortalDates(profile?: DisplayPreferences | null, timeZone?: string) {
  const format = profile?.date_format
  const locale = format === 'DD/MM/YYYY' ? 'en-GB' : format === 'YYYY-MM-DD' ? 'sv-SE' : 'en-US'
  const numeric = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].includes(format ?? '')
  const dateOptions: Intl.DateTimeFormatOptions = {
    timeZone,
    year: 'numeric',
    month: numeric ? '2-digit' : 'short',
    day: numeric ? '2-digit' : 'numeric',
  }
  const full = new Intl.DateTimeFormat(locale, dateOptions)
  const compact = new Intl.DateTimeFormat(locale, { ...dateOptions, year: undefined })
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: profile?.time_format === '24h' ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: profile?.time_format === '24h' ? 'h23' : 'h12',
  })
  function formatValue(value: DateInput, formatter: Intl.DateTimeFormat) {
    if (!value) return '—'
    const date =
      value instanceof Date
        ? value
        : new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00' : value)
    return Number.isFinite(date.getTime()) ? formatter.format(date) : '—'
  }
  const dateText = (value: DateInput) => formatValue(value, full)
  const shortDateText = (value: DateInput) => formatValue(value, compact)
  const timeText = (value: DateInput) => formatValue(value, clock)
  const dateTimeText = (value: DateInput) =>
    value ? dateText(value) + ', ' + timeText(value) : '—'
  return { dateText, shortDateText, timeText, dateTimeText }
}

export function usePortalDates(timeZone?: string) {
  const auth = useAuthStore()
  const dates = computed(() => createPortalDates(auth.therapistProfile, timeZone))
  return {
    dateText: (v: DateInput) => dates.value.dateText(v),
    timeText: (v: DateInput) => dates.value.timeText(v),
    shortDateText: (v: DateInput) => dates.value.shortDateText(v),
    dateTimeText: (v: DateInput) => dates.value.dateTimeText(v),
  }
}
