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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      api_tokens: {
        Row: {
          created_at: string
          id: string
          last_used_at: string | null
          name: string
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name: string
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name?: string
          token_hash?: string
          token_prefix?: string
          user_id?: string
        }
        Relationships: []
      }
      cycle_level_unlocks: {
        Row: {
          claimed_at: string | null
          created_at: string
          cycle_id: string
          id: string
          is_claimed: boolean
          level: number
          reward_description_snapshot: string | null
          reward_setting_id: string | null
          reward_title_snapshot: string
          reward_type: string
          unlocked_at: string
          user_id: string
        }
        Insert: {
          claimed_at?: string | null
          created_at?: string
          cycle_id: string
          id?: string
          is_claimed?: boolean
          level: number
          reward_description_snapshot?: string | null
          reward_setting_id?: string | null
          reward_title_snapshot: string
          reward_type: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          created_at?: string
          cycle_id?: string
          id?: string
          is_claimed?: boolean
          level?: number
          reward_description_snapshot?: string | null
          reward_setting_id?: string | null
          reward_title_snapshot?: string
          reward_type?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cycle_level_unlocks_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycle_progress"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cycle_level_unlocks_reward_setting_id_fkey"
            columns: ["reward_setting_id"]
            isOneToOne: false
            referencedRelation: "reward_settings"
            referencedColumns: ["id"]
          },
        ]
      }
      cycle_progress: {
        Row: {
          completed_at: string | null
          created_at: string
          cycle_number: number
          id: string
          is_active: boolean
          points_per_level: number
          started_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          cycle_number?: number
          id?: string
          is_active?: boolean
          points_per_level?: number
          started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          cycle_number?: number
          id?: string
          is_active?: boolean
          points_per_level?: number
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      habit_entries: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          date: string
          habit_id: string
          id: string
          notes: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          date: string
          habit_id: string
          id?: string
          notes?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          date?: string
          habit_id?: string
          id?: string
          notes?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      habits: {
        Row: {
          active_on_weekdays: boolean
          active_on_weekends: boolean
          color: string | null
          description: string | null
          icon: string
          id: string
          is_active: boolean
          name: string
          order_index: number
          user_id: string | null
          value_type: string
        }
        Insert: {
          active_on_weekdays?: boolean
          active_on_weekends?: boolean
          color?: string | null
          description?: string | null
          icon: string
          id: string
          is_active?: boolean
          name: string
          order_index?: number
          user_id?: string | null
          value_type?: string
        }
        Update: {
          active_on_weekdays?: boolean
          active_on_weekends?: boolean
          color?: string | null
          description?: string | null
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          user_id?: string | null
          value_type?: string
        }
        Relationships: []
      }
      reward_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          sort_order: number
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          title: string
          type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_stats: {
        Row: {
          age: number
          bodyweight_lbs: number
          created_at: string
          gender: string
          rating_scale: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          age: number
          bodyweight_lbs: number
          created_at?: string
          gender?: string
          rating_scale?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          age?: number
          bodyweight_lbs?: number
          created_at?: string
          gender?: string
          rating_scale?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workout_exercises: {
        Row: {
          backoff_reps: number | null
          backoff_reps_high: number | null
          backoff_sets: number | null
          backoff_target_weight: number | null
          created_at: string
          exercise_name: string
          id: string
          notes: string | null
          order_index: number
          progression_increment: number | null
          rep_type: string
          reps: number
          reps_high: number | null
          rest_seconds: number | null
          sets: number
          superset_group_id: string | null
          target_weight: number | null
          tier: string
          updated_at: string
          workout_plan_id: string
        }
        Insert: {
          backoff_reps?: number | null
          backoff_reps_high?: number | null
          backoff_sets?: number | null
          backoff_target_weight?: number | null
          created_at?: string
          exercise_name: string
          id?: string
          notes?: string | null
          order_index?: number
          progression_increment?: number | null
          rep_type?: string
          reps: number
          reps_high?: number | null
          rest_seconds?: number | null
          sets: number
          superset_group_id?: string | null
          target_weight?: number | null
          tier?: string
          updated_at?: string
          workout_plan_id: string
        }
        Update: {
          backoff_reps?: number | null
          backoff_reps_high?: number | null
          backoff_sets?: number | null
          backoff_target_weight?: number | null
          created_at?: string
          exercise_name?: string
          id?: string
          notes?: string | null
          order_index?: number
          progression_increment?: number | null
          rep_type?: string
          reps?: number
          reps_high?: number | null
          rest_seconds?: number | null
          sets?: number
          superset_group_id?: string | null
          target_weight?: number | null
          tier?: string
          updated_at?: string
          workout_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercises_workout_plan_id_fkey"
            columns: ["workout_plan_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_plans: {
        Row: {
          created_at: string
          day_name: string
          day_number: number
          id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          day_name: string
          day_number: number
          id?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          day_name?: string
          day_number?: number
          id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      workout_records: {
        Row: {
          actual_reps: number | null
          created_at: string
          current_weight: number
          date_recorded: string
          exercise_name: string
          id: string
          previous_best: number | null
          previous_best_reps: number | null
          rir: number | null
          session_exercise_id: string | null
          session_id: string | null
          set_index: number | null
          set_type: string
          updated_at: string
          user_id: string | null
          workout_plan_id: string
        }
        Insert: {
          actual_reps?: number | null
          created_at?: string
          current_weight: number
          date_recorded?: string
          exercise_name: string
          id?: string
          previous_best?: number | null
          previous_best_reps?: number | null
          rir?: number | null
          session_exercise_id?: string | null
          session_id?: string | null
          set_index?: number | null
          set_type?: string
          updated_at?: string
          user_id?: string | null
          workout_plan_id: string
        }
        Update: {
          actual_reps?: number | null
          created_at?: string
          current_weight?: number
          date_recorded?: string
          exercise_name?: string
          id?: string
          previous_best?: number | null
          previous_best_reps?: number | null
          rir?: number | null
          session_exercise_id?: string | null
          session_id?: string | null
          set_index?: number | null
          set_type?: string
          updated_at?: string
          user_id?: string | null
          workout_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_records_session_owner_fkey"
            columns: [
              "session_id",
              "user_id",
              "workout_plan_id",
              "date_recorded",
            ]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: [
              "id",
              "user_id",
              "workout_plan_id",
              "session_date",
            ]
          },
          {
            foreignKeyName: "workout_records_workout_plan_id_fkey"
            columns: ["workout_plan_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sessions: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          plan_snapshot: Json
          session_date: string
          tier: string
          user_id: string
          workout_plan_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          plan_snapshot: Json
          session_date: string
          tier: string
          user_id: string
          workout_plan_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          plan_snapshot?: Json
          session_date?: string
          tier?: string
          user_id?: string
          workout_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sessions_workout_plan_id_fkey"
            columns: ["workout_plan_id"]
            isOneToOne: false
            referencedRelation: "workout_plans"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      copy_workout_tier: {
        Args: {
          p_plan_id: string
          p_source_tier: string
          p_target_tier: string
        }
        Returns: undefined
      }
      import_workout_tier: {
        Args: {
          p_exercises: Json
          p_expected: Json
          p_mode: string
          p_plan_id: string
          p_tier: string
        }
        Returns: number
      }
      reorder_workout_exercises: {
        Args: { p_ordered_ids: string[]; p_plan_id: string; p_tier: string }
        Returns: undefined
      }
      save_workout_session_set_with_rir: {
        Args: {
          p_actual_reps: number | null
          p_exercise_id: string
          p_session_id: string
          p_set_index: number
          p_set_type: string
          p_weight: number | null
          p_rir: number | null
        }
        Returns: undefined
      }
      save_workout_session_set: {
        Args: {
          p_actual_reps: number
          p_exercise_id: string
          p_session_id: string
          p_set_index: number
          p_set_type: string
          p_weight: number
        }
        Returns: undefined
      }
      set_workout_session_completed: {
        Args: { p_completed: boolean; p_session_id: string }
        Returns: undefined
      }
      start_workout_session: {
        Args: { p_date: string; p_plan_id: string; p_tier: string }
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
