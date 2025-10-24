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
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      blocked_contacts: {
        Row: {
          blocked_at: string
          blocked_device_id: string
          blocker_device_id: string
          id: string
          reason: string | null
        }
        Insert: {
          blocked_at?: string
          blocked_device_id: string
          blocker_device_id: string
          id?: string
          reason?: string | null
        }
        Update: {
          blocked_at?: string
          blocked_device_id?: string
          blocker_device_id?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      delivery_confirmations: {
        Row: {
          confirmed_at: string
          delivery_metadata: Json | null
          id: string
          message_id: string
          recipient_device_id: string
        }
        Insert: {
          confirmed_at?: string
          delivery_metadata?: Json | null
          id?: string
          message_id: string
          recipient_device_id: string
        }
        Update: {
          confirmed_at?: string
          delivery_metadata?: Json | null
          id?: string
          message_id?: string
          recipient_device_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_confirmations_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "relay_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          created_at: string
          device_id: string
          device_name: string
          id: string
          last_seen: string
          local_ip: string | null
          port: number | null
          public_key: string
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          device_id: string
          device_name: string
          id?: string
          last_seen?: string
          local_ip?: string | null
          port?: number | null
          public_key: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          device_id?: string
          device_name?: string
          id?: string
          last_seen?: string
          local_ip?: string | null
          port?: number | null
          public_key?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      discovery_sessions: {
        Row: {
          broadcast_data: Json
          created_at: string
          device_id: string
          expires_at: string
          id: string
          session_token: string
        }
        Insert: {
          broadcast_data: Json
          created_at?: string
          device_id: string
          expires_at: string
          id?: string
          session_token: string
        }
        Update: {
          broadcast_data?: Json
          created_at?: string
          device_id?: string
          expires_at?: string
          id?: string
          session_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "discovery_sessions_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["device_id"]
          },
        ]
      }
      file_chunks: {
        Row: {
          chunk_checksum: string
          chunk_index: number
          chunk_size: number
          chunk_status: string
          created_at: string
          encrypted_data: string | null
          id: string
          retry_count: number
          transfer_id: string
          updated_at: string
        }
        Insert: {
          chunk_checksum: string
          chunk_index: number
          chunk_size: number
          chunk_status?: string
          created_at?: string
          encrypted_data?: string | null
          id?: string
          retry_count?: number
          transfer_id: string
          updated_at?: string
        }
        Update: {
          chunk_checksum?: string
          chunk_index?: number
          chunk_size?: number
          chunk_status?: string
          created_at?: string
          encrypted_data?: string | null
          id?: string
          retry_count?: number
          transfer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "file_chunks_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "file_transfers"
            referencedColumns: ["transfer_id"]
          },
        ]
      }
      file_transfers: {
        Row: {
          checksum: string
          chunk_size: number
          completed_at: string | null
          created_at: string
          error_message: string | null
          file_size: number
          filename: string
          id: string
          manifest_data: Json
          mime_type: string
          progress_percentage: number
          receiver_device_id: string
          sender_device_id: string
          thumbnail_data: string | null
          total_chunks: number
          transfer_id: string
          transfer_status: string
          updated_at: string
        }
        Insert: {
          checksum: string
          chunk_size?: number
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          file_size: number
          filename: string
          id?: string
          manifest_data: Json
          mime_type: string
          progress_percentage?: number
          receiver_device_id: string
          sender_device_id: string
          thumbnail_data?: string | null
          total_chunks: number
          transfer_id: string
          transfer_status?: string
          updated_at?: string
        }
        Update: {
          checksum?: string
          chunk_size?: number
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          file_size?: number
          filename?: string
          id?: string
          manifest_data?: Json
          mime_type?: string
          progress_percentage?: number
          receiver_device_id?: string
          sender_device_id?: string
          thumbnail_data?: string | null
          total_chunks?: number
          transfer_id?: string
          transfer_status?: string
          updated_at?: string
        }
        Relationships: []
      }
      message_deletions: {
        Row: {
          deleted_at: string
          deleted_by_device_id: string
          deletion_type: string
          id: string
          message_hash: string
        }
        Insert: {
          deleted_at?: string
          deleted_by_device_id: string
          deletion_type?: string
          id?: string
          message_hash: string
        }
        Update: {
          deleted_at?: string
          deleted_by_device_id?: string
          deletion_type?: string
          id?: string
          message_hash?: string
        }
        Relationships: []
      }
      p2p_connections: {
        Row: {
          connection_state: string
          connection_type: string
          created_at: string
          established_at: string | null
          id: string
          initiator_device_id: string
          last_activity: string
          responder_device_id: string
          signaling_data: Json | null
          updated_at: string
        }
        Insert: {
          connection_state?: string
          connection_type?: string
          created_at?: string
          established_at?: string | null
          id?: string
          initiator_device_id: string
          last_activity?: string
          responder_device_id: string
          signaling_data?: Json | null
          updated_at?: string
        }
        Update: {
          connection_state?: string
          connection_type?: string
          created_at?: string
          established_at?: string | null
          id?: string
          initiator_device_id?: string
          last_activity?: string
          responder_device_id?: string
          signaling_data?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      pinned_contacts: {
        Row: {
          device_id: string
          id: string
          pin_order: number
          pinned_at: string
          pinned_device_id: string
        }
        Insert: {
          device_id: string
          id?: string
          pin_order?: number
          pinned_at?: string
          pinned_device_id: string
        }
        Update: {
          device_id?: string
          id?: string
          pin_order?: number
          pinned_at?: string
          pinned_device_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          request_count: number
          user_id: string
          window_start: string
        }
        Insert: {
          created_at?: string
          endpoint: string
          id?: string
          request_count?: number
          user_id: string
          window_start?: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          request_count?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      relay_blobs: {
        Row: {
          access_count: number
          content_hash: string
          content_size: number
          content_type: string
          created_at: string
          encryption_key_hash: string
          expires_at: string
          id: string
          last_accessed_at: string | null
          metadata: Json | null
          storage_path: string
        }
        Insert: {
          access_count?: number
          content_hash: string
          content_size: number
          content_type: string
          created_at?: string
          encryption_key_hash: string
          expires_at: string
          id?: string
          last_accessed_at?: string | null
          metadata?: Json | null
          storage_path: string
        }
        Update: {
          access_count?: number
          content_hash?: string
          content_size?: number
          content_type?: string
          created_at?: string
          encryption_key_hash?: string
          expires_at?: string
          id?: string
          last_accessed_at?: string | null
          metadata?: Json | null
          storage_path?: string
        }
        Relationships: []
      }
      relay_messages: {
        Row: {
          content_size: number
          content_type: string
          created_at: string
          delivered_at: string | null
          delivery_attempts: number
          encrypted_content: string
          expires_at: string
          id: string
          max_delivery_attempts: number
          message_hash: string
          metadata: Json | null
          priority: number
          recipient_device_id: string
          sender_device_id: string
          status: string
        }
        Insert: {
          content_size: number
          content_type?: string
          created_at?: string
          delivered_at?: string | null
          delivery_attempts?: number
          encrypted_content: string
          expires_at: string
          id?: string
          max_delivery_attempts?: number
          message_hash: string
          metadata?: Json | null
          priority?: number
          recipient_device_id: string
          sender_device_id: string
          status?: string
        }
        Update: {
          content_size?: number
          content_type?: string
          created_at?: string
          delivered_at?: string | null
          delivery_attempts?: number
          encrypted_content?: string
          expires_at?: string
          id?: string
          max_delivery_attempts?: number
          message_hash?: string
          metadata?: Json | null
          priority?: number
          recipient_device_id?: string
          sender_device_id?: string
          status?: string
        }
        Relationships: []
      }
      relay_stats: {
        Row: {
          bytes_received: number
          bytes_sent: number
          created_at: string
          device_id: string
          id: string
          last_activity: string
          messages_received: number
          messages_sent: number
          updated_at: string
        }
        Insert: {
          bytes_received?: number
          bytes_sent?: number
          created_at?: string
          device_id: string
          id?: string
          last_activity?: string
          messages_received?: number
          messages_sent?: number
          updated_at?: string
        }
        Update: {
          bytes_received?: number
          bytes_sent?: number
          created_at?: string
          device_id?: string
          id?: string
          last_activity?: string
          messages_received?: number
          messages_sent?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_status: {
        Row: {
          device_id: string
          id: string
          last_seen: string
          status: string
          status_message: string | null
          updated_at: string
        }
        Insert: {
          device_id: string
          id?: string
          last_seen?: string
          status?: string
          status_message?: string | null
          updated_at?: string
        }
        Update: {
          device_id?: string
          id?: string
          last_seen?: string
          status?: string
          status_message?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      calculate_transfer_progress: {
        Args: { transfer_id_param: string }
        Returns: number
      }
      cleanup_expired_discovery_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_relay_data: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_pending_messages: {
        Args: { device_id_param: string }
        Returns: {
          content_size: number
          content_type: string
          created_at: string
          encrypted_content: string
          expires_at: string
          id: string
          message_hash: string
          metadata: Json
          priority: number
          sender_device_id: string
        }[]
      }
      get_transfer_stats: {
        Args: { device_id_param: string }
        Returns: {
          active_transfers: number
          completed_transfers: number
          total_bytes_received: number
          total_bytes_sent: number
          total_transfers: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      update_device_last_seen: {
        Args: { device_id_param: string }
        Returns: undefined
      }
      update_relay_stats: {
        Args: {
          bytes_received_delta?: number
          bytes_sent_delta?: number
          device_id_param: string
          messages_received_delta?: number
          messages_sent_delta?: number
        }
        Returns: undefined
      }
      update_user_status_last_seen: {
        Args: { device_id_param: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
