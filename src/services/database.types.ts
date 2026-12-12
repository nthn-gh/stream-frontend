export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details: Json
          id: string
          target_id: string | null
          target_type: string
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      alerts: {
        Row: {
          created_at: string
          id: string
          message: string
          patient_id: string
          priority: string
          resolved: boolean | null
          resolved_at: string | null
          type: string
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          patient_id: string
          priority: string
          resolved?: boolean | null
          resolved_at?: string | null
          type: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          patient_id?: string
          priority?: string
          resolved?: boolean | null
          resolved_at?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_plans: {
        Row: {
          created_at: string
          end_date: string
          id: string
          name: string
          patient_id: string
          start_date: string
          status: string | null
          therapist_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          name: string
          patient_id: string
          start_date: string
          status?: string | null
          therapist_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          name?: string
          patient_id?: string
          start_date?: string
          status?: string | null
          therapist_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_plans_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_plans_therapist_id_fkey"
            columns: ["therapist_id"]
            isOneToOne: false
            referencedRelation: "therapist_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          category: string
          created_at: string
          demo_url: string | null
          description: string | null
          difficulty: string
          duration_minutes: number | null
          duration_seconds: number | null
          id: string
          instructions: string | null
          name: string
          target_joints: string[] | null
          thumbnail_url: string | null
          video_url: string | null
        }
        Insert: {
          category: string
          created_at?: string
          demo_url?: string | null
          description?: string | null
          difficulty: string
          duration_minutes?: number | null
          duration_seconds?: number | null
          id?: string
          instructions?: string | null
          name: string
          target_joints?: string[] | null
          thumbnail_url?: string | null
          video_url?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          demo_url?: string | null
          description?: string | null
          difficulty?: string
          duration_minutes?: number | null
          duration_seconds?: number | null
          id?: string
          instructions?: string | null
          name?: string
          target_joints?: string[] | null
          thumbnail_url?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          read_at: string | null
          receiver_id: string
          sender_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          read_at?: string | null
          receiver_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          read_at?: string | null
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          read: boolean | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          read?: boolean | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          read?: boolean | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          adherence_rate: number | null
          age: number | null
          avatar_url: string | null
          avg_accuracy: number | null
          claim_code: string | null
          condition: string | null
          created_at: string
          current_streak: number | null
          email: string
          enrolled_date: string | null
          haptic_feedback_enabled: boolean
          high_contrast_enabled: boolean
          id: string
          large_text_enabled: boolean
          last_session: string | null
          name: string
          reminders_enabled: boolean
          session_summaries_enabled: boolean
          status: string | null
          stroke_type: string | null
          stroke_type_code: string | null
          stroke_type_other: string | null
          therapist_id: string | null
          therapist_messages_enabled: boolean
          total_sessions: number | null
          updated_at: string
          user_id: string | null
          voice_guidance_enabled: boolean
          weekly_reports_enabled: boolean
        }
        Insert: {
          adherence_rate?: number | null
          age?: number | null
          avatar_url?: string | null
          avg_accuracy?: number | null
          claim_code?: string | null
          condition?: string | null
          created_at?: string
          current_streak?: number | null
          email: string
          enrolled_date?: string | null
          haptic_feedback_enabled?: boolean
          high_contrast_enabled?: boolean
          id?: string
          large_text_enabled?: boolean
          last_session?: string | null
          name: string
          reminders_enabled?: boolean
          session_summaries_enabled?: boolean
          status?: string | null
          stroke_type?: string | null
          stroke_type_code?: string | null
          stroke_type_other?: string | null
          therapist_id?: string | null
          therapist_messages_enabled?: boolean
          total_sessions?: number | null
          updated_at?: string
          user_id?: string | null
          voice_guidance_enabled?: boolean
          weekly_reports_enabled?: boolean
        }
        Update: {
          adherence_rate?: number | null
          age?: number | null
          avatar_url?: string | null
          avg_accuracy?: number | null
          claim_code?: string | null
          condition?: string | null
          created_at?: string
          current_streak?: number | null
          email?: string
          enrolled_date?: string | null
          haptic_feedback_enabled?: boolean
          high_contrast_enabled?: boolean
          id?: string
          large_text_enabled?: boolean
          last_session?: string | null
          name?: string
          reminders_enabled?: boolean
          session_summaries_enabled?: boolean
          status?: string | null
          stroke_type?: string | null
          stroke_type_code?: string | null
          stroke_type_other?: string | null
          therapist_id?: string | null
          therapist_messages_enabled?: boolean
          total_sessions?: number | null
          updated_at?: string
          user_id?: string | null
          voice_guidance_enabled?: boolean
          weekly_reports_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "patients_therapist_id_fkey"
            columns: ["therapist_id"]
            isOneToOne: false
            referencedRelation: "therapist_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patients_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_exercises: {
        Row: {
          difficulty: string | null
          duration_minutes: number | null
          duration_seconds: number | null
          exercise_id: string
          id: string
          order: number | null
          plan_id: string
          reps: number | null
          rom_max_degrees: number | null
          rom_min_degrees: number | null
          sets: number | null
          special_instructions: string | null
        }
        Insert: {
          difficulty?: string | null
          duration_minutes?: number | null
          duration_seconds?: number | null
          exercise_id: string
          id?: string
          order?: number | null
          plan_id: string
          reps?: number | null
          rom_max_degrees?: number | null
          rom_min_degrees?: number | null
          sets?: number | null
          special_instructions?: string | null
        }
        Update: {
          difficulty?: string | null
          duration_minutes?: number | null
          duration_seconds?: number | null
          exercise_id?: string
          id?: string
          order?: number | null
          plan_id?: string
          reps?: number | null
          rom_max_degrees?: number | null
          rom_min_degrees?: number | null
          sets?: number | null
          special_instructions?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_exercises_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "exercise_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      progress_metrics: {
        Row: {
          adherence_percent: number | null
          balance_score: number | null
          created_at: string
          date: string
          id: string
          patient_id: string
          rom_degrees: number | null
          strength_score: number | null
        }
        Insert: {
          adherence_percent?: number | null
          balance_score?: number | null
          created_at?: string
          date?: string
          id?: string
          patient_id: string
          rom_degrees?: number | null
          strength_score?: number | null
        }
        Update: {
          adherence_percent?: number | null
          balance_score?: number | null
          created_at?: string
          date?: string
          id?: string
          patient_id?: string
          rom_degrees?: number | null
          strength_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "progress_metrics_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      session_logs: {
        Row: {
          accuracy_score: number | null
          created_at: string
          exercise_id: string
          id: string
          notes: string | null
          range_of_motion: number | null
          reps_completed: number | null
          session_id: string
          validation_reason: string | null
          validation_status: string | null
        }
        Insert: {
          accuracy_score?: number | null
          created_at?: string
          exercise_id: string
          id?: string
          notes?: string | null
          range_of_motion?: number | null
          reps_completed?: number | null
          session_id: string
          validation_reason?: string | null
          validation_status?: string | null
        }
        Update: {
          accuracy_score?: number | null
          created_at?: string
          exercise_id?: string
          id?: string
          notes?: string | null
          range_of_motion?: number | null
          reps_completed?: number | null
          session_id?: string
          validation_reason?: string | null
          validation_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "session_logs_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_notes: {
        Row: {
          created_at: string
          id: string
          note: string
          patient_id: string
          session_id: string | null
          therapist_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          note: string
          patient_id: string
          session_id?: string | null
          therapist_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string
          patient_id?: string
          session_id?: string | null
          therapist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_notes_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_notes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_notes_therapist_id_fkey"
            columns: ["therapist_id"]
            isOneToOne: false
            referencedRelation: "therapist_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      // Hand-written until types are regenerated from the live schema.
      session_videos: {
        Row: {
          session_id: string
          patient_id: string
          storage_path: string
          duration_ms: number
          size_bytes: number
          width: number
          height: number
          consent_version: string
          created_at: string
          expires_at: string
        }
        Insert: {
          session_id: string
          patient_id: string
          storage_path: string
          duration_ms: number
          size_bytes: number
          width: number
          height: number
          consent_version?: string
          created_at?: string
          expires_at?: string
        }
        Update: {
          session_id?: string
          patient_id?: string
          storage_path?: string
          duration_ms?: number
          size_bytes?: number
          width?: number
          height?: number
          consent_version?: string
          created_at?: string
          expires_at?: string
        }
        Relationships: [{
          foreignKeyName: "session_videos_session_id_fkey"
          columns: ["session_id"]
          isOneToOne: true
          referencedRelation: "sessions"
          referencedColumns: ["id"]
        }]
      }
      // Hand-written until types are regenerated from the live schema.
      session_replays: {
        Row: {
          session_id: string
          schema_version: number
          consent_version: string
          consented_at: string
          model_name: string
          frame_count: number
          duration_ms: number
          payload: Json
          created_at: string
          expires_at: string
        }
        Insert: {
          session_id: string
          schema_version?: number
          consent_version: string
          consented_at: string
          model_name: string
          frame_count: number
          duration_ms: number
          payload: Json
          created_at?: string
          expires_at?: string
        }
        Update: {
          session_id?: string
          schema_version?: number
          consent_version?: string
          consented_at?: string
          model_name?: string
          frame_count?: number
          duration_ms?: number
          payload?: Json
          created_at?: string
          expires_at?: string
        }
        Relationships: [{
          foreignKeyName: "session_replays_session_id_fkey"
          columns: ["session_id"]
          isOneToOne: true
          referencedRelation: "sessions"
          referencedColumns: ["id"]
        }]
      }
      sessions: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_seconds: number | null
          exercise_id: string | null
          id: string
          notes: string | null
          patient_id: string
          plan_id: string | null
          reps_completed: number | null
          started_at: string | null
          status: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          exercise_id?: string | null
          id?: string
          notes?: string | null
          patient_id: string
          plan_id?: string | null
          reps_completed?: number | null
          started_at?: string | null
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          exercise_id?: string | null
          id?: string
          notes?: string | null
          patient_id?: string
          plan_id?: string | null
          reps_completed?: number | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "exercise_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      therapist_profiles: {
        Row: {
          avatar_url: string | null
          clinic_name: string | null
          created_at: string
          date_format: string
          deactivated_at: string | null
          email_alerts: boolean
          id: string
          in_app_alerts: boolean
          is_active: boolean
          license_number: string | null
          name: string
          session_reminders_enabled: boolean
          time_format: string
          updated_at: string
          user_id: string
          verification_status: string
          verified_at: string | null
          verified_by: string | null
          weekly_summary: boolean
        }
        Insert: {
          avatar_url?: string | null
          clinic_name?: string | null
          created_at?: string
          date_format?: string
          deactivated_at?: string | null
          email_alerts?: boolean
          id?: string
          in_app_alerts?: boolean
          is_active?: boolean
          license_number?: string | null
          name: string
          session_reminders_enabled?: boolean
          time_format?: string
          updated_at?: string
          user_id: string
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
          weekly_summary?: boolean
        }
        Update: {
          avatar_url?: string | null
          clinic_name?: string | null
          created_at?: string
          date_format?: string
          deactivated_at?: string | null
          email_alerts?: boolean
          id?: string
          in_app_alerts?: boolean
          is_active?: boolean
          license_number?: string | null
          name?: string
          session_reminders_enabled?: boolean
          time_format?: string
          updated_at?: string
          user_id?: string
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
          weekly_summary?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "therapist_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "therapist_profiles_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          role: string
          role_claimed: boolean
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          role?: string
          role_claimed?: boolean
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          role?: string
          role_claimed?: boolean
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _audit: {
        Args: {
          p_action: string
          p_details: Json
          p_target_id: string
          p_target_type: string
        }
        Returns: undefined
      }
      admin_assign_patient: {
        Args: { p_patient_id: string; p_therapist_id: string }
        Returns: undefined
      }
      admin_list_patients: {
        Args: never
        Returns: {
          enrolled_date: string
          has_account: boolean
          id: string
          last_session: string
          name: string
          status: string
          therapist_id: string
          therapist_name: string
        }[]
      }
      admin_list_users: {
        Args: never
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          last_sign_in_at: string
          role: string
          therapist_profile_id: string
          verification_status: string
        }[]
      }
      admin_message_stats: { Args: never; Returns: Json }
      admin_overview: { Args: { p_stuck_after?: string }; Returns: Json }
      admin_provision_therapist: {
        Args: {
          p_clinic_name?: string
          p_license_number?: string
          p_name: string
          p_user_id: string
          p_verify?: boolean
        }
        Returns: string
      }
      admin_set_therapist_active: {
        Args: { p_active: boolean; p_reason?: string; p_therapist_id: string }
        Returns: undefined
      }
      admin_set_therapist_verification: {
        Args: { p_note?: string; p_status: string; p_therapist_id: string }
        Returns: undefined
      }
      assign_plan_exercise: {
        Args: {
          p_exercise_id: string
          p_patient_id: string
          p_reps: number
          p_rom_max?: number
          p_rom_min?: number
          p_sets: number
        }
        Returns: { plan_id: string; plan_name: string }[]
      }
      can_message_user: { Args: { p_other: string }; Returns: boolean }
      claim_patient_record: {
        Args: { p_code: string; p_email: string }
        Returns: string
      }
      create_low_accuracy_alert: {
        Args: { p_patient_id: string; p_threshold?: number }
        Returns: undefined
      }
      create_missed_session_alerts: { Args: never; Returns: undefined }
      current_therapist_id: { Args: never; Returns: string }
      get_my_therapist: {
        Args: never
        Returns: {
          full_name: string
          user_id: string
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      recalculate_patient_stats: {
        Args: { p_patient_id: string }
        Returns: undefined
      }
      update_patient_stroke_type: {
        Args: {
          p_patient_id: string
          p_stroke_type_code: string
          p_stroke_type_other?: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
