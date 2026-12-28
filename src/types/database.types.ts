// Hand-written to exactly match supabase/migrations/0001-0021.
// Docker wasn't available locally to run `supabase gen types` (which shells
// out to a container for introspection), so this was built directly from
// the migration SQL instead of the live database. If Docker becomes
// available later, regenerate with:
//   npx supabase gen types typescript --db-url "$SUPABASE_DB_URL" --schema public > src/types/database.types.ts
// That CLI output also fills in `Relationships` metadata (used for typed
// nested `.select('*, other_table(*)')` embeds), which is left as `[]` here.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          role: Database['public']['Enums']['member_role']
          full_name: string
          email: string
          phone: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          has_seen_ted_tour: boolean
          health_consent: boolean | null
          health_consent_at: string | null
          track_body_metrics: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          role?: Database['public']['Enums']['member_role']
          full_name: string
          email: string
          phone?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          has_seen_ted_tour?: boolean
          health_consent?: boolean | null
          health_consent_at?: string | null
          track_body_metrics?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          role?: Database['public']['Enums']['member_role']
          full_name?: string
          email?: string
          phone?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          has_seen_ted_tour?: boolean
          health_consent?: boolean | null
          health_consent_at?: string | null
          track_body_metrics?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      membership_plans: {
        Row: {
          id: string
          code: string
          name: string
          price_pence: number
          billing_type: string
          sessions_per_week: number | null
          sessions_per_month: number | null
          credit_pack_size: number | null
          programme_length_days: number | null
          is_active: boolean
          stripe_product_name: string | null
          allowed_template_codes: string[] | null
        }
        Insert: {
          id?: string
          code: string
          name: string
          price_pence: number
          billing_type: string
          sessions_per_week?: number | null
          sessions_per_month?: number | null
          credit_pack_size?: number | null
          programme_length_days?: number | null
          is_active?: boolean
          stripe_product_name?: string | null
          allowed_template_codes?: string[] | null
        }
        Update: {
          id?: string
          code?: string
          name?: string
          price_pence?: number
          billing_type?: string
          sessions_per_week?: number | null
          sessions_per_month?: number | null
          credit_pack_size?: number | null
          programme_length_days?: number | null
          is_active?: boolean
          stripe_product_name?: string | null
          allowed_template_codes?: string[] | null
        }
        Relationships: []
      }
      member_memberships: {
        Row: {
          id: string
          member_id: string
          plan_id: string
          status: Database['public']['Enums']['membership_status']
          started_at: string
          current_period_end: string | null
          stripe_subscription_id: string | null
          stripe_checkout_session_id: string | null
          stripe_customer_id: string | null
          gocardless_subscription_id: string | null
          extension_days: number
          created_at: string
        }
        Insert: {
          id?: string
          member_id: string
          plan_id: string
          status?: Database['public']['Enums']['membership_status']
          started_at?: string
          current_period_end?: string | null
          stripe_subscription_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          gocardless_subscription_id?: string | null
          extension_days?: number
          created_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          plan_id?: string
          status?: Database['public']['Enums']['membership_status']
          started_at?: string
          current_period_end?: string | null
          stripe_subscription_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          gocardless_subscription_id?: string | null
          extension_days?: number
          created_at?: string
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          id: string
          member_id: string
          delta: number
          reason: string
          related_booking_id: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          member_id: string
          delta: number
          reason: string
          related_booking_id?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          delta?: number
          reason?: string
          related_booking_id?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      session_templates: {
        Row: {
          id: string
          code: string
          name: string
          description: string | null
          default_duration_minutes: number
          default_capacity: number
          is_active: boolean
        }
        Insert: {
          id?: string
          code: string
          name: string
          description?: string | null
          default_duration_minutes?: number
          default_capacity?: number
          is_active?: boolean
        }
        Update: {
          id?: string
          code?: string
          name?: string
          description?: string | null
          default_duration_minutes?: number
          default_capacity?: number
          is_active?: boolean
        }
        Relationships: []
      }
      sessions: {
        Row: {
          id: string
          template_id: string
          coach_id: string
          session_date: string
          start_time: string
          duration_minutes: number
          capacity: number
          status: Database['public']['Enums']['session_status']
          created_at: string
        }
        Insert: {
          id?: string
          template_id: string
          coach_id: string
          session_date: string
          start_time: string
          duration_minutes: number
          capacity: number
          status?: Database['public']['Enums']['session_status']
          created_at?: string
        }
        Update: {
          id?: string
          template_id?: string
          coach_id?: string
          session_date?: string
          start_time?: string
          duration_minutes?: number
          capacity?: number
          status?: Database['public']['Enums']['session_status']
          created_at?: string
        }
        Relationships: []
      }
      session_plans: {
        Row: {
          id: string
          session_id: string
          block_id: string | null
          plan_text: string
          is_published: boolean
          created_by: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          session_id: string
          block_id?: string | null
          plan_text: string
          is_published?: boolean
          created_by: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          session_id?: string
          block_id?: string | null
          plan_text?: string
          is_published?: boolean
          created_by?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
          from_waitlist: boolean
        }
        Insert: {
          id?: string
          session_id: string
          member_id: string
          status?: Database['public']['Enums']['booking_status']
          booked_at?: string
          cancelled_at?: string | null
          credit_ledger_id?: string | null
          invited_by?: string | null
          invite_expires_at?: string | null
          from_waitlist?: boolean
        }
        Update: {
          id?: string
          session_id?: string
          member_id?: string
          status?: Database['public']['Enums']['booking_status']
          booked_at?: string
          cancelled_at?: string | null
          credit_ledger_id?: string | null
          invited_by?: string | null
          invite_expires_at?: string | null
          from_waitlist?: boolean
        }
        Relationships: []
      }
      waitlist_entries: {
        Row: {
          id: string
          session_id: string
          member_id: string
          buddy_member_id: string | null
          position: number
          status: Database['public']['Enums']['waitlist_status']
          offered_at: string | null
          offer_expires_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          member_id: string
          buddy_member_id?: string | null
          position: number
          status?: Database['public']['Enums']['waitlist_status']
          offered_at?: string | null
          offer_expires_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          session_id?: string
          member_id?: string
          buddy_member_id?: string | null
          position?: number
          status?: Database['public']['Enums']['waitlist_status']
          offered_at?: string | null
          offer_expires_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      readiness_checkins: {
        Row: {
          id: string
          member_id: string
          session_id: string
          feeling: string
          pain_area: string | null
          sleep_quality: string | null
          submitted_at: string
        }
        Insert: {
          id?: string
          member_id: string
          session_id: string
          feeling: string
          pain_area?: string | null
          sleep_quality?: string | null
          submitted_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          session_id?: string
          feeling?: string
          pain_area?: string | null
          sleep_quality?: string | null
          submitted_at?: string
        }
        Relationships: []
      }
      session_notes: {
        Row: {
          id: string
          session_id: string
          member_id: string
          coach_id: string
          tags: string[]
          note_text: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          session_id: string
          member_id: string
          coach_id: string
          tags?: string[]
          note_text?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          session_id?: string
          member_id?: string
          coach_id?: string
          tags?: string[]
          note_text?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      session_feedback_skips: {
        Row: {
          session_id: string
          member_id: string
          created_at: string
        }
        Insert: {
          session_id: string
          member_id: string
          created_at?: string
        }
        Update: {
          session_id?: string
          member_id?: string
          created_at?: string
        }
        Relationships: []
      }
      session_feedback: {
        Row: {
          id: string
          session_id: string
          member_id: string
          class_rating: number
          coach_rating: number | null
          effort_rating: number
          experience_rating: number | null
          feeling_rating: number | null
          comment: string | null
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          member_id: string
          class_rating: number
          coach_rating?: number | null
          effort_rating: number
          experience_rating?: number | null
          feeling_rating?: number | null
          comment?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          session_id?: string
          member_id?: string
          class_rating?: number
          coach_rating?: number | null
          effort_rating?: number
          experience_rating?: number | null
          feeling_rating?: number | null
          comment?: string | null
          created_at?: string
        }
        Relationships: []
      }
      challenges: {
        Row: {
          id: string
          title: string
          description: string | null
          type: Database['public']['Enums']['challenge_type']
          is_open: boolean
          target_value: number
          starts_at: string
          ends_at: string
          created_by: string
          created_at: string
        }
        Insert: {
          id?: string
          title: string
          description?: string | null
          type: Database['public']['Enums']['challenge_type']
          is_open?: boolean
          target_value: number
          starts_at: string
          ends_at: string
          created_by: string
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string | null
          type?: Database['public']['Enums']['challenge_type']
          is_open?: boolean
          target_value?: number
          starts_at?: string
          ends_at?: string
          created_by?: string
          created_at?: string
        }
        Relationships: []
      }
      challenge_participants: {
        Row: {
          id: string
          challenge_id: string
          member_id: string
          progress_value: number
          joined_at: string
        }
        Insert: {
          id?: string
          challenge_id: string
          member_id: string
          progress_value?: number
          joined_at?: string
        }
        Update: {
          id?: string
          challenge_id?: string
          member_id?: string
          progress_value?: number
          joined_at?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          id: string
          title: string
          description: string | null
          event_type: Database['public']['Enums']['event_type']
          event_date: string | null
          location: string | null
          registration_url: string | null
          is_paid: boolean
          created_by: string
          created_at: string
        }
        Insert: {
          id?: string
          title: string
          description?: string | null
          event_type: Database['public']['Enums']['event_type']
          event_date?: string | null
          location?: string | null
          registration_url?: string | null
          is_paid?: boolean
          created_by: string
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string | null
          event_type?: Database['public']['Enums']['event_type']
          event_date?: string | null
          location?: string | null
          registration_url?: string | null
          is_paid?: boolean
          created_by?: string
          created_at?: string
        }
        Relationships: []
      }
      event_interests: {
        Row: {
          id: string
          event_id: string
          member_id: string
          created_at: string
        }
        Insert: {
          id?: string
          event_id: string
          member_id: string
          created_at?: string
        }
        Update: {
          id?: string
          event_id?: string
          member_id?: string
          created_at?: string
        }
        Relationships: []
      }
      coach_ted_knowledge_base: {
        Row: {
          id: string
          category: string
          content: string
          embedding: number[] | null
          created_by: string
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category: string
          content: string
          embedding?: number[] | null
          created_by: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          category?: string
          content?: string
          embedding?: number[] | null
          created_by?: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      coach_ted_qa_cache: {
        Row: {
          id: string
          question: string
          question_embedding: number[] | null
          answer: string
          sources: Json
          hit_count: number
          is_pinned: boolean
          is_flagged: boolean
          created_at: string
          last_served_at: string | null
        }
        Insert: {
          id?: string
          question: string
          question_embedding?: number[] | null
          answer: string
          sources?: Json
          hit_count?: number
          is_pinned?: boolean
          is_flagged?: boolean
          created_at?: string
          last_served_at?: string | null
        }
        Update: {
          id?: string
          question?: string
          question_embedding?: number[] | null
          answer?: string
          sources?: Json
          hit_count?: number
          is_pinned?: boolean
          is_flagged?: boolean
          created_at?: string
          last_served_at?: string | null
        }
        Relationships: []
      }
      coach_ted_conversations: {
        Row: {
          id: string
          member_id: string
          question: string
          answer: string
          matched_qa_cache_id: string | null
          was_served_from_cache: boolean
          created_at: string
          member_rating: "up" | "down" | null
          member_rating_reason: string | null
          rated_at: string | null
          removed_items: string[]
          owner_reviewed_at: string | null
        }
        Insert: {
          id?: string
          member_id: string
          question: string
          answer: string
          matched_qa_cache_id?: string | null
          was_served_from_cache?: boolean
          created_at?: string
          member_rating?: "up" | "down" | null
          member_rating_reason?: string | null
          rated_at?: string | null
          removed_items?: string[]
          owner_reviewed_at?: string | null
        }
        Update: {
          id?: string
          member_id?: string
          question?: string
          answer?: string
          matched_qa_cache_id?: string | null
          was_served_from_cache?: boolean
          created_at?: string
          member_rating?: "up" | "down" | null
          member_rating_reason?: string | null
          rated_at?: string | null
          removed_items?: string[]
          owner_reviewed_at?: string | null
        }
        Relationships: []
      }
      habit_definitions: {
        Row: {
          id: string
          name: string
          sort_order: number
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          sort_order?: number
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          sort_order?: number
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      habit_logs: {
        Row: {
          id: string
          member_id: string
          habit_id: string
          log_date: string
          completed_at: string
        }
        Insert: {
          id?: string
          member_id: string
          habit_id: string
          log_date: string
          completed_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          habit_id?: string
          log_date?: string
          completed_at?: string
        }
        Relationships: []
      }
      body_metrics: {
        Row: {
          id: string
          member_id: string
          weight_kg: number | null
          waist_cm: number | null
          hip_cm: number | null
          body_fat_pct: number | null
          recorded_at: string
        }
        Insert: {
          id?: string
          member_id: string
          weight_kg?: number | null
          waist_cm?: number | null
          hip_cm?: number | null
          body_fat_pct?: number | null
          recorded_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          weight_kg?: number | null
          waist_cm?: number | null
          hip_cm?: number | null
          body_fat_pct?: number | null
          recorded_at?: string
        }
        Relationships: []
      }
      session_segments: {
        Row: {
          id: string
          session_id: string
          type: Database['public']['Enums']['segment_type']
          label: string | null
          default_rounds: number | null
          is_scored: boolean
          text_content: string | null
          score_type: string
          sort_order: number
        }
        Insert: {
          id?: string
          session_id: string
          type: Database['public']['Enums']['segment_type']
          label?: string | null
          default_rounds?: number | null
          is_scored?: boolean
          text_content?: string | null
          score_type?: string
          sort_order: number
        }
        Update: {
          id?: string
          session_id?: string
          type?: Database['public']['Enums']['segment_type']
          label?: string | null
          default_rounds?: number | null
          is_scored?: boolean
          text_content?: string | null
          score_type?: string
          sort_order?: number
        }
        Relationships: []
      }
      session_exercises: {
        Row: {
          id: string
          segment_id: string
          name: string
          metric_type: Database['public']['Enums']['exercise_metric_type']
          each_side: boolean
          tempo: string | null
          note: string | null
          video_url: string | null
          sort_order: number
        }
        Insert: {
          id?: string
          segment_id: string
          name: string
          metric_type: Database['public']['Enums']['exercise_metric_type']
          each_side?: boolean
          tempo?: string | null
          note?: string | null
          video_url?: string | null
          sort_order: number
        }
        Update: {
          id?: string
          segment_id?: string
          name?: string
          metric_type?: Database['public']['Enums']['exercise_metric_type']
          each_side?: boolean
          tempo?: string | null
          note?: string | null
          video_url?: string | null
          sort_order?: number
        }
        Relationships: []
      }
      session_exercise_sets: {
        Row: {
          id: string
          exercise_id: string
          set_number: number
          target: string | null
          rest_seconds: number | null
          sort_order: number
          intensity_type: string | null
          intensity_value: number | null
        }
        Insert: {
          id?: string
          exercise_id: string
          set_number: number
          target?: string | null
          rest_seconds?: number | null
          sort_order: number
          intensity_type?: string | null
          intensity_value?: number | null
        }
        Update: {
          id?: string
          exercise_id?: string
          set_number?: number
          target?: string | null
          rest_seconds?: number | null
          sort_order?: number
          intensity_type?: string | null
          intensity_value?: number | null
        }
        Relationships: []
      }
      calendar_feed_tokens: {
        Row: {
          profile_id: string
          token: string
          created_at: string
        }
        Insert: {
          profile_id: string
          token: string
          created_at?: string
        }
        Update: {
          profile_id?: string
          token?: string
          created_at?: string
        }
        Relationships: []
      }
      gym_tv_link: {
        Row: {
          id: boolean
          token: string
          created_at: string
        }
        Insert: {
          id?: boolean
          token: string
          created_at?: string
        }
        Update: {
          id?: boolean
          token?: string
          created_at?: string
        }
        Relationships: []
      }
      programme_followups: {
        Row: {
          id: string
          membership_id: string
          member_id: string
          status: string
          follow_up_on: string | null
          note: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          membership_id: string
          member_id: string
          status: string
          follow_up_on?: string | null
          note?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          membership_id?: string
          member_id?: string
          status?: string
          follow_up_on?: string | null
          note?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      coach_ted_usage: {
        Row: {
          id: number
          member_id: string
          created_at: string
        }
        Insert: {
          id?: never
          member_id: string
          created_at?: string
        }
        Update: {
          id?: never
          member_id?: string
          created_at?: string
        }
        Relationships: []
      }
      coach_permissions: {
        Row: {
          coach_id: string
          can_view_today: boolean
          can_view_programme: boolean
          can_view_checkins: boolean
          updated_at: string
        }
        Insert: {
          coach_id: string
          can_view_today?: boolean
          can_view_programme?: boolean
          can_view_checkins?: boolean
          updated_at?: string
        }
        Update: {
          coach_id?: string
          can_view_today?: boolean
          can_view_programme?: boolean
          can_view_checkins?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      coach_time_off: {
        Row: {
          id: string
          coach_id: string
          starts_on: string
          ends_on: string
          note: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          coach_id: string
          starts_on: string
          ends_on: string
          note?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          coach_id?: string
          starts_on?: string
          ends_on?: string
          note?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      leaderboard_optins: {
        Row: {
          session_id: string
          member_id: string
          created_at: string
        }
        Insert: {
          session_id: string
          member_id: string
          created_at?: string
        }
        Update: {
          session_id?: string
          member_id?: string
          created_at?: string
        }
        Relationships: []
      }
      monthly_checkins: {
        Row: {
          id: string
          member_id: string
          month_of: string
          mood: number
          training: string | null
          went_well: string | null
          been_hard: string | null
          niggles: string | null
          from_coach: string | null
          created_at: string
        }
        Insert: {
          id?: string
          member_id: string
          month_of: string
          mood: number
          training?: string | null
          went_well?: string | null
          been_hard?: string | null
          niggles?: string | null
          from_coach?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          month_of?: string
          mood?: number
          training?: string | null
          went_well?: string | null
          been_hard?: string | null
          niggles?: string | null
          from_coach?: string | null
          created_at?: string
        }
        Relationships: []
      }
      weekly_checkins: {
        Row: {
          id: string
          member_id: string
          week_of: string
          weight_kg: number | null
          energy: number
          sleep: number
          nutrition: number
          win: string | null
          struggle: string | null
          workaround: string | null
          next_week_action: string | null
          note_for_coach: string | null
          created_at: string
        }
        Insert: {
          id?: string
          member_id: string
          week_of: string
          weight_kg?: number | null
          energy: number
          sleep: number
          nutrition: number
          win?: string | null
          struggle?: string | null
          workaround?: string | null
          next_week_action?: string | null
          note_for_coach?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          week_of?: string
          weight_kg?: number | null
          energy?: number
          sleep?: number
          nutrition?: number
          win?: string | null
          struggle?: string | null
          workaround?: string | null
          next_week_action?: string | null
          note_for_coach?: string | null
          created_at?: string
        }
        Relationships: []
      }
      template_exercise_sets: {
        Row: {
          id: string
          exercise_id: string
          set_number: number
          target: string | null
          rest_seconds: number | null
          sort_order: number
          intensity_type: string | null
          intensity_value: number | null
        }
        Insert: {
          id?: string
          exercise_id: string
          set_number: number
          target?: string | null
          rest_seconds?: number | null
          sort_order: number
          intensity_type?: string | null
          intensity_value?: number | null
        }
        Update: {
          id?: string
          exercise_id?: string
          set_number?: number
          target?: string | null
          rest_seconds?: number | null
          sort_order?: number
          intensity_type?: string | null
          intensity_value?: number | null
        }
        Relationships: []
      }
      exercise_logs: {
        Row: {
          id: string
          exercise_id: string
          member_id: string
          set_id: string
          weight_kg: number | null
          reps: number | null
          time_seconds: number | null
          distance_m: number | null
          logged_at: string
        }
        Insert: {
          id?: string
          exercise_id: string
          member_id: string
          set_id: string
          weight_kg?: number | null
          reps?: number | null
          time_seconds?: number | null
          distance_m?: number | null
          logged_at?: string
        }
        Update: {
          id?: string
          exercise_id?: string
          member_id?: string
          set_id?: string
          weight_kg?: number | null
          reps?: number | null
          time_seconds?: number | null
          distance_m?: number | null
          logged_at?: string
        }
        Relationships: []
      }
      password_resets: {
        Row: {
          id: string
          person_id: string
          reset_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          person_id: string
          reset_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          person_id?: string
          reset_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      segment_scores: {
        Row: {
          id: string
          segment_id: string
          member_id: string
          rounds: number | null
          reps: number | null
          time_seconds: number | null
          notes: string | null
          logged_at: string
        }
        Insert: {
          id?: string
          segment_id: string
          member_id: string
          rounds?: number | null
          reps?: number | null
          time_seconds?: number | null
          notes?: string | null
          logged_at?: string
        }
        Update: {
          id?: string
          segment_id?: string
          member_id?: string
          rounds?: number | null
          reps?: number | null
          time_seconds?: number | null
          notes?: string | null
          logged_at?: string
        }
        Relationships: []
      }
      guest_invites: {
        Row: {
          id: string
          session_id: string
          invited_by: string
          guest_name: string
          guest_email: string
          status: 'invited' | 'confirmed' | 'declined' | 'cancelled'
          confirmed_at: string | null
          joined_member_id: string | null
          joined_at: string | null
          created_at: string
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      guest_details: {
        Row: {
          invite_id: string
          phone: string
          health_any_yes: boolean
          health_notes: string | null
          consented_at: string
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      goals: {
        Row: {
          id: string
          member_id: string
          type: Database['public']['Enums']['goal_type']
          metric: string
          long_target: string
          long_date: string | null
          micro_target: string
          start_value: number | null
          checkin_date: string
          barriers: string | null
          habits: string[]
          why: string | null
          status: Database['public']['Enums']['goal_status']
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          member_id: string
          type: Database['public']['Enums']['goal_type']
          metric: string
          long_target: string
          long_date?: string | null
          micro_target: string
          start_value?: number | null
          checkin_date: string
          barriers?: string | null
          habits?: string[]
          why?: string | null
          status?: Database['public']['Enums']['goal_status']
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          type?: Database['public']['Enums']['goal_type']
          metric?: string
          long_target?: string
          long_date?: string | null
          micro_target?: string
          start_value?: number | null
          checkin_date?: string
          barriers?: string | null
          habits?: string[]
          why?: string | null
          status?: Database['public']['Enums']['goal_status']
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      workout_templates: {
        Row: {
          id: string
          name: string
          created_by: string
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          created_by: string
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          created_by?: string
          created_at?: string
        }
        Relationships: []
      }
      template_segments: {
        Row: {
          id: string
          template_id: string
          type: Database['public']['Enums']['segment_type']
          label: string | null
          default_rounds: number | null
          is_scored: boolean
          text_content: string | null
          score_type: string
          sort_order: number
        }
        Insert: {
          id?: string
          template_id: string
          type: Database['public']['Enums']['segment_type']
          label?: string | null
          default_rounds?: number | null
          is_scored?: boolean
          text_content?: string | null
          score_type?: string
          sort_order: number
        }
        Update: {
          id?: string
          template_id?: string
          type?: Database['public']['Enums']['segment_type']
          label?: string | null
          default_rounds?: number | null
          is_scored?: boolean
          text_content?: string | null
          score_type?: string
          sort_order?: number
        }
        Relationships: []
      }
      template_exercises: {
        Row: {
          id: string
          segment_id: string
          name: string
          metric_type: Database['public']['Enums']['exercise_metric_type']
          each_side: boolean
          tempo: string | null
          note: string | null
          video_url: string | null
          sort_order: number
        }
        Insert: {
          id?: string
          segment_id: string
          name: string
          metric_type: Database['public']['Enums']['exercise_metric_type']
          each_side?: boolean
          tempo?: string | null
          note?: string | null
          video_url?: string | null
          sort_order: number
        }
        Update: {
          id?: string
          segment_id?: string
          name?: string
          metric_type?: Database['public']['Enums']['exercise_metric_type']
          each_side?: boolean
          tempo?: string | null
          note?: string | null
          video_url?: string | null
          sort_order?: number
        }
        Relationships: []
      }
      email_log: {
        Row: {
          id: string
          recipient_id: string
          email_type: Database['public']['Enums']['email_type']
          reference_key: string
          sent_at: string
        }
        Insert: {
          id?: string
          recipient_id: string
          email_type: Database['public']['Enums']['email_type']
          reference_key: string
          sent_at?: string
        }
        Update: {
          id?: string
          recipient_id?: string
          email_type?: Database['public']['Enums']['email_type']
          reference_key?: string
          sent_at?: string
        }
        Relationships: []
      }
      staff_signin_codes: {
        Row: {
          session_id: string
          user_id: string
          code_hash: string
          expires_at: string
          attempts: number
          sent_at: string
          verified_at: string | null
        }
        Insert: {
          session_id: string
          user_id: string
          code_hash: string
          expires_at: string
          attempts?: number
          sent_at?: string
          verified_at?: string | null
        }
        Update: {
          session_id?: string
          user_id?: string
          code_hash?: string
          expires_at?: string
          attempts?: number
          sent_at?: string
          verified_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      staff_session_verified: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      set_health_choices: {
        Args: {
          p_consent: boolean
          p_track_body_metrics: boolean
        }
        Returns: undefined
      }
      staff_can_view: {
        Args: {
          area: string
        }
        Returns: boolean
      }
      book_session: {
        Args: {
          p_session_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
        }
      }
      cancel_booking: {
        Args: {
          p_booking_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
        }
      }
      guest_passes_left: {
        Args: Record<string, never>
        Returns: number
      }
      invite_guest: {
        Args: {
          p_session_id: string
          p_name: string
          p_email: string
        }
        Returns: {
          invite_id: string
          token: string
        }[]
      }
      cancel_guest_invite: {
        Args: {
          p_invite_id: string
        }
        Returns: undefined
      }
      get_guest_invite: {
        Args: {
          p_token: string
        }
        Returns: {
          guest_name: string
          inviter_first_name: string
          class_name: string
          session_date: string
          start_time: string
          status: 'invited' | 'confirmed' | 'declined' | 'cancelled'
          lapsed: boolean
        }[]
      }
      respond_guest_invite: {
        Args: {
          p_token: string
          p_accept: boolean
          p_phone?: string
          p_health_any_yes?: boolean
          p_health_notes?: string
          p_consent?: boolean
        }
        Returns: string
      }
      my_sessions_to_rate: {
        Args: Record<string, never>
        Returns: {
          session_id: string
        }[]
      }
      rating_reminders_due: {
        Args: Record<string, never>
        Returns: {
          member_id: string
          session_id: string
        }[]
      }
      session_spots_taken: {
        Args: {
          p_session_ids: string[]
        }
        Returns: {
          session_id: string
          spots_taken: number
        }[]
      }
      invite_buddy: {
        Args: {
          p_session_id: string
          p_buddy_member_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
        }
      }
      accept_booking_invite: {
        Args: {
          p_booking_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
        }
      }
      decline_booking_invite: {
        Args: {
          p_booking_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
        }
      }
      withdraw_booking_invite: {
        Args: {
          p_booking_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
        }
      }
      join_waitlist: {
        Args: {
          p_session_id: string
          p_buddy_member_id?: string | null
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          buddy_member_id: string | null
          position: number
          status: Database['public']['Enums']['waitlist_status']
          offered_at: string | null
          offer_expires_at: string | null
          created_at: string
        }
      }
      leave_waitlist: {
        Args: {
          p_entry_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          buddy_member_id: string | null
          position: number
          status: Database['public']['Enums']['waitlist_status']
          offered_at: string | null
          offer_expires_at: string | null
          created_at: string
        }
      }
      accept_waitlist_offer: {
        Args: {
          p_entry_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
        }
      }
      claim_ted_question: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      excuse_booking: {
        Args: { p_booking_id: string }
        Returns: Database["public"]["Tables"]["bookings"]["Row"]
      }
      rate_ted_answer: {
        Args: { p_conversation_id: string; p_rating: string | null; p_reason?: string | null }
        Returns: undefined
      }
      lookup_member_by_email: {
        Args: {
          p_email: string
        }
        Returns: {
          id: string
        }[]
      }
      day_leaderboard: {
        Args: { p_date: string }
        Returns: {
          kind: string
          board_key: string
          board_title: string
          score_type: string | null
          first_name: string
          is_me: boolean
          rounds: number | null
          reps: number | null
          time_seconds: number | null
          weight_kg: number | null
        }[]
      }
      event_people: {
        Args: { p_event_ids: string[] }
        Returns: {
          event_id: string
          person_id: string
          first_name: string
          is_creator: boolean
        }[]
      }
      session_has_logs: {
        Args: { p_session: string }
        Returns: boolean
      }
      copy_workout_same_day: {
        Args: { p_source_session: string }
        Returns: { copied: number; kept: number; copied_ids: string[] }[]
      }
      copy_workout_forward: {
        Args: { p_source_session: string }
        Returns: { copied: number; kept: number }[]
      }
      copy_week_workouts: {
        Args: { p_source_week: string; p_target_weeks: string[]; p_replace: boolean }
        Returns: { copied: number; kept: number; no_class: number }[]
      }
      gym_tv_board: {
        Args: { p_token: string }
        Returns: Json
      }
      list_coach_names: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          full_name: string
        }[]
      }
      match_qa_cache: {
        Args: {
          query_embedding: number[]
          match_threshold?: number
          match_count?: number
        }
        Returns: {
          id: string
          question: string
          answer: string
          sources: Json
          similarity: number
        }[]
      }
      mark_self_attended: {
        Args: {
          p_session_id: string
        }
        Returns: {
          id: string
          session_id: string
          member_id: string
          status: Database['public']['Enums']['booking_status']
          booked_at: string
          cancelled_at: string | null
          credit_ledger_id: string | null
          invited_by: string | null
          invite_expires_at: string | null
        }
      }
      match_knowledge_base: {
        Args: {
          query_embedding: number[]
          match_count?: number
        }
        Returns: {
          id: string
          category: string
          content: string
          similarity: number
        }[]
      }
    }
    Enums: {
      member_role: 'member' | 'coach' | 'owner'
      membership_status: 'active' | 'paused' | 'cancelled' | 'expired'
      session_status: 'scheduled' | 'cancelled' | 'completed'
      booking_status: 'booked' | 'cancelled' | 'attended' | 'no_show' | 'excused' | 'invited'
      waitlist_status: 'waiting' | 'offered' | 'accepted' | 'expired' | 'declined'
      challenge_type: 'attendance' | 'habit' | 'event_prep' | 'team'
      event_type: 'gym' | 'member_posted'
      segment_type: 'warmup' | 'straight' | 'circuit' | 'finisher' | 'cooldown'
      exercise_metric_type: 'weight_kg' | 'weight_kg_and_reps' | 'reps_only' | 'time_seconds' | 'distance_m'
      goal_type: 'lose_weight' | 'build_muscle' | 'build_strength' | 'general_fitness' | 'event_prep'
      goal_status: 'active' | 'completed' | 'abandoned'
      email_type: 'sunday_checkin_reminder' | 'goal_checkin_due' | 'coach_quiet_member_alert' | 'weekly_feedback_summary' | 'monthly_progress_report' | 'session_reminder' | 'waitlist_offer' | 'waitlist_booked' | 'rating_reminder' | 'monthly_checkin_reminder'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database['public']

export type Tables<
  PublicTableNameOrOptions extends keyof PublicSchema['Tables'] | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions['schema']]['Tables']
    : never = never
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema['Tables']
  ? PublicSchema['Tables'][PublicTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  PublicTableNameOrOptions extends keyof PublicSchema['Tables'] | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions['schema']]['Tables']
    : never = never
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema['Tables']
  ? PublicSchema['Tables'][PublicTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  PublicTableNameOrOptions extends keyof PublicSchema['Tables'] | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions['schema']]['Tables']
    : never = never
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema['Tables']
  ? PublicSchema['Tables'][PublicTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  PublicEnumNameOrOptions extends keyof PublicSchema['Enums'] | { schema: keyof Database },
  EnumName extends PublicEnumNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicEnumNameOrOptions['schema']]['Enums']
    : never = never
> = PublicEnumNameOrOptions extends { schema: keyof Database }
  ? Database[PublicEnumNameOrOptions['schema']]['Enums'][EnumName]
  : PublicEnumNameOrOptions extends keyof PublicSchema['Enums']
  ? PublicSchema['Enums'][PublicEnumNameOrOptions]
  : never
