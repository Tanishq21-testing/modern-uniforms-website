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
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      companies: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      consultation_leads: {
        Row: {
          company: string | null
          created_at: string
          email: string
          employee_count: string | null
          id: string
          message: string | null
          name: string
          page_source: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          employee_count?: string | null
          id?: string
          message?: string | null
          name: string
          page_source?: string
          phone?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          employee_count?: string | null
          id?: string
          message?: string | null
          name?: string
          page_source?: string
          phone?: string | null
        }
        Relationships: []
      }
      consultation_submissions: {
        Row: {
          company: string
          created_at: string
          email: string
          employee_count: string
          id: string
          message: string | null
          name: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          company: string
          created_at?: string
          email: string
          employee_count: string
          id?: string
          message?: string | null
          name: string
          phone: string
        }
        Update: {
          company?: string
          created_at?: string
          email?: string
          employee_count?: string
          id?: string
          message?: string | null
          name?: string
          phone?: string
        }
        Relationships: []
      }
      contact_page_leads: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          page_source: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          page_source?: string
          phone?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          page_source?: string
          phone?: string | null
        }
        Relationships: []
      }
      design_categories: {
        Row: {
          created_at: string
          display_order: number | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          display_order?: number | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      design_files: {
        Row: {
          category_id: string | null
          created_at: string
          display_order: number | null
          file_path: string
          id: string
          name: string
          storage_url: string
          thumbnail_url: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          display_order?: number | null
          file_path: string
          id?: string
          name: string
          storage_url: string
          thumbnail_url?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          display_order?: number | null
          file_path?: string
          id?: string
          name?: string
          storage_url?: string
          thumbnail_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "design_files_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "design_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      design_lab_leads: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          page_source: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          page_source?: string
          phone?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          page_source?: string
          phone?: string | null
        }
        Relationships: []
      }
      design_orders: {
        Row: {
          artwork_paths: NonNullable<Json>
          contact_email: string
          created_at: string
          csv_path: string | null
          customer_id: string | null
          customization_row_count: number
          delivery_area: string
          design_config: NonNullable<Json>
          direct_token_hash: string | null
          id: string
          is_test: boolean
          notification_error: string | null
          notification_status: string
          order_number: string
          pdf_path: string | null
          phone: string
          product_code: string
          product_name: string
          quantity: number
          school_or_company_name: string
          status: string
          test_fingerprint: string | null
          test_owner: string | null
          total_amount: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          artwork_paths?: NonNullable<Json>
          contact_email: string
          created_at?: string
          csv_path?: string | null
          customer_id?: string | null
          customization_row_count?: number
          delivery_area: string
          design_config?: NonNullable<Json>
          direct_token_hash?: string | null
          id?: string
          is_test?: boolean
          notification_error?: string | null
          notification_status?: string
          order_number: string
          pdf_path?: string | null
          phone: string
          product_code: string
          product_name: string
          quantity: number
          school_or_company_name: string
          status?: string
          test_fingerprint?: string | null
          test_owner?: string | null
          total_amount: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          artwork_paths?: NonNullable<Json>
          contact_email?: string
          created_at?: string
          csv_path?: string | null
          customer_id?: string | null
          customization_row_count?: number
          delivery_area?: string
          design_config?: NonNullable<Json>
          direct_token_hash?: string | null
          id?: string
          is_test?: boolean
          notification_error?: string | null
          notification_status?: string
          order_number?: string
          pdf_path?: string | null
          phone?: string
          product_code?: string
          product_name?: string
          quantity?: number
          school_or_company_name?: string
          status?: string
          test_fingerprint?: string | null
          test_owner?: string | null
          total_amount?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      design_test_mail: {
        Row: {
          body: Json | null
          design_order_id: string
          first_attempt: string | null
          kind: string
          payment_id: string | null
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          body?: Json | null
          design_order_id: string
          first_attempt?: string | null
          kind: string
          payment_id?: string | null
          sent_at?: string | null
        }
        Update: {
          body?: Json | null
          design_order_id?: string
          first_attempt?: string | null
          kind?: string
          payment_id?: string | null
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "design_test_mail_design_order_id_fkey"
            columns: ["design_order_id"]
            isOneToOne: false
            referencedRelation: "design_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_test_mail_design_order_id_fkey"
            columns: ["design_order_id"]
            isOneToOne: false
            referencedRelation: "portal_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_test_mail_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "order_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      fairgreen_demo_orders: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          product_name: string
          quantity: number
          size_l: number
          size_m: number
          size_s: number
          size_xl: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          product_name: string
          quantity?: number
          size_l?: number
          size_m?: number
          size_s?: number
          size_xl?: number
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          product_name?: string
          quantity?: number
          size_l?: number
          size_m?: number
          size_s?: number
          size_xl?: number
        }
        Relationships: []
      }
      graduation_leads: {
        Row: {
          created_at: string
          email: string | null
          id: string
          message: string | null
          name: string
          page_source: string
          phone: string
          school_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name: string
          page_source?: string
          phone: string
          school_name?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name?: string
          page_source?: string
          phone?: string
          school_name?: string | null
        }
        Relationships: []
      }
      hospitality_leads: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          page_source: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          page_source?: string
          phone?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          page_source?: string
          phone?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          product_id: string
          quantity: number
          total_price: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          product_id: string
          quantity: number
          total_price: number
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_journal: {
        Row: {
          actor: string | null
          created_at: string
          id: number
          note: string | null
          order_id: string
          stage: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          id?: never
          note?: string | null
          order_id: string
          stage?: string | null
        }
        Update: {
          actor?: string | null
          created_at?: string
          id?: never
          note?: string | null
          order_id?: string
          stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_journal_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "design_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_journal_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "portal_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          amount_minor: number
          approval_source: string
          approved_at: string
          approved_by: string | null
          created_at: string
          currency: string
          design_order_id: string | null
          environment: string
          id: string
          live_test_id: string | null
          order_id: string | null
          order_kind: string
          order_number: string
          paid_at: string | null
          receipt_sent_at: string | null
          status: string
          stripe_payment_intent_id: string | null
          stripe_price_id: string | null
          stripe_session_id: string | null
          team_notified_at: string | null
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          approval_source?: string
          approved_at?: string
          approved_by?: string | null
          created_at?: string
          currency?: string
          design_order_id?: string | null
          environment?: string
          id?: string
          live_test_id?: string | null
          order_id?: string | null
          order_kind: string
          order_number: string
          paid_at?: string | null
          receipt_sent_at?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_price_id?: string | null
          stripe_session_id?: string | null
          team_notified_at?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          amount_minor?: number
          approval_source?: string
          approved_at?: string
          approved_by?: string | null
          created_at?: string
          currency?: string
          design_order_id?: string | null
          environment?: string
          id?: string
          live_test_id?: string | null
          order_id?: string | null
          order_kind?: string
          order_number?: string
          paid_at?: string | null
          receipt_sent_at?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_price_id?: string | null
          stripe_session_id?: string | null
          team_notified_at?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_design_order_id_fkey"
            columns: ["design_order_id"]
            isOneToOne: false
            referencedRelation: "design_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payments_design_order_id_fkey"
            columns: ["design_order_id"]
            isOneToOne: false
            referencedRelation: "portal_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payments_live_test_id_fkey"
            columns: ["live_test_id"]
            isOneToOne: false
            referencedRelation: "payment_live_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          company_id: string
          created_at: string
          id: string
          order_number: string
          status: string
          total_amount: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          order_number: string
          status?: string
          total_amount?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          order_number?: string
          status?: string
          total_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_live_tests: {
        Row: {
          amount_minor: number
          contact_email: string
          created_at: string
          id: string
          operator: string
          order_number: string
        }
        ComputedFields: never
        Insert: {
          amount_minor?: number
          contact_email: string
          created_at?: string
          id?: string
          operator: string
          order_number: string
        }
        Update: {
          amount_minor?: number
          contact_email?: string
          created_at?: string
          id?: string
          operator?: string
          order_number?: string
        }
        Relationships: []
      }
      payment_operators: {
        Row: {
          created_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      portal_admins: {
        Row: {
          granted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          user_id: string
        }
        Update: {
          granted_at?: string
          user_id?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          company_id: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          price: number | null
          school_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          price?: number | null
          school_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          price?: number | null
          school_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          company_id: string | null
          created_at: string
          email: string
          id: string
          is_master: boolean | null
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          email: string
          id: string
          is_master?: boolean | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          email?: string
          id?: string
          is_master?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_leads: {
        Row: {
          created_at: string
          email: string
          id: string
          image_url: string | null
          message: string | null
          name: string
          page_source: string
          phone: string
          product_type: string | null
          quantity: string | null
          referred_manager: string | null
          referred_phone: string | null
          referred_school: string | null
          referred_school_name: string | null
          school_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          image_url?: string | null
          message?: string | null
          name: string
          page_source?: string
          phone: string
          product_type?: string | null
          quantity?: string | null
          referred_manager?: string | null
          referred_phone?: string | null
          referred_school?: string | null
          referred_school_name?: string | null
          school_name?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          image_url?: string | null
          message?: string | null
          name?: string
          page_source?: string
          phone?: string
          product_type?: string | null
          quantity?: string | null
          referred_manager?: string | null
          referred_phone?: string | null
          referred_school?: string | null
          referred_school_name?: string | null
          school_name?: string | null
        }
        Relationships: []
      }
      school_uniform_leads: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          page_source: string
          phone: string | null
          school_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          page_source?: string
          phone?: string | null
          school_name?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          page_source?: string
          phone?: string | null
          school_name?: string | null
        }
        Relationships: []
      }
      schools: {
        Row: {
          company_id: string
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          company_id?: string
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "schools_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_payment_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string
          payment_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          event_type: string
          payment_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string
          payment_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_payment_events_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "order_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      user_companies: {
        Row: {
          company_id: string
          created_at: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      portal_orders: {
        Row: {
          amount: number | null
          company: string | null
          created_at: string | null
          delivery_area: string | null
          email: string | null
          has_pdf: boolean | null
          id: string | null
          is_test: boolean | null
          order_number: string | null
          owner_id: string | null
          paid_at: string | null
          payment: string | null
          phone: string | null
          product: string | null
          product_code: string | null
          quantity: number | null
          reference: string | null
          requested_at: string | null
          review: boolean | null
          reviewed_at: string | null
          rows_count: number | null
          stages: Json | null
          unit_price: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      apply_stripe_payment_event: {
        Args: {
          p_amount: number
          p_currency: string
          p_event_id: string
          p_event_type: string
          p_payment_id: string
          p_payment_intent: string
          p_session_id: string
          p_state: string
        }
        Returns: undefined
      }
      generate_order_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      order_portal: {
        Args: {
          p_actor: string
          p_admin: boolean
          p_note?: string
          p_order?: string
          p_stage?: string
        }
        Returns: Json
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
