import { resolve } from 'node:path'
import { expect, type Page } from '@playwright/test'

export const authFiles = {
  admin: resolve(import.meta.dirname, '.auth/admin.json'),
  therapist: resolve(import.meta.dirname, '.auth/therapist.json'),
}

export const demoTherapist = 'Dr. Demo Therapist'

const supabaseOrigin = 'https://bxunyqjcjpfarjcywmlx.supabase.co'

interface SupabaseCall {
  timestamp: string
  method: string
  path: string
  status: number
}

export function recordSupabaseResponses(...pages: Page[]) {
  const calls: SupabaseCall[] = []

  for (const page of pages) {
    page.on('response', (response) => {
      const url = new URL(response.url())
      if (url.origin !== supabaseOrigin) return

      calls.push({
        timestamp: new Date().toISOString(),
        method: response.request().method(),
        path: url.pathname,
        status: response.status(),
      })
    })
  }

  return {
    get count() {
      return calls.length
    },
    since(index: number) {
      return calls.slice(index).map(({ method, path, status }) => ({ method, path, status }))
    },
    async expectCall(
      path: string,
      after: string,
      statuses: readonly number[] = [200, 201, 204],
      method = 'POST',
    ) {
      let call: SupabaseCall | undefined
      await expect.poll(() => {
        call = calls.find((entry) =>
          entry.timestamp > after && entry.method === method && entry.path === path,
        )
        return call !== undefined
      }, { message: `Expected ${method} ${path} after ${after}` }).toBe(true)

      expect(statuses, `${method} ${path} returned HTTP ${call?.status}`).toContain(call?.status)
    },
  }
}
