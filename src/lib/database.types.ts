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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          ride_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          ride_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          ride_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_comments_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "completed_rides"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_likes: {
        Row: {
          created_at: string
          ride_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ride_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ride_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_likes_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "completed_rides"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_participants: {
        Row: {
          challenge_id: string
          completed_at: string | null
          joined_at: string
          progress: number
          user_id: string
        }
        Insert: {
          challenge_id: string
          completed_at?: string | null
          joined_at?: string
          progress?: number
          user_id: string
        }
        Update: {
          challenge_id?: string
          completed_at?: string | null
          joined_at?: string
          progress?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_participants_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          cover_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string
          id: string
          starts_at: string
          target: number
          title: string
          type: string
        }
        Insert: {
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at: string
          id?: string
          starts_at: string
          target: number
          title: string
          type: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string
          id?: string
          starts_at?: string
          target?: number
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenges_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_routes: {
        Row: {
          collection_id: string
          position: number
          route_id: string
        }
        Insert: {
          collection_id: string
          position?: number
          route_id: string
        }
        Update: {
          collection_id?: string
          position?: number
          route_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_routes_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_routes_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "saved_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          center_lat: number | null
          center_lng: number | null
          cover_url: string | null
          created_at: string
          id: string
          subtitle: string | null
          title: string
        }
        Insert: {
          center_lat?: number | null
          center_lng?: number | null
          cover_url?: string | null
          created_at?: string
          id?: string
          subtitle?: string | null
          title: string
        }
        Update: {
          center_lat?: number | null
          center_lng?: number | null
          cover_url?: string | null
          created_at?: string
          id?: string
          subtitle?: string | null
          title?: string
        }
        Relationships: []
      }
      completed_rides: {
        Row: {
          ascent_m: number
          avg_speed_mps: number
          created_at: string
          descent_m: number
          distance_m: number
          duration_s: number
          ended_at: string
          geometry: Json
          id: string
          is_public: boolean
          photos: string[]
          started_at: string
          title: string
          user_id: string
          vehicle: string
        }
        Insert: {
          ascent_m: number
          avg_speed_mps: number
          created_at?: string
          descent_m: number
          distance_m: number
          duration_s: number
          ended_at: string
          geometry: Json
          id?: string
          is_public?: boolean
          photos?: string[]
          started_at: string
          title: string
          user_id: string
          vehicle: string
        }
        Update: {
          ascent_m?: number
          avg_speed_mps?: number
          created_at?: string
          descent_m?: number
          distance_m?: number
          duration_s?: number
          ended_at?: string
          geometry?: Json
          id?: string
          is_public?: boolean
          photos?: string[]
          started_at?: string
          title?: string
          user_id?: string
          vehicle?: string
        }
        Relationships: []
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: []
      }
      live_ride_members: {
        Row: {
          heading: number | null
          is_live: boolean
          lat: number
          lng: number
          ride_id: string
          speed_mps: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          heading?: number | null
          is_live?: boolean
          lat: number
          lng: number
          ride_id: string
          speed_mps?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          heading?: number | null
          is_live?: boolean
          lat?: number
          lng?: number
          ride_id?: string
          speed_mps?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_ride_members_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
        ]
      }
      live_ride_sessions: {
        Row: {
          ended_at: string | null
          no_drop: boolean
          regroup_lat: number | null
          regroup_lng: number | null
          ride_id: string
          spectator_token: string
          started_at: string
          started_by: string
        }
        Insert: {
          ended_at?: string | null
          no_drop?: boolean
          regroup_lat?: number | null
          regroup_lng?: number | null
          ride_id: string
          spectator_token?: string
          started_at?: string
          started_by: string
        }
        Update: {
          ended_at?: string | null
          no_drop?: boolean
          regroup_lat?: number | null
          regroup_lng?: number | null
          ride_id?: string
          spectator_token?: string
          started_at?: string
          started_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_ride_sessions_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: true
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
        ]
      }
      message_threads: {
        Row: {
          created_at: string
          guest_id: string | null
          id: string
          kind: string
          recipient_id: string | null
          ride_id: string
        }
        Insert: {
          created_at?: string
          guest_id?: string | null
          id?: string
          kind: string
          recipient_id?: string | null
          ride_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string | null
          id?: string
          kind?: string
          recipient_id?: string | null
          ride_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_threads_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_threads_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          sender_id: string | null
          thread_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind?: string
          sender_id?: string | null
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          sender_id?: string | null
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          default_vehicle: string
          full_name: string | null
          home_label: string | null
          home_lat: number | null
          home_lng: number | null
          id: string
          notify_messages: boolean
          notify_rides: boolean
          notify_social: boolean
          updated_at: string
          username: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          default_vehicle?: string
          full_name?: string | null
          home_label?: string | null
          home_lat?: number | null
          home_lng?: number | null
          id: string
          notify_messages?: boolean
          notify_rides?: boolean
          notify_social?: boolean
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          default_vehicle?: string
          full_name?: string | null
          home_label?: string | null
          home_lat?: number | null
          home_lng?: number | null
          id?: string
          notify_messages?: boolean
          notify_rides?: boolean
          notify_social?: boolean
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ride_members: {
        Row: {
          created_at: string
          id: string
          ride_id: string
          role: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          ride_id: string
          role?: string
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          ride_id?: string
          role?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ride_members_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rides: {
        Row: {
          capacity: number | null
          created_at: string
          description: string | null
          end_at: string | null
          going_count: number
          host_id: string
          id: string
          join_policy: string
          meet_label: string
          meet_lat: number
          meet_lng: number
          route: Json | null
          start_at: string
          status: string
          title: string
          updated_at: string
          vehicle: string
          visibility: string
        }
        Insert: {
          capacity?: number | null
          created_at?: string
          description?: string | null
          end_at?: string | null
          going_count?: number
          host_id: string
          id?: string
          join_policy?: string
          meet_label: string
          meet_lat: number
          meet_lng: number
          route?: Json | null
          start_at: string
          status?: string
          title: string
          updated_at?: string
          vehicle: string
          visibility?: string
        }
        Update: {
          capacity?: number | null
          created_at?: string
          description?: string | null
          end_at?: string | null
          going_count?: number
          host_id?: string
          id?: string
          join_policy?: string
          meet_label?: string
          meet_lat?: number
          meet_lng?: number
          route?: Json | null
          start_at?: string
          status?: string
          title?: string
          updated_at?: string
          vehicle?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "rides_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      route_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          route_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          route_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          route_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_comments_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "saved_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_rides: {
        Row: {
          created_at: string
          ride_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ride_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ride_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_rides_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_route_bookmarks: {
        Row: {
          created_at: string
          route_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          route_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          route_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_route_bookmarks_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "saved_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_routes: {
        Row: {
          ascent_m: number
          completed_count: number
          created_at: string
          descent_m: number
          dest_label: string
          dest_lat: number
          dest_lng: number
          distance_m: number
          effort_bucket: string
          effort_score: number
          geometry: Json
          id: string
          is_public: boolean
          origin_label: string
          origin_lat: number
          origin_lng: number
          profile: Json | null
          rating: number | null
          rating_count: number
          surface: string | null
          user_id: string
          vehicle: string
        }
        Insert: {
          ascent_m: number
          completed_count?: number
          created_at?: string
          descent_m: number
          dest_label: string
          dest_lat: number
          dest_lng: number
          distance_m: number
          effort_bucket: string
          effort_score: number
          geometry: Json
          id?: string
          is_public?: boolean
          origin_label: string
          origin_lat: number
          origin_lng: number
          profile?: Json | null
          rating?: number | null
          rating_count?: number
          surface?: string | null
          user_id: string
          vehicle: string
        }
        Update: {
          ascent_m?: number
          completed_count?: number
          created_at?: string
          descent_m?: number
          dest_label?: string
          dest_lat?: number
          dest_lng?: number
          distance_m?: number
          effort_bucket?: string
          effort_score?: number
          geometry?: Json
          id?: string
          is_public?: boolean
          origin_label?: string
          origin_lat?: number
          origin_lng?: number
          profile?: Json | null
          rating?: number | null
          rating_count?: number
          surface?: string | null
          user_id?: string
          vehicle?: string
        }
        Relationships: []
      }
      segment_efforts: {
        Row: {
          completed_ride_id: string
          elapsed_s: number
          id: string
          recorded_at: string
          segment_id: string
          user_id: string
        }
        Insert: {
          completed_ride_id: string
          elapsed_s: number
          id?: string
          recorded_at?: string
          segment_id: string
          user_id: string
        }
        Update: {
          completed_ride_id?: string
          elapsed_s?: number
          id?: string
          recorded_at?: string
          segment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "segment_efforts_completed_ride_id_fkey"
            columns: ["completed_ride_id"]
            isOneToOne: false
            referencedRelation: "completed_rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segment_efforts_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segment_efforts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      segments: {
        Row: {
          ascent_m: number
          created_at: string
          created_by: string | null
          distance_m: number
          end_lat: number
          end_lng: number
          id: string
          name: string
          points: Json
          start_lat: number
          start_lng: number
        }
        Insert: {
          ascent_m: number
          created_at?: string
          created_by?: string | null
          distance_m: number
          end_lat: number
          end_lng: number
          id?: string
          name: string
          points: Json
          start_lat: number
          start_lng: number
        }
        Update: {
          ascent_m?: number
          created_at?: string
          created_by?: string | null
          distance_m?: number
          end_lat?: number
          end_lng?: number
          id?: string
          name?: string
          points?: Json
          start_lat?: number
          start_lng?: number
        }
        Relationships: [
          {
            foreignKeyName: "segments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      approve_member: {
        Args: { p_ride_id: string; p_user_id: string }
        Returns: string
      }
      can_access_thread: {
        Args: { p_thread_id: string; p_uid: string }
        Returns: boolean
      }
      can_see_ride: {
        Args: { p_ride_id: string; p_uid: string }
        Returns: boolean
      }
      cancel_ride: { Args: { p_ride_id: string }; Returns: undefined }
      decline_member: {
        Args: { p_ride_id: string; p_user_id: string }
        Returns: undefined
      }
      follow_stats: {
        Args: { p_user: string }
        Returns: {
          followers: number
          following: number
          is_following: boolean
        }[]
      }
      friends_leaderboard: {
        Args: { p_end: string; p_start: string }
        Returns: {
          ascent_m: number
          avatar_url: string
          distance_m: number
          name: string
          rides: number
          user_id: string
        }[]
      }
      get_or_create_dm: {
        Args: { p_other: string; p_ride_id: string }
        Returns: string
      }
      get_rider_stats: {
        Args: { p_period?: string; p_user: string }
        Returns: {
          ascent_m: number
          distance_m: number
          duration_s: number
          pr_ascent_m: number
          pr_distance_m: number
          ride_count: number
        }[]
      }
      is_active_ride_member: {
        Args: { p_ride: string; p_uid: string }
        Returns: boolean
      }
      is_ride_host: {
        Args: { p_ride_id: string; p_uid: string }
        Returns: boolean
      }
      is_ride_member: {
        Args: { p_ride_id: string; p_uid: string }
        Returns: boolean
      }
      join_challenge: { Args: { p_challenge: string }; Returns: undefined }
      join_ride: { Args: { p_ride_id: string }; Returns: string }
      leave_challenge: { Args: { p_challenge: string }; Returns: undefined }
      leave_ride: { Args: { p_ride_id: string }; Returns: undefined }
      list_my_threads: {
        Args: never
        Returns: {
          kind: string
          last_at: string
          last_body: string
          last_kind: string
          other_avatar: string
          other_id: string
          other_name: string
          ride_id: string
          ride_title: string
          thread_id: string
        }[]
      }
      peloton_spectator_view: {
        Args: { p_token: string }
        Returns: {
          heading: number
          is_live: boolean
          lat: number
          lng: number
          ride_id: string
          speed_mps: number
          updated_at: string
          user_id: string
        }[]
      }
      post_system_message: {
        Args: { p_body: string; p_ride_id: string }
        Returns: undefined
      }
      recompute_challenge_progress: {
        Args: { p_user: string }
        Returns: undefined
      }
      remove_member: {
        Args: { p_ride_id: string; p_user_id: string }
        Returns: undefined
      }
      ride_invite_view: {
        Args: { p_ride: string }
        Returns: {
          ascent_m: number
          capacity: number
          distance_m: number
          end_at: string
          going_count: number
          host_avatar: string
          host_name: string
          meet_label: string
          start_at: string
          status: string
          title: string
          vehicle: string
        }[]
      }
      segment_leaderboard: {
        Args: { p_segment: string }
        Returns: {
          avatar_url: string
          best_s: number
          full_name: string
          user_id: string
        }[]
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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

