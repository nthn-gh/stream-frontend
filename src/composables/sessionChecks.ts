export type PersonCheck = 'ok' | 'other_person' | 'not_visible' | 'mixed' | 'unavailable' | null

export interface SessionChecks {
  personCheck: PersonCheck
  otherPersonSeconds: number | null
  notVisibleSeconds: number | null
  tooFast: number | null
  cue: string
}

function seconds(value: string): number | null {
  if (!/^(0|[1-9]\d*)$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : null
}

/** Only the first line is coaching text. Unrecognized or malformed metadata is never displayed. */
export function parseSessionChecks(notes: string | null | undefined): SessionChecks {
  const lines = typeof notes === 'string' ? notes.split(/\r?\n/) : []
  const first = lines[0]?.trim() ?? ''
  const result: SessionChecks = {
    personCheck: null,
    otherPersonSeconds: null,
    notVisibleSeconds: null,
    tooFast: null,
    cue: /^[a-z_]+=/.test(first) ? '' : first,
  }
  for (const line of lines.slice(1).concat(result.cue ? [] : first)) {
    if (line.startsWith('too_fast=')) {
      const count = seconds(line.slice('too_fast='.length))
      if (count !== null) result.tooFast = count
    } else if (line.startsWith('person_check=')) {
      const value = line.slice('person_check='.length)
      if (value === 'ok' || value === 'unavailable') {
        result.personCheck = value
        result.otherPersonSeconds = null
        result.notVisibleSeconds = null
        continue
      }
      const parts = value.split(',')
      if (parts.length > 2) continue
      let other: number | null = null
      let absent: number | null = null
      let valid = true
      for (const part of parts) {
        const match = /^(multiple|none):(0|[1-9]\d*)$/.exec(part)
        const duration = match ? seconds(match[2]!) : null
        if (duration === null || (match?.[1] === 'multiple' ? other !== null : absent !== null)) {
          valid = false
          break
        }
        if (match?.[1] === 'multiple') other = duration
        else absent = duration
      }
      if (!valid || (other === null && absent === null)) continue
      result.otherPersonSeconds = other
      result.notVisibleSeconds = absent
      result.personCheck = other !== null && absent !== null ? 'mixed' : other !== null ? 'other_person' : 'not_visible'
    }
  }
  return result
}

export interface CheckBadge {
  label: string
  title: string
  variant: 'success' | 'warning' | 'neutral' | 'info'
}

export function sessionCheckBadges(checks: SessionChecks): CheckBadge[] {
  const badges: CheckBadge[] = []
  if (checks.personCheck === 'ok') {
    badges.push({ label: 'One person ✓', title: 'One face was in view during reps', variant: 'success' })
  } else if (checks.personCheck === 'unavailable') {
    badges.push({ label: 'Person check unavailable', title: 'The app could not check how many faces were in view during reps', variant: 'neutral' })
  } else {
    if (checks.otherPersonSeconds !== null) badges.push({
      label: `Someone else in view · ${checks.otherPersonSeconds} s`,
      title: `Another face was in view for ${checks.otherPersonSeconds} seconds during reps`,
      variant: 'warning',
    })
    if (checks.notVisibleSeconds !== null) badges.push({
      label: `Patient not visible · ${checks.notVisibleSeconds} s`,
      title: `No face was visible for ${checks.notVisibleSeconds} seconds during reps`,
      variant: 'warning',
    })
  }
  if (checks.tooFast !== null && checks.tooFast > 0) badges.push({
    label: `Too fast ×${checks.tooFast}`,
    title: `${checks.tooFast} reps were rejected because the movement was too fast`,
    variant: 'info',
  })
  return badges
}
