// STREAM Therapist Dashboard - Supabase Client

import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables. Please check your .env file.')
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
})

// Helper function to get current session
export const getSession = async () => {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

// Helper function to get current user
export const getCurrentUser = async () => {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return data.user
}

// Helper to check if user is authenticated
export const isAuthenticated = async () => {
  const session = await getSession()
  return !!session
}

export default supabase

// Verify with a separate, memory-only client. An incorrect password must never replace the
// active session, even if the project's optional current-password requirement is disabled.
export async function verifyCurrentPassword(email: string, password: string, userId: string) {
  const verifier = createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'stream-password-check',
    },
  })
  const { data, error } = await verifier.auth.signInWithPassword({ email, password })
  if (error || !data.session) return false
  try {
    return data.user.id === userId
  } finally {
    // Never revoke the user's portal session or sessions on other devices.
    await verifier.auth.signOut({ scope: 'local' })
  }
}
