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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      _phase2_access_baseline: {
        Row: {
          project_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          project_id?: string | null
          user_id?: string | null
        }
        Update: {
          project_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      _phase2_conversion_log: {
        Row: {
          action: string
          batch: string
          created_at: string
          id: number
          new_qual: string | null
          original_qual: string | null
          policyname: string
          reason: string | null
          roles: string
          tbl: string
        }
        ComputedFields: never
        Insert: {
          action: string
          batch: string
          created_at?: string
          id?: number
          new_qual?: string | null
          original_qual?: string | null
          policyname: string
          reason?: string | null
          roles: string
          tbl: string
        }
        Update: {
          action?: string
          batch?: string
          created_at?: string
          id?: number
          new_qual?: string | null
          original_qual?: string | null
          policyname?: string
          reason?: string | null
          roles?: string
          tbl?: string
        }
        Relationships: []
      }
      _phase2_policy_backup: {
        Row: {
          cmd: string | null
          permissive: string | null
          policyname: unknown
          qual: string | null
          roles: unknown[] | null
          schemaname: unknown
          tablename: unknown
          with_check: string | null
        }
        ComputedFields: never
        Insert: {
          cmd?: string | null
          permissive?: string | null
          policyname?: unknown
          qual?: string | null
          roles?: unknown[] | null
          schemaname?: unknown
          tablename?: unknown
          with_check?: string | null
        }
        Update: {
          cmd?: string | null
          permissive?: string | null
          policyname?: unknown
          qual?: string | null
          roles?: unknown[] | null
          schemaname?: unknown
          tablename?: unknown
          with_check?: string | null
        }
        Relationships: []
      }
      _phase3a_grant_backup: {
        Row: {
          grantee: string | null
          privilege_type: string | null
          table_name: string | null
        }
        ComputedFields: never
        Insert: {
          grantee?: string | null
          privilege_type?: string | null
          table_name?: string | null
        }
        Update: {
          grantee?: string | null
          privilege_type?: string | null
          table_name?: string | null
        }
        Relationships: []
      }
      _phase3a_view_backup: {
        Row: {
          definition: string | null
          viewname: unknown
        }
        ComputedFields: never
        Insert: {
          definition?: string | null
          viewname?: unknown
        }
        Update: {
          definition?: string | null
          viewname?: unknown
        }
        Relationships: []
      }
      _phase3e_policy_backup: {
        Row: {
          cmd: string | null
          permissive: string | null
          policyname: unknown
          qual: string | null
          roles: unknown[] | null
          schemaname: unknown
          tablename: unknown
          with_check: string | null
        }
        ComputedFields: never
        Insert: {
          cmd?: string | null
          permissive?: string | null
          policyname?: unknown
          qual?: string | null
          roles?: unknown[] | null
          schemaname?: unknown
          tablename?: unknown
          with_check?: string | null
        }
        Update: {
          cmd?: string | null
          permissive?: string | null
          policyname?: unknown
          qual?: string | null
          roles?: unknown[] | null
          schemaname?: unknown
          tablename?: unknown
          with_check?: string | null
        }
        Relationships: []
      }
      access_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          detail: Json | null
          id: number
          organization_id: string | null
          project_id: string | null
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          detail?: Json | null
          id?: number
          organization_id?: string | null
          project_id?: string | null
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          detail?: Json | null
          id?: number
          organization_id?: string | null
          project_id?: string | null
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      actual_cost_entries: {
        Row: {
          cost_category: string | null
          cost_type: string
          created_at: string
          description: string
          entered_by: string | null
          entry_date: string
          equipment_document_name: string | null
          equipment_document_path: string | null
          equipment_invoice_number: string | null
          equipment_vendor: string | null
          hourly_rate: number | null
          hours_per_man: number | null
          id: string
          lump_amount: number | null
          men_count: number | null
          organization_id: string
          project_id: string | null
          rental_end: string | null
          rental_start: string | null
          total_amount: number
          tracker_category: string | null
          tracker_draw_request_id: string | null
          tracker_job_task_id: string | null
          tracker_pay_basis: string | null
          tracker_quantity: number | null
          tracker_receipt_path: string | null
          tracker_work_order_id: string | null
          tracker_worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          cost_category?: string | null
          cost_type?: string
          created_at?: string
          description?: string
          entered_by?: string | null
          entry_date?: string
          equipment_document_name?: string | null
          equipment_document_path?: string | null
          equipment_invoice_number?: string | null
          equipment_vendor?: string | null
          hourly_rate?: number | null
          hours_per_man?: number | null
          id?: string
          lump_amount?: number | null
          men_count?: number | null
          organization_id: string
          project_id?: string | null
          rental_end?: string | null
          rental_start?: string | null
          total_amount?: number
          tracker_category?: string | null
          tracker_draw_request_id?: string | null
          tracker_job_task_id?: string | null
          tracker_pay_basis?: string | null
          tracker_quantity?: number | null
          tracker_receipt_path?: string | null
          tracker_work_order_id?: string | null
          tracker_worker_id?: string | null
        }
        Update: {
          cost_category?: string | null
          cost_type?: string
          created_at?: string
          description?: string
          entered_by?: string | null
          entry_date?: string
          equipment_document_name?: string | null
          equipment_document_path?: string | null
          equipment_invoice_number?: string | null
          equipment_vendor?: string | null
          hourly_rate?: number | null
          hours_per_man?: number | null
          id?: string
          lump_amount?: number | null
          men_count?: number | null
          organization_id?: string
          project_id?: string | null
          rental_end?: string | null
          rental_start?: string | null
          total_amount?: number
          tracker_category?: string | null
          tracker_draw_request_id?: string | null
          tracker_job_task_id?: string | null
          tracker_pay_basis?: string | null
          tracker_quantity?: number | null
          tracker_receipt_path?: string | null
          tracker_work_order_id?: string | null
          tracker_worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "actual_cost_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "actual_cost_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "actual_cost_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actual_cost_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actual_cost_entries_tracker_job_task_id_fkey"
            columns: ["tracker_job_task_id"]
            isOneToOne: false
            referencedRelation: "crew_job_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actual_cost_entries_tracker_work_order_id_fkey"
            columns: ["tracker_work_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actual_cost_entries_tracker_work_order_id_fkey"
            columns: ["tracker_work_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actual_cost_entries_tracker_worker_id_fkey"
            columns: ["tracker_worker_id"]
            isOneToOne: false
            referencedRelation: "crew_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      backcharges: {
        Row: {
          amount: number
          created_at: string
          created_by_user_id: string | null
          dispute_note: string | null
          gc_approved: boolean
          gc_approved_at: string | null
          id: string
          project_id: string
          responsible_org_id: string | null
          responsible_party_name: string | null
          source_co_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          created_by_user_id?: string | null
          dispute_note?: string | null
          gc_approved?: boolean
          gc_approved_at?: string | null
          id?: string
          project_id: string
          responsible_org_id?: string | null
          responsible_party_name?: string | null
          source_co_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by_user_id?: string | null
          dispute_note?: string | null
          gc_approved?: boolean
          gc_approved_at?: string | null
          id?: string
          project_id?: string
          responsible_org_id?: string | null
          responsible_party_name?: string | null
          source_co_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "backcharges_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backcharges_responsible_org_id_fkey"
            columns: ["responsible_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "backcharges_responsible_org_id_fkey"
            columns: ["responsible_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "backcharges_responsible_org_id_fkey"
            columns: ["responsible_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backcharges_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backcharges_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_definitions: {
        Row: {
          aliases: string[]
          applicable_reasons: string[]
          applicable_systems: string[]
          applicable_work_types: string[]
          applicable_zone: string | null
          canonical_name: string
          category: string
          created_at: string
          deprecated_at: string | null
          division: string
          id: string
          is_platform: boolean
          kind: string
          org_id: string | null
          search_text: string | null
          slug: string
          sort_order: number | null
          superseded_by: string | null
          tag: string | null
          unit: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          applicable_reasons?: string[]
          applicable_systems?: string[]
          applicable_work_types?: string[]
          applicable_zone?: string | null
          canonical_name: string
          category: string
          created_at?: string
          deprecated_at?: string | null
          division: string
          id?: string
          is_platform?: boolean
          kind?: string
          org_id?: string | null
          search_text?: string | null
          slug: string
          sort_order?: number | null
          superseded_by?: string | null
          tag?: string | null
          unit: string
        }
        Update: {
          aliases?: string[]
          applicable_reasons?: string[]
          applicable_systems?: string[]
          applicable_work_types?: string[]
          applicable_zone?: string | null
          canonical_name?: string
          category?: string
          created_at?: string
          deprecated_at?: string | null
          division?: string
          id?: string
          is_platform?: boolean
          kind?: string
          org_id?: string | null
          search_text?: string | null
          slug?: string
          sort_order?: number | null
          superseded_by?: string | null
          tag?: string | null
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_definitions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "catalog_definitions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "catalog_definitions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_definitions_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "catalog_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_items: {
        Row: {
          attributes: Json | null
          bundle_qty: number | null
          bundle_type: string | null
          category: Database["public"]["Enums"]["catalog_category"]
          color: string | null
          created_at: string
          depth: string | null
          description: string
          diameter: string | null
          dimension: string | null
          discontinued_at: string | null
          edge_type: string | null
          finish: string | null
          id: string
          is_active: boolean
          lead_time_days: number | null
          length: string | null
          length_increment: number | null
          length_unit: string | null
          manufacturer: string | null
          max_length: number | null
          min_length: number | null
          min_order_qty: number | null
          name: string | null
          normalized_search: string | null
          product_type: string | null
          search_keywords: string[] | null
          search_vector: unknown
          secondary_category: string | null
          size_or_spec: string | null
          superseded_by: string | null
          supplier_id: string
          supplier_sku: string
          thickness: string | null
          uom_default: string
          updated_at: string
          use_type: string | null
          width: string | null
          wood_species: string | null
          compute_catalog_normalized_search: string | null
        }
        ComputedFields: "compute_catalog_normalized_search"
        Insert: {
          attributes?: Json | null
          bundle_qty?: number | null
          bundle_type?: string | null
          category?: Database["public"]["Enums"]["catalog_category"]
          color?: string | null
          created_at?: string
          depth?: string | null
          description: string
          diameter?: string | null
          dimension?: string | null
          discontinued_at?: string | null
          edge_type?: string | null
          finish?: string | null
          id?: string
          is_active?: boolean
          lead_time_days?: number | null
          length?: string | null
          length_increment?: number | null
          length_unit?: string | null
          manufacturer?: string | null
          max_length?: number | null
          min_length?: number | null
          min_order_qty?: number | null
          name?: string | null
          normalized_search?: string | null
          product_type?: string | null
          search_keywords?: string[] | null
          search_vector?: unknown
          secondary_category?: string | null
          size_or_spec?: string | null
          superseded_by?: string | null
          supplier_id: string
          supplier_sku: string
          thickness?: string | null
          uom_default?: string
          updated_at?: string
          use_type?: string | null
          width?: string | null
          wood_species?: string | null
        }
        Update: {
          attributes?: Json | null
          bundle_qty?: number | null
          bundle_type?: string | null
          category?: Database["public"]["Enums"]["catalog_category"]
          color?: string | null
          created_at?: string
          depth?: string | null
          description?: string
          diameter?: string | null
          dimension?: string | null
          discontinued_at?: string | null
          edge_type?: string | null
          finish?: string | null
          id?: string
          is_active?: boolean
          lead_time_days?: number | null
          length?: string | null
          length_increment?: number | null
          length_unit?: string | null
          manufacturer?: string | null
          max_length?: number | null
          min_length?: number | null
          min_order_qty?: number | null
          name?: string | null
          normalized_search?: string | null
          product_type?: string | null
          search_keywords?: string[] | null
          search_vector?: unknown
          secondary_category?: string | null
          size_or_spec?: string | null
          superseded_by?: string | null
          supplier_id?: string
          supplier_sku?: string
          thickness?: string | null
          uom_default?: string
          updated_at?: string
          use_type?: string | null
          width?: string | null
          wood_species?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_items_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_prices: {
        Row: {
          catalog_item_id: string
          created_at: string
          effective_from: string
          id: string
          list_price: number
          notes: string | null
          price_uom: string
          supplier_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          catalog_item_id: string
          created_at?: string
          effective_from?: string
          id?: string
          list_price: number
          notes?: string | null
          price_uom?: string
          supplier_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          catalog_item_id?: string
          created_at?: string
          effective_from?: string
          id?: string
          list_price?: number
          notes?: string | null
          price_uom?: string
          supplier_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_prices_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: true
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_prices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      change_order_collaborators: {
        Row: {
          accepted_at: string | null
          co_id: string
          collaborator_type: string
          completed_at: string | null
          completed_by_user_id: string | null
          created_at: string
          id: string
          invited_by_user_id: string | null
          organization_id: string
          rejected_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          co_id: string
          collaborator_type?: string
          completed_at?: string | null
          completed_by_user_id?: string | null
          created_at?: string
          id?: string
          invited_by_user_id?: string | null
          organization_id: string
          rejected_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          co_id?: string
          collaborator_type?: string
          completed_at?: string | null
          completed_by_user_id?: string | null
          created_at?: string
          id?: string
          invited_by_user_id?: string | null
          organization_id?: string
          rejected_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_order_collaborators_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_order_collaborators_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_order_collaborators_completed_by_user_id_fkey"
            columns: ["completed_by_user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "change_order_collaborators_completed_by_user_id_fkey"
            columns: ["completed_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "change_order_collaborators_invited_by_user_id_fkey"
            columns: ["invited_by_user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "change_order_collaborators_invited_by_user_id_fkey"
            columns: ["invited_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "change_order_collaborators_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_order_collaborators_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_order_collaborators_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      change_orders: {
        Row: {
          ai_intake_id: string | null
          approved_amount: number | null
          approved_at: string | null
          architect_approval_status: string
          architect_approval_token: string | null
          architect_approved_at: string | null
          architect_approver_email: string | null
          architect_approver_name: string | null
          architect_rejection_note: string | null
          architect_signed_record_path: string | null
          assembly_state: string | null
          assigned_to_org_id: string | null
          blocked_by_rfi_id: string | null
          closed_for_pricing_at: string | null
          co_equipment_responsible_override: string | null
          co_material_responsible_override: string | null
          co_number: string | null
          combined_at: string | null
          combined_co_id: string | null
          completed_at: string | null
          completion_acknowledged_at: string | null
          contracted_at: string | null
          created_at: string | null
          created_by_role: string
          created_by_user_id: string | null
          crew_approved_at: string | null
          crew_approved_by_user_id: string | null
          document_type: string
          draft_shared_with_next: boolean
          entry_source: Database["public"]["Enums"]["co_entry_source"]
          equipment_needed: boolean
          equipment_responsible: string | null
          equipment_tax: number | null
          estimated_finish_date: string | null
          fc_input_needed: boolean
          fc_pricing_submitted_at: string | null
          gc_budget: number | null
          gc_owner_markup_percent: number | null
          id: string
          kept_internal: boolean
          labor_tax: number | null
          labor_taxable_snapshot: boolean | null
          location_tag: string | null
          materials_needed: boolean
          materials_on_site: boolean
          materials_responsible: string | null
          materials_tax: number | null
          not_passed_reason: string | null
          nte_alert_cap: number | null
          nte_alert_level: number | null
          nte_cap: number | null
          nte_increase_approved: boolean | null
          nte_increase_requested: number | null
          org_id: string
          originating_org_id: string | null
          owner_approval_status: string
          owner_approval_token: string | null
          owner_approved_at: string | null
          owner_approver_email: string | null
          owner_approver_name: string | null
          owner_rejection_note: string | null
          owner_signed_record_path: string | null
          parent_co_id: string | null
          passed_to_owner: boolean | null
          pricing_type: string
          problem_summary: string | null
          problem_voice_url: string | null
          project_id: string
          reason: string | null
          reason_note: string | null
          rejected_at: string | null
          rejection_note: string | null
          retainage_amount: number | null
          retainage_released: boolean
          retainage_released_at: string | null
          shared_at: string | null
          status: string
          submitted_at: string | null
          tax_rate_snapshot: number | null
          tc_snapshot_hourly_rate: number | null
          tc_snapshot_markup_percent: number | null
          tc_submitted_price: number | null
          title: string | null
          total_tax: number | null
          trigger_code: string | null
          updated_at: string | null
          use_fc_pricing_base: boolean | null
          withdrawn_at: string | null
          withdrawn_reason: string | null
          work_completed_on: string | null
          work_progress_checked_at: string | null
          work_reminder_sent_at: string | null
          work_start_date: string | null
          work_started_at: string | null
          _co_pricing_change_block: string | null
        }
        ComputedFields: "_co_pricing_change_block"
        Insert: {
          ai_intake_id?: string | null
          approved_amount?: number | null
          approved_at?: string | null
          architect_approval_status?: string
          architect_approval_token?: string | null
          architect_approved_at?: string | null
          architect_approver_email?: string | null
          architect_approver_name?: string | null
          architect_rejection_note?: string | null
          architect_signed_record_path?: string | null
          assembly_state?: string | null
          assigned_to_org_id?: string | null
          blocked_by_rfi_id?: string | null
          closed_for_pricing_at?: string | null
          co_equipment_responsible_override?: string | null
          co_material_responsible_override?: string | null
          co_number?: string | null
          combined_at?: string | null
          combined_co_id?: string | null
          completed_at?: string | null
          completion_acknowledged_at?: string | null
          contracted_at?: string | null
          created_at?: string | null
          created_by_role: string
          created_by_user_id?: string | null
          crew_approved_at?: string | null
          crew_approved_by_user_id?: string | null
          document_type?: string
          draft_shared_with_next?: boolean
          entry_source?: Database["public"]["Enums"]["co_entry_source"]
          equipment_needed?: boolean
          equipment_responsible?: string | null
          equipment_tax?: number | null
          estimated_finish_date?: string | null
          fc_input_needed?: boolean
          fc_pricing_submitted_at?: string | null
          gc_budget?: number | null
          gc_owner_markup_percent?: number | null
          id?: string
          kept_internal?: boolean
          labor_tax?: number | null
          labor_taxable_snapshot?: boolean | null
          location_tag?: string | null
          materials_needed?: boolean
          materials_on_site?: boolean
          materials_responsible?: string | null
          materials_tax?: number | null
          not_passed_reason?: string | null
          nte_alert_cap?: number | null
          nte_alert_level?: number | null
          nte_cap?: number | null
          nte_increase_approved?: boolean | null
          nte_increase_requested?: number | null
          org_id: string
          originating_org_id?: string | null
          owner_approval_status?: string
          owner_approval_token?: string | null
          owner_approved_at?: string | null
          owner_approver_email?: string | null
          owner_approver_name?: string | null
          owner_rejection_note?: string | null
          owner_signed_record_path?: string | null
          parent_co_id?: string | null
          passed_to_owner?: boolean | null
          pricing_type?: string
          problem_summary?: string | null
          problem_voice_url?: string | null
          project_id: string
          reason?: string | null
          reason_note?: string | null
          rejected_at?: string | null
          rejection_note?: string | null
          retainage_amount?: number | null
          retainage_released?: boolean
          retainage_released_at?: string | null
          shared_at?: string | null
          status?: string
          submitted_at?: string | null
          tax_rate_snapshot?: number | null
          tc_snapshot_hourly_rate?: number | null
          tc_snapshot_markup_percent?: number | null
          tc_submitted_price?: number | null
          title?: string | null
          total_tax?: number | null
          trigger_code?: string | null
          updated_at?: string | null
          use_fc_pricing_base?: boolean | null
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
          work_completed_on?: string | null
          work_progress_checked_at?: string | null
          work_reminder_sent_at?: string | null
          work_start_date?: string | null
          work_started_at?: string | null
        }
        Update: {
          ai_intake_id?: string | null
          approved_amount?: number | null
          approved_at?: string | null
          architect_approval_status?: string
          architect_approval_token?: string | null
          architect_approved_at?: string | null
          architect_approver_email?: string | null
          architect_approver_name?: string | null
          architect_rejection_note?: string | null
          architect_signed_record_path?: string | null
          assembly_state?: string | null
          assigned_to_org_id?: string | null
          blocked_by_rfi_id?: string | null
          closed_for_pricing_at?: string | null
          co_equipment_responsible_override?: string | null
          co_material_responsible_override?: string | null
          co_number?: string | null
          combined_at?: string | null
          combined_co_id?: string | null
          completed_at?: string | null
          completion_acknowledged_at?: string | null
          contracted_at?: string | null
          created_at?: string | null
          created_by_role?: string
          created_by_user_id?: string | null
          crew_approved_at?: string | null
          crew_approved_by_user_id?: string | null
          document_type?: string
          draft_shared_with_next?: boolean
          entry_source?: Database["public"]["Enums"]["co_entry_source"]
          equipment_needed?: boolean
          equipment_responsible?: string | null
          equipment_tax?: number | null
          estimated_finish_date?: string | null
          fc_input_needed?: boolean
          fc_pricing_submitted_at?: string | null
          gc_budget?: number | null
          gc_owner_markup_percent?: number | null
          id?: string
          kept_internal?: boolean
          labor_tax?: number | null
          labor_taxable_snapshot?: boolean | null
          location_tag?: string | null
          materials_needed?: boolean
          materials_on_site?: boolean
          materials_responsible?: string | null
          materials_tax?: number | null
          not_passed_reason?: string | null
          nte_alert_cap?: number | null
          nte_alert_level?: number | null
          nte_cap?: number | null
          nte_increase_approved?: boolean | null
          nte_increase_requested?: number | null
          org_id?: string
          originating_org_id?: string | null
          owner_approval_status?: string
          owner_approval_token?: string | null
          owner_approved_at?: string | null
          owner_approver_email?: string | null
          owner_approver_name?: string | null
          owner_rejection_note?: string | null
          owner_signed_record_path?: string | null
          parent_co_id?: string | null
          passed_to_owner?: boolean | null
          pricing_type?: string
          problem_summary?: string | null
          problem_voice_url?: string | null
          project_id?: string
          reason?: string | null
          reason_note?: string | null
          rejected_at?: string | null
          rejection_note?: string | null
          retainage_amount?: number | null
          retainage_released?: boolean
          retainage_released_at?: string | null
          shared_at?: string | null
          status?: string
          submitted_at?: string | null
          tax_rate_snapshot?: number | null
          tc_snapshot_hourly_rate?: number | null
          tc_snapshot_markup_percent?: number | null
          tc_submitted_price?: number | null
          title?: string | null
          total_tax?: number | null
          trigger_code?: string | null
          updated_at?: string | null
          use_fc_pricing_base?: boolean | null
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
          work_completed_on?: string | null
          work_progress_checked_at?: string | null
          work_reminder_sent_at?: string | null
          work_start_date?: string | null
          work_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "change_orders_ai_intake_fk"
            columns: ["ai_intake_id"]
            isOneToOne: false
            referencedRelation: "co_ai_intakes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_blocked_by_rfi_id_fkey"
            columns: ["blocked_by_rfi_id"]
            isOneToOne: false
            referencedRelation: "rfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_combined_co_id_fkey"
            columns: ["combined_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_combined_co_id_fkey"
            columns: ["combined_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "change_orders_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "change_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_originating_org_id_fkey"
            columns: ["originating_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_originating_org_id_fkey"
            columns: ["originating_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_originating_org_id_fkey"
            columns: ["originating_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_parent_co_id_fkey"
            columns: ["parent_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_parent_co_id_fkey"
            columns: ["parent_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      co_activity: {
        Row: {
          action: string
          actor_role: string
          actor_user_id: string | null
          amount: number | null
          co_id: string
          created_at: string | null
          detail: string | null
          id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_role: string
          actor_user_id?: string | null
          amount?: number | null
          co_id: string
          created_at?: string | null
          detail?: string | null
          id?: string
          project_id: string
        }
        Update: {
          action?: string
          actor_role?: string
          actor_user_id?: string | null
          amount?: number | null
          co_id?: string
          created_at?: string | null
          detail?: string | null
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_activity_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "co_activity_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "co_activity_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_activity_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_activity_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      co_ai_intakes: {
        Row: {
          created_at: string
          created_by: string | null
          error_message: string | null
          finalized_co_id: string | null
          id: string
          model: string | null
          org_id: string
          output_json: Json | null
          project_id: string
          raw_text: string | null
          source_kind: string
          status: string
          updated_at: string
          voice_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          finalized_co_id?: string | null
          id?: string
          model?: string | null
          org_id: string
          output_json?: Json | null
          project_id: string
          raw_text?: string | null
          source_kind: string
          status?: string
          updated_at?: string
          voice_url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          finalized_co_id?: string | null
          id?: string
          model?: string | null
          org_id?: string
          output_json?: Json | null
          project_id?: string
          raw_text?: string | null
          source_kind?: string
          status?: string
          updated_at?: string
          voice_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co_ai_intakes_finalized_co_id_fkey"
            columns: ["finalized_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_ai_intakes_finalized_co_id_fkey"
            columns: ["finalized_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_ai_intakes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_ai_intakes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_ai_intakes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_ai_intakes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      co_audit_log: {
        Row: {
          actor_role: string | null
          actor_user_id: string | null
          changed_at: string
          co_id: string
          field_name: string
          id: string
          new_value: Json | null
          old_value: Json | null
          source_row_id: string | null
          source_table: string
        }
        ComputedFields: never
        Insert: {
          actor_role?: string | null
          actor_user_id?: string | null
          changed_at?: string
          co_id: string
          field_name: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          source_row_id?: string | null
          source_table?: string
        }
        Update: {
          actor_role?: string | null
          actor_user_id?: string | null
          changed_at?: string
          co_id?: string
          field_name?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          source_row_id?: string | null
          source_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_audit_log_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_audit_log_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_combined_members: {
        Row: {
          added_at: string | null
          combined_co_id: string
          id: string
          member_co_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string | null
          combined_co_id: string
          id?: string
          member_co_id: string
        }
        Update: {
          added_at?: string | null
          combined_co_id?: string
          id?: string
          member_co_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_combined_members_combined_co_id_fkey"
            columns: ["combined_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_combined_members_combined_co_id_fkey"
            columns: ["combined_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_combined_members_member_co_id_fkey"
            columns: ["member_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_combined_members_member_co_id_fkey"
            columns: ["member_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_corrections: {
        Row: {
          approved_scope_snapshot: Json | null
          approved_version: number
          change_kind: string
          changed_at: string
          changed_by: string | null
          co_id: string
          decided_at: string | null
          decided_by: string | null
          from_org_id: string
          procurement_snapshot: Json | null
          project_id: string
          revision_id: string | null
          scope_snapshot: NonNullable<Json>
          state: string
          submitted_at: string | null
          submitted_version: number | null
          to_org_id: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_scope_snapshot?: Json | null
          approved_version?: number
          change_kind?: string
          changed_at?: string
          changed_by?: string | null
          co_id: string
          decided_at?: string | null
          decided_by?: string | null
          from_org_id: string
          procurement_snapshot?: Json | null
          project_id: string
          revision_id?: string | null
          scope_snapshot?: NonNullable<Json>
          state?: string
          submitted_at?: string | null
          submitted_version?: number | null
          to_org_id?: string | null
          version?: number
        }
        Update: {
          approved_scope_snapshot?: Json | null
          approved_version?: number
          change_kind?: string
          changed_at?: string
          changed_by?: string | null
          co_id?: string
          decided_at?: string | null
          decided_by?: string | null
          from_org_id?: string
          procurement_snapshot?: Json | null
          project_id?: string
          revision_id?: string | null
          scope_snapshot?: NonNullable<Json>
          state?: string
          submitted_at?: string | null
          submitted_version?: number | null
          to_org_id?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "co_corrections_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_corrections_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_corrections_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_corrections_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_corrections_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_corrections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_corrections_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "co_price_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_corrections_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_corrections_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_corrections_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_crew_submissions: {
        Row: {
          change_kind: string | null
          co_id: string
          decisions_snapshot: Json | null
          entries_snapshot: NonNullable<Json>
          from_org_id: string
          id: string
          procurement_snapshot: NonNullable<Json>
          reviewed_at: string | null
          reviewed_by: string | null
          scope_snapshot: NonNullable<Json>
          state: string
          submitted_at: string
          submitted_by: string | null
          to_org_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          change_kind?: string | null
          co_id: string
          decisions_snapshot?: Json | null
          entries_snapshot: NonNullable<Json>
          from_org_id: string
          id?: string
          procurement_snapshot: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          scope_snapshot: NonNullable<Json>
          state?: string
          submitted_at?: string
          submitted_by?: string | null
          to_org_id: string
          version: number
        }
        Update: {
          change_kind?: string | null
          co_id?: string
          decisions_snapshot?: Json | null
          entries_snapshot?: NonNullable<Json>
          from_org_id?: string
          id?: string
          procurement_snapshot?: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          scope_snapshot?: NonNullable<Json>
          state?: string
          submitted_at?: string
          submitted_by?: string | null
          to_org_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "co_crew_submissions_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_crew_submissions_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_equipment_items: {
        Row: {
          added_by_role: string
          billed_amount: number | null
          co_id: string
          cost: number
          created_at: string | null
          description: string
          duration_note: string | null
          id: string
          markup_amount: number | null
          markup_percent: number
          notes: string | null
          org_id: string
        }
        ComputedFields: never
        Insert: {
          added_by_role: string
          billed_amount?: never
          co_id: string
          cost?: number
          created_at?: string | null
          description: string
          duration_note?: string | null
          id?: string
          markup_amount?: never
          markup_percent?: number
          notes?: string | null
          org_id: string
        }
        Update: {
          added_by_role?: string
          billed_amount?: never
          co_id?: string
          cost?: number
          created_at?: string | null
          description?: string
          duration_note?: string | null
          id?: string
          markup_amount?: never
          markup_percent?: number
          notes?: string | null
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_equipment_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_equipment_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_equipment_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_equipment_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_equipment_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_evidence: {
        Row: {
          caption: string | null
          co_id: string
          co_line_item_id: string | null
          created_at: string
          file_type: string
          file_url: string
          id: string
          uploaded_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          co_id: string
          co_line_item_id?: string | null
          created_at?: string
          file_type?: string
          file_url: string
          id?: string
          uploaded_by_user_id?: string | null
        }
        Update: {
          caption?: string | null
          co_id?: string
          co_line_item_id?: string | null
          created_at?: string
          file_type?: string
          file_url?: string
          id?: string
          uploaded_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co_evidence_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_evidence_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_evidence_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_evidence_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_external_invites: {
        Row: {
          co_id: string
          created_at: string
          email: string
          expires_at: string
          id: string
          invite_purpose: string
          invited_at: string
          invited_by_user_id: string | null
          responded_at: string | null
          respondent_name: string | null
          response_data: Json | null
          token: string
        }
        ComputedFields: never
        Insert: {
          co_id: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invite_purpose?: string
          invited_at?: string
          invited_by_user_id?: string | null
          responded_at?: string | null
          respondent_name?: string | null
          response_data?: Json | null
          token?: string
        }
        Update: {
          co_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invite_purpose?: string
          invited_at?: string
          invited_by_user_id?: string | null
          responded_at?: string | null
          respondent_name?: string | null
          response_data?: Json | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_external_invites_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_external_invites_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_labor_entries: {
        Row: {
          actual_cost_note: string | null
          base_hourly_rate: number | null
          base_lump_sum: number | null
          co_id: string
          co_line_item_id: string
          created_at: string | null
          crew_pricing_derived: boolean
          crew_rejection_note: string | null
          crew_review_status: string | null
          crew_reviewed_at: string | null
          crew_reviewed_by_user_id: string | null
          crew_size: number | null
          days: number | null
          description: string | null
          entered_by_role: string
          entry_date: string
          gc_approved: boolean
          gc_approved_at: string | null
          hourly_rate: number | null
          hours: number | null
          hours_per_day: number | null
          id: string
          is_actual_cost: boolean
          line_total: number | null
          lump_sum: number | null
          markup_percent: number
          org_id: string
          pricing_mode: string
          source_fc_entry_ids: string[] | null
        }
        ComputedFields: never
        Insert: {
          actual_cost_note?: string | null
          base_hourly_rate?: number | null
          base_lump_sum?: number | null
          co_id: string
          co_line_item_id: string
          created_at?: string | null
          crew_pricing_derived?: boolean
          crew_rejection_note?: string | null
          crew_review_status?: string | null
          crew_reviewed_at?: string | null
          crew_reviewed_by_user_id?: string | null
          crew_size?: number | null
          days?: number | null
          description?: string | null
          entered_by_role: string
          entry_date?: string
          gc_approved?: boolean
          gc_approved_at?: string | null
          hourly_rate?: number | null
          hours?: number | null
          hours_per_day?: number | null
          id?: string
          is_actual_cost?: boolean
          line_total?: never
          lump_sum?: number | null
          markup_percent?: number
          org_id: string
          pricing_mode?: string
          source_fc_entry_ids?: string[] | null
        }
        Update: {
          actual_cost_note?: string | null
          base_hourly_rate?: number | null
          base_lump_sum?: number | null
          co_id?: string
          co_line_item_id?: string
          created_at?: string | null
          crew_pricing_derived?: boolean
          crew_rejection_note?: string | null
          crew_review_status?: string | null
          crew_reviewed_at?: string | null
          crew_reviewed_by_user_id?: string | null
          crew_size?: number | null
          days?: number | null
          description?: string | null
          entered_by_role?: string
          entry_date?: string
          gc_approved?: boolean
          gc_approved_at?: string | null
          hourly_rate?: number | null
          hours?: number | null
          hours_per_day?: number | null
          id?: string
          is_actual_cost?: boolean
          line_total?: never
          lump_sum?: number | null
          markup_percent?: number
          org_id?: string
          pricing_mode?: string
          source_fc_entry_ids?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "co_labor_entries_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_labor_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_labor_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_line_items: {
        Row: {
          ai_confidence: number | null
          ai_reasoning: string | null
          approval_decided_at: string | null
          approval_decided_by: string | null
          approval_rejection_reason: string | null
          approval_status: string
          catalog_item_id: string | null
          category_name: string | null
          co_id: string
          completed_at: string | null
          completed_by_user_id: string | null
          created_at: string | null
          created_by_role: string
          description: string | null
          division: string | null
          group_key: string | null
          id: string
          item_name: string
          labor_pricing_method: string | null
          location_tag: string | null
          nte_cap: number | null
          org_id: string
          pricing_mode: string | null
          pricing_type: string | null
          qty: number | null
          quantity_source: string | null
          reason: string | null
          scenario_id: string | null
          sort_order: number | null
          source: Database["public"]["Enums"]["co_line_source"]
          task_index: number | null
          task_phase: string | null
          unit: string
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: number | null
          ai_reasoning?: string | null
          approval_decided_at?: string | null
          approval_decided_by?: string | null
          approval_rejection_reason?: string | null
          approval_status?: string
          catalog_item_id?: string | null
          category_name?: string | null
          co_id: string
          completed_at?: string | null
          completed_by_user_id?: string | null
          created_at?: string | null
          created_by_role: string
          description?: string | null
          division?: string | null
          group_key?: string | null
          id?: string
          item_name: string
          labor_pricing_method?: string | null
          location_tag?: string | null
          nte_cap?: number | null
          org_id: string
          pricing_mode?: string | null
          pricing_type?: string | null
          qty?: number | null
          quantity_source?: string | null
          reason?: string | null
          scenario_id?: string | null
          sort_order?: number | null
          source?: Database["public"]["Enums"]["co_line_source"]
          task_index?: number | null
          task_phase?: string | null
          unit: string
        }
        Update: {
          ai_confidence?: number | null
          ai_reasoning?: string | null
          approval_decided_at?: string | null
          approval_decided_by?: string | null
          approval_rejection_reason?: string | null
          approval_status?: string
          catalog_item_id?: string | null
          category_name?: string | null
          co_id?: string
          completed_at?: string | null
          completed_by_user_id?: string | null
          created_at?: string | null
          created_by_role?: string
          description?: string | null
          division?: string | null
          group_key?: string | null
          id?: string
          item_name?: string
          labor_pricing_method?: string | null
          location_tag?: string | null
          nte_cap?: number | null
          org_id?: string
          pricing_mode?: string | null
          pricing_type?: string | null
          qty?: number | null
          quantity_source?: string | null
          reason?: string | null
          scenario_id?: string | null
          sort_order?: number | null
          source?: Database["public"]["Enums"]["co_line_source"]
          task_index?: number | null
          task_phase?: string | null
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_line_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_line_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_line_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_line_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_line_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_line_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_material_items: {
        Row: {
          added_by_role: string
          billed_amount: number | null
          co_id: string
          created_at: string | null
          description: string
          id: string
          is_on_site: boolean
          line_cost: number | null
          line_number: number
          markup_amount: number | null
          markup_percent: number
          notes: string | null
          org_id: string
          quantity: number
          supplier_sku: string | null
          unit_cost: number | null
          uom: string
        }
        ComputedFields: never
        Insert: {
          added_by_role: string
          billed_amount?: never
          co_id: string
          created_at?: string | null
          description: string
          id?: string
          is_on_site?: boolean
          line_cost?: never
          line_number?: number
          markup_amount?: never
          markup_percent?: number
          notes?: string | null
          org_id: string
          quantity?: number
          supplier_sku?: string | null
          unit_cost?: number | null
          uom?: string
        }
        Update: {
          added_by_role?: string
          billed_amount?: never
          co_id?: string
          created_at?: string | null
          description?: string
          id?: string
          is_on_site?: boolean
          line_cost?: never
          line_number?: number
          markup_amount?: never
          markup_percent?: number
          notes?: string | null
          org_id?: string
          quantity?: number
          supplier_sku?: string | null
          unit_cost?: number | null
          uom?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_material_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_material_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_material_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_material_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_material_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_nte_log: {
        Row: {
          approved_at: string | null
          approved_by_user_id: string | null
          co_id: string
          created_at: string | null
          current_cap_at_request: number
          id: string
          new_cap_after_approval: number | null
          rejected_at: string | null
          rejection_note: string | null
          requested_by_user_id: string | null
          requested_increase: number
          running_total_at_request: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by_user_id?: string | null
          co_id: string
          created_at?: string | null
          current_cap_at_request: number
          id?: string
          new_cap_after_approval?: number | null
          rejected_at?: string | null
          rejection_note?: string | null
          requested_by_user_id?: string | null
          requested_increase: number
          running_total_at_request: number
        }
        Update: {
          approved_at?: string | null
          approved_by_user_id?: string | null
          co_id?: string
          created_at?: string | null
          current_cap_at_request?: number
          id?: string
          new_cap_after_approval?: number | null
          rejected_at?: string | null
          rejection_note?: string | null
          requested_by_user_id?: string | null
          requested_increase?: number
          running_total_at_request?: number
        }
        Relationships: [
          {
            foreignKeyName: "co_nte_log_approved_by_user_id_fkey"
            columns: ["approved_by_user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "co_nte_log_approved_by_user_id_fkey"
            columns: ["approved_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "co_nte_log_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_nte_log_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_nte_log_requested_by_user_id_fkey"
            columns: ["requested_by_user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "co_nte_log_requested_by_user_id_fkey"
            columns: ["requested_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      co_photos: {
        Row: {
          caption: string | null
          co_id: string
          co_line_item_id: string | null
          created_at: string
          id: string
          photo_type: string
          storage_path: string
          taken_at: string
          uploaded_by_role: string
          uploaded_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          co_id: string
          co_line_item_id?: string | null
          created_at?: string
          id?: string
          photo_type?: string
          storage_path: string
          taken_at?: string
          uploaded_by_role?: string
          uploaded_by_user_id?: string | null
        }
        Update: {
          caption?: string | null
          co_id?: string
          co_line_item_id?: string | null
          created_at?: string
          id?: string
          photo_type?: string
          storage_path?: string
          taken_at?: string
          uploaded_by_role?: string
          uploaded_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co_photos_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_photos_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_photos_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_photos_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_price_revisions: {
        Row: {
          co_id: string
          decided_at: string | null
          decided_by: string | null
          from_org_id: string
          id: string
          previous_price: number
          proposed_price: number
          proposed_total: number
          scope_snapshot: NonNullable<Json>
          status: string
          submitted_at: string
          submitted_by: string
          to_org_id: string
        }
        ComputedFields: never
        Insert: {
          co_id: string
          decided_at?: string | null
          decided_by?: string | null
          from_org_id: string
          id?: string
          previous_price: number
          proposed_price: number
          proposed_total: number
          scope_snapshot?: NonNullable<Json>
          status?: string
          submitted_at?: string
          submitted_by: string
          to_org_id: string
        }
        Update: {
          co_id?: string
          decided_at?: string | null
          decided_by?: string | null
          from_org_id?: string
          id?: string
          previous_price?: number
          proposed_price?: number
          proposed_total?: number
          scope_snapshot?: NonNullable<Json>
          status?: string
          submitted_at?: string
          submitted_by?: string
          to_org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_price_revisions_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_price_revisions_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_price_revisions_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_price_revisions_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_price_revisions_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_price_revisions_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_price_revisions_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_price_revisions_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_pricing_type_requests: {
        Row: {
          co_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          from_org_id: string
          from_type: string
          id: string
          nte_cap: number | null
          project_id: string
          reason: string | null
          requested_by: string
          status: string
          to_org_id: string
          to_type: string
        }
        ComputedFields: never
        Insert: {
          co_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          from_org_id: string
          from_type: string
          id?: string
          nte_cap?: number | null
          project_id: string
          reason?: string | null
          requested_by: string
          status?: string
          to_org_id: string
          to_type: string
        }
        Update: {
          co_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          from_org_id?: string
          from_type?: string
          id?: string
          nte_cap?: number | null
          project_id?: string
          reason?: string | null
          requested_by?: string
          status?: string
          to_org_id?: string
          to_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_pricing_type_requests_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_pricing_type_requests_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_proposal_items: {
        Row: {
          amount_snapshot: number
          change_order_id: string
          created_at: string
          id: string
          proposal_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          amount_snapshot?: number
          change_order_id: string
          created_at?: string
          id?: string
          proposal_id: string
          sort_order?: number
        }
        Update: {
          amount_snapshot?: number
          change_order_id?: string
          created_at?: string
          id?: string
          proposal_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "co_proposal_items_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_proposal_items_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_proposal_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "co_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      co_proposal_milestones: {
        Row: {
          amount: number
          basis: string
          created_at: string
          due_trigger: string | null
          id: string
          label: string
          percent: number
          proposal_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          basis?: string
          created_at?: string
          due_trigger?: string | null
          id?: string
          label: string
          percent?: number
          proposal_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          basis?: string
          created_at?: string
          due_trigger?: string | null
          id?: string
          label?: string
          percent?: number
          proposal_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_proposal_milestones_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "co_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      co_proposals: {
        Row: {
          accepted_at: string | null
          client_address: string | null
          client_company: string | null
          client_email: string | null
          client_name: string | null
          client_phone: string | null
          created_at: string
          created_by_user_id: string
          declined_at: string | null
          deposit_note: string | null
          exclusions: string | null
          id: string
          intro: string | null
          markup_percent: number
          org_id: string
          payment_terms: string | null
          perspective: string
          project_id: string
          proposal_number: string
          recipient_org_id: string | null
          scope_notes: string | null
          scope_type: string
          sent_at: string | null
          show_wo_numbers: boolean
          site_address: string | null
          status: string
          subtotal: number
          tax_percent: number
          terms_text: string | null
          title: string
          total: number
          updated_at: string
          validity_days: number
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          client_address?: string | null
          client_company?: string | null
          client_email?: string | null
          client_name?: string | null
          client_phone?: string | null
          created_at?: string
          created_by_user_id?: string
          declined_at?: string | null
          deposit_note?: string | null
          exclusions?: string | null
          id?: string
          intro?: string | null
          markup_percent?: number
          org_id: string
          payment_terms?: string | null
          perspective?: string
          project_id: string
          proposal_number: string
          recipient_org_id?: string | null
          scope_notes?: string | null
          scope_type?: string
          sent_at?: string | null
          show_wo_numbers?: boolean
          site_address?: string | null
          status?: string
          subtotal?: number
          tax_percent?: number
          terms_text?: string | null
          title?: string
          total?: number
          updated_at?: string
          validity_days?: number
        }
        Update: {
          accepted_at?: string | null
          client_address?: string | null
          client_company?: string | null
          client_email?: string | null
          client_name?: string | null
          client_phone?: string | null
          created_at?: string
          created_by_user_id?: string
          declined_at?: string | null
          deposit_note?: string | null
          exclusions?: string | null
          id?: string
          intro?: string | null
          markup_percent?: number
          org_id?: string
          payment_terms?: string | null
          perspective?: string
          project_id?: string
          proposal_number?: string
          recipient_org_id?: string | null
          scope_notes?: string | null
          scope_type?: string
          sent_at?: string | null
          show_wo_numbers?: boolean
          site_address?: string | null
          status?: string
          subtotal?: number
          tax_percent?: number
          terms_text?: string | null
          title?: string
          total?: number
          updated_at?: string
          validity_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "co_proposals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_proposals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_proposals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_proposals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_proposals_recipient_org_id_fkey"
            columns: ["recipient_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_proposals_recipient_org_id_fkey"
            columns: ["recipient_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_proposals_recipient_org_id_fkey"
            columns: ["recipient_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_review_events: {
        Row: {
          agreement: string
          co_id: string
          decided_at: string
          decided_by_name: string | null
          decided_by_org_name: string | null
          decided_by_user_id: string | null
          decision: string
          event_kind: string
          id: string
          party_org_ids: string[]
          reason: string | null
          subject_label: string
          version: number | null
        }
        ComputedFields: never
        Insert: {
          agreement: string
          co_id: string
          decided_at?: string
          decided_by_name?: string | null
          decided_by_org_name?: string | null
          decided_by_user_id?: string | null
          decision: string
          event_kind?: string
          id?: string
          party_org_ids?: string[]
          reason?: string | null
          subject_label: string
          version?: number | null
        }
        Update: {
          agreement?: string
          co_id?: string
          decided_at?: string
          decided_by_name?: string | null
          decided_by_org_name?: string | null
          decided_by_user_id?: string | null
          decision?: string
          event_kind?: string
          id?: string
          party_org_ids?: string[]
          reason?: string | null
          subject_label?: string
          version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "co_review_events_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_review_events_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_scenario_builder_map: {
        Row: {
          child_scenario_ids: string[]
          id: string
          prompt: string
          scenario_id: string
          step_no: number
        }
        ComputedFields: never
        Insert: {
          child_scenario_ids?: string[]
          id?: string
          prompt: string
          scenario_id: string
          step_no: number
        }
        Update: {
          child_scenario_ids?: string[]
          id?: string
          prompt?: string
          scenario_id?: string
          step_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "co_scenario_builder_map_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "co_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      co_scenario_lines: {
        Row: {
          catalog_slug: string | null
          default_unit: string | null
          description: string
          id: string
          line_no: number
          notes: string | null
          qty_expr: string | null
          role_hint: string | null
          scenario_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_slug?: string | null
          default_unit?: string | null
          description: string
          id?: string
          line_no: number
          notes?: string | null
          qty_expr?: string | null
          role_hint?: string | null
          scenario_id: string
        }
        Update: {
          catalog_slug?: string | null
          default_unit?: string | null
          description?: string
          id?: string
          line_no?: number
          notes?: string | null
          qty_expr?: string | null
          role_hint?: string | null
          scenario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_scenario_lines_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "co_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      co_scenarios: {
        Row: {
          area_required: boolean
          auto_fill_location: boolean
          component_lock: string | null
          created_at: string
          default_qty_formula: string | null
          default_unit: string | null
          description: string | null
          id: string
          io_lock: string | null
          is_platform: boolean
          level_constraint: string
          name: string
          org_id: string | null
          problem_tags: string[]
          project_types: string[]
          sort_order: number
          system_tag: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_required?: boolean
          auto_fill_location?: boolean
          component_lock?: string | null
          created_at?: string
          default_qty_formula?: string | null
          default_unit?: string | null
          description?: string | null
          id: string
          io_lock?: string | null
          is_platform?: boolean
          level_constraint?: string
          name: string
          org_id?: string | null
          problem_tags?: string[]
          project_types?: string[]
          sort_order?: number
          system_tag?: string | null
          updated_at?: string
        }
        Update: {
          area_required?: boolean
          auto_fill_location?: boolean
          component_lock?: string | null
          created_at?: string
          default_qty_formula?: string | null
          default_unit?: string | null
          description?: string | null
          id?: string
          io_lock?: string | null
          is_platform?: boolean
          level_constraint?: string
          name?: string
          org_id?: string | null
          problem_tags?: string[]
          project_types?: string[]
          sort_order?: number
          system_tag?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_scenarios_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_scenarios_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_scenarios_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_scope_evidence: {
        Row: {
          ai_model: string | null
          caption: string | null
          co_id: string
          co_line_item_id: string
          confidence: number | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          photo_path: string | null
        }
        ComputedFields: never
        Insert: {
          ai_model?: string | null
          caption?: string | null
          co_id: string
          co_line_item_id: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          photo_path?: string | null
        }
        Update: {
          ai_model?: string | null
          caption?: string | null
          co_id?: string
          co_line_item_id?: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          photo_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co_scope_evidence_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_scope_evidence_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_scope_evidence_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_scope_evidence_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_sov_invoice_links: {
        Row: {
          amount: number
          co_sov_line_id: string
          created_at: string
          id: string
          invoice_line_item_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          co_sov_line_id: string
          created_at?: string
          id?: string
          invoice_line_item_id: string
        }
        Update: {
          amount?: number
          co_sov_line_id?: string
          created_at?: string
          id?: string
          invoice_line_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_sov_invoice_links_co_sov_line_id_fkey"
            columns: ["co_sov_line_id"]
            isOneToOne: false
            referencedRelation: "co_sov_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_invoice_links_invoice_line_item_id_fkey"
            columns: ["invoice_line_item_id"]
            isOneToOne: false
            referencedRelation: "invoice_line_items"
            referencedColumns: ["id"]
          },
        ]
      }
      co_sov_items: {
        Row: {
          amount: number
          approved_at: string | null
          co_id: string
          created_at: string
          id: string
          invoice_id: string | null
          line_item_name: string
          org_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          approved_at?: string | null
          co_id: string
          created_at?: string
          id?: string
          invoice_id?: string | null
          line_item_name: string
          org_id: string
          status?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          co_id?: string
          created_at?: string
          id?: string
          invoice_id?: string | null
          line_item_name?: string
          org_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_sov_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_sov_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_sov_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_sov_lines: {
        Row: {
          billed_to_date: number
          contract_id: string | null
          created_at: string
          id: string
          project_id: string
          retainage_pct: number
          scheduled_value: number
          sort_order: number
          source_co_id: string
          source_co_line_item_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billed_to_date?: number
          contract_id?: string | null
          created_at?: string
          id?: string
          project_id: string
          retainage_pct?: number
          scheduled_value?: number
          sort_order?: number
          source_co_id: string
          source_co_line_item_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          billed_to_date?: number
          contract_id?: string | null
          created_at?: string
          id?: string
          project_id?: string
          retainage_pct?: number
          scheduled_value?: number
          sort_order?: number
          source_co_id?: string
          source_co_line_item_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_sov_lines_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_source_co_line_item_id_fkey"
            columns: ["source_co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_source_co_line_item_id_fkey"
            columns: ["source_co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      co_v4_feature_flags: {
        Row: {
          created_at: string
          enabled: boolean
          enabled_at: string | null
          enabled_by: string | null
          flag: string
          id: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          enabled_at?: string | null
          enabled_by?: string | null
          flag: string
          id?: string
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          enabled_at?: string | null
          enabled_by?: string | null
          flag?: string
          id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "co_v4_feature_flags_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_v4_feature_flags_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_v4_feature_flags_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_scope_categories: {
        Row: {
          created_at: string
          display_order: number
          id: string
          label: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          label: string
          slug: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          label?: string
          slug?: string
        }
        Relationships: []
      }
      contract_scope_details: {
        Row: {
          created_at: string
          detail_key: string
          detail_value: string
          id: string
          selection_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail_key: string
          detail_value: string
          id?: string
          selection_id: string
        }
        Update: {
          created_at?: string
          detail_key?: string
          detail_value?: string
          id?: string
          selection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_scope_details_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "contract_scope_selections"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_scope_exclusions: {
        Row: {
          contract_id: string
          created_at: string
          exclusion_label: string
          id: string
          is_custom: boolean
          project_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          exclusion_label: string
          id?: string
          is_custom?: boolean
          project_id: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          exclusion_label?: string
          id?: string
          is_custom?: boolean
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_scope_exclusions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_scope_exclusions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_scope_selections: {
        Row: {
          category_slug: string
          contract_id: string
          created_at: string
          id: string
          is_included: boolean
          project_id: string
        }
        ComputedFields: never
        Insert: {
          category_slug: string
          contract_id: string
          created_at?: string
          id?: string
          is_included?: boolean
          project_id: string
        }
        Update: {
          category_slug?: string
          contract_id?: string
          created_at?: string
          id?: string
          is_included?: boolean
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_scope_selections_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "contract_scope_categories"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "contract_scope_selections_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_scope_selections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_sow_items: {
        Row: {
          contract_id: string
          created_at: string
          description: string
          id: string
          item_type: string
          project_id: string
          quantity: number | null
          revision_note: string | null
          sort_order: number
          total: number | null
          unit: string | null
          unit_cost: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          description?: string
          id?: string
          item_type?: string
          project_id: string
          quantity?: number | null
          revision_note?: string | null
          sort_order?: number
          total?: never
          unit?: string | null
          unit_cost?: number | null
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          description?: string
          id?: string
          item_type?: string
          project_id?: string
          quantity?: number | null
          revision_note?: string | null
          sort_order?: number
          total?: never
          unit?: string | null
          unit_cost?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_sow_items_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_sow_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_hired_crews: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          organization_id: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          organization_id: string
          phone?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crew_hired_crews_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_hired_crews_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_hired_crews_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_job_tasks: {
        Row: {
          completed_percent: number
          created_at: string
          crew_name: string
          id: string
          organization_id: string
          pay_basis: string
          project_id: string
          quantity: number
          rate: number
          task_name: string
        }
        ComputedFields: never
        Insert: {
          completed_percent?: number
          created_at?: string
          crew_name: string
          id?: string
          organization_id: string
          pay_basis: string
          project_id: string
          quantity: number
          rate: number
          task_name: string
        }
        Update: {
          completed_percent?: number
          created_at?: string
          crew_name?: string
          id?: string
          organization_id?: string
          pay_basis?: string
          project_id?: string
          quantity?: number
          rate?: number
          task_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_job_tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_job_tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_job_tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_job_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_project_budgets: {
        Row: {
          hired_labor: number | null
          id: string
          labor: number
          materials: number
          organization_id: string
          other: number
          project_id: string
          tools_equipment: number
          worker_labor: number | null
        }
        ComputedFields: never
        Insert: {
          hired_labor?: number | null
          id?: string
          labor?: number
          materials?: number
          organization_id: string
          other?: number
          project_id: string
          tools_equipment?: number
          worker_labor?: number | null
        }
        Update: {
          hired_labor?: number | null
          id?: string
          labor?: number
          materials?: number
          organization_id?: string
          other?: number
          project_id?: string
          tools_equipment?: number
          worker_labor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "crew_project_budgets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_project_budgets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_project_budgets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_project_budgets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_workers: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          organization_id: string
          pay_basis: string
          rate: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          organization_id: string
          pay_basis?: string
          rate?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          pay_basis?: string
          rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "crew_workers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_workers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "crew_workers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_log_delays: {
        Row: {
          cause: string
          created_at: string
          hours_lost: number
          id: string
          log_id: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          cause: string
          created_at?: string
          hours_lost?: number
          id?: string
          log_id: string
          notes?: string | null
        }
        Update: {
          cause?: string
          created_at?: string
          hours_lost?: number
          id?: string
          log_id?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_log_delays_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_log_deliveries: {
        Row: {
          created_at: string
          id: string
          log_id: string
          notes: string | null
          po_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          log_id: string
          notes?: string | null
          po_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          log_id?: string
          notes?: string | null
          po_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_log_deliveries_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_log_deliveries_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_log_manpower: {
        Row: {
          created_at: string
          headcount: number
          id: string
          log_id: string
          org_id: string | null
          trade: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          headcount?: number
          id?: string
          log_id: string
          org_id?: string | null
          trade?: string
        }
        Update: {
          created_at?: string
          headcount?: number
          id?: string
          log_id?: string
          org_id?: string | null
          trade?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_log_manpower_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_log_manpower_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "daily_log_manpower_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "daily_log_manpower_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_log_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          log_id: string
          storage_path: string
          tag: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          log_id: string
          storage_path: string
          tag?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          log_id?: string
          storage_path?: string
          tag?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_log_photos_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_logs: {
        Row: {
          created_at: string
          created_by: string | null
          delay_hours: number | null
          id: string
          log_date: string
          manpower_total: number | null
          notes: string | null
          project_id: string
          safety_incidents: Json | null
          status: string
          submitted_at: string | null
          updated_at: string
          weather_data: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          delay_hours?: number | null
          id?: string
          log_date?: string
          manpower_total?: number | null
          notes?: string | null
          project_id: string
          safety_incidents?: Json | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          weather_data?: Json | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delay_hours?: number | null
          id?: string
          log_date?: string
          manpower_total?: number | null
          notes?: string | null
          project_id?: string
          safety_incidents?: Json | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          weather_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      estimate_catalog_mapping: {
        Row: {
          catalog_item_id: string
          created_at: string
          estimate_id: string
          id: string
          line_item_id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id: string
          created_at?: string
          estimate_id: string
          id?: string
          line_item_id: string
          project_id: string
        }
        Update: {
          catalog_item_id?: string
          created_at?: string
          estimate_id?: string
          id?: string
          line_item_id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_catalog_mapping_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_catalog_mapping_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "supplier_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_catalog_mapping_line_item_id_fkey"
            columns: ["line_item_id"]
            isOneToOne: false
            referencedRelation: "estimate_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_catalog_mapping_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_line_items: {
        Row: {
          catalog_item_id: string | null
          created_at: string
          description: string
          estimate_id: string
          id: string
          pack_name: string
          quantity: number | null
          raw_text_line: string | null
          sort_order: number
          status: string
          uom: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: string | null
          created_at?: string
          description: string
          estimate_id: string
          id?: string
          pack_name?: string
          quantity?: number | null
          raw_text_line?: string | null
          sort_order?: number
          status?: string
          uom?: string | null
          updated_at?: string
        }
        Update: {
          catalog_item_id?: string | null
          created_at?: string
          description?: string
          estimate_id?: string
          id?: string
          pack_name?: string
          quantity?: number | null
          raw_text_line?: string | null
          sort_order?: number
          status?: string
          uom?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_line_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_line_items_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "supplier_estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_packs: {
        Row: {
          created_at: string
          estimate_id: string
          id: string
          pack_name: string
          pack_type: Database["public"]["Enums"]["pack_type"]
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimate_id: string
          id?: string
          pack_name: string
          pack_type?: Database["public"]["Enums"]["pack_type"]
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          estimate_id?: string
          id?: string
          pack_name?: string
          pack_type?: Database["public"]["Enums"]["pack_type"]
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_packs_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "project_estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_pdf_uploads: {
        Row: {
          completed_at: string | null
          error_message: string | null
          estimate_id: string
          file_name: string
          file_path: string
          file_size: number
          id: string
          parsed_result: Json | null
          status: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          error_message?: string | null
          estimate_id: string
          file_name: string
          file_path: string
          file_size: number
          id?: string
          parsed_result?: Json | null
          status?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          completed_at?: string | null
          error_message?: string | null
          estimate_id?: string
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          parsed_result?: Json | null
          status?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estimate_pdf_uploads_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "supplier_estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      field_captures: {
        Row: {
          created_at: string
          description: string | null
          device_info: Json | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          location: Json | null
          organization_id: string
          photo_url: string | null
          project_id: string
          reason_category: string | null
          status: string
          timestamp: string
          user_id: string
          video_url: string | null
          voice_note_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          device_info?: Json | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location?: Json | null
          organization_id: string
          photo_url?: string | null
          project_id: string
          reason_category?: string | null
          status?: string
          timestamp?: string
          user_id: string
          video_url?: string | null
          voice_note_url?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          device_info?: Json | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location?: Json | null
          organization_id?: string
          photo_url?: string | null
          project_id?: string
          reason_category?: string | null
          status?: string
          timestamp?: string
          user_id?: string
          video_url?: string | null
          voice_note_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_captures_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_captures_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_captures_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_captures_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      field_report_items: {
        Row: {
          ai_generated: boolean
          catalog_item_id: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          converted_co_id: string | null
          converted_po_id: string | null
          created_at: string
          created_by: string
          crew_org_id: string
          description: string
          hold_reason: string | null
          id: string
          kind: string
          location: string | null
          material_context: NonNullable<Json>
          project_id: string
          quantity: number | null
          received_at: string | null
          received_by: string | null
          received_quantity: number | null
          released_at: string | null
          released_by: string | null
          report_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_org_id: string
          status: string
          supplier_id: string | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_generated?: boolean
          catalog_item_id?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          converted_co_id?: string | null
          converted_po_id?: string | null
          created_at?: string
          created_by?: string
          crew_org_id: string
          description: string
          hold_reason?: string | null
          id?: string
          kind: string
          location?: string | null
          material_context?: NonNullable<Json>
          project_id: string
          quantity?: number | null
          received_at?: string | null
          received_by?: string | null
          received_quantity?: number | null
          released_at?: string | null
          released_by?: string | null
          report_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_org_id: string
          status?: string
          supplier_id?: string | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          ai_generated?: boolean
          catalog_item_id?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          converted_co_id?: string | null
          converted_po_id?: string | null
          created_at?: string
          created_by?: string
          crew_org_id?: string
          description?: string
          hold_reason?: string | null
          id?: string
          kind?: string
          location?: string | null
          material_context?: NonNullable<Json>
          project_id?: string
          quantity?: number | null
          received_at?: string | null
          received_by?: string | null
          received_quantity?: number | null
          released_at?: string | null
          released_by?: string | null
          report_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_org_id?: string
          status?: string
          supplier_id?: string | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_report_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_converted_co_id_fkey"
            columns: ["converted_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_converted_co_id_fkey"
            columns: ["converted_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_converted_po_id_fkey"
            columns: ["converted_po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_crew_org_id_fkey"
            columns: ["crew_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_items_crew_org_id_fkey"
            columns: ["crew_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_items_crew_org_id_fkey"
            columns: ["crew_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "field_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_reviewer_org_id_fkey"
            columns: ["reviewer_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_items_reviewer_org_id_fkey"
            columns: ["reviewer_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_items_reviewer_org_id_fkey"
            columns: ["reviewer_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      field_report_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          project_id: string
          report_id: string
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          project_id: string
          report_id: string
          storage_path: string
          uploaded_by: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          project_id?: string
          report_id?: string
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_report_photos_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_photos_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "field_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      field_report_request_log: {
        Row: {
          id: string
          local_day: string
          outcome: string
          recipients: number
          rule_id: string
          sent_at: string
          step: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          local_day: string
          outcome: string
          recipients?: number
          rule_id: string
          sent_at?: string
          step: string
        }
        Update: {
          id?: string
          local_day?: string
          outcome?: string
          recipients?: number
          rule_id?: string
          sent_at?: string
          step?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_report_request_log_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "field_report_request_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      field_report_request_rules: {
        Row: {
          created_at: string
          created_by: string
          days: number[]
          enabled: boolean
          followup_time: string | null
          id: string
          org_id: string
          project_id: string
          recipient_user_id: string | null
          request_kind: string
          send_time: string
          skip_if_submitted: boolean
          target_org_id: string
          updated_at: string
          updated_by: string | null
          via_email: boolean
          via_text: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          days?: number[]
          enabled?: boolean
          followup_time?: string | null
          id?: string
          org_id: string
          project_id: string
          recipient_user_id?: string | null
          request_kind?: string
          send_time?: string
          skip_if_submitted?: boolean
          target_org_id: string
          updated_at?: string
          updated_by?: string | null
          via_email?: boolean
          via_text?: boolean
        }
        Update: {
          created_at?: string
          created_by?: string
          days?: number[]
          enabled?: boolean
          followup_time?: string | null
          id?: string
          org_id?: string
          project_id?: string
          recipient_user_id?: string | null
          request_kind?: string
          send_time?: string
          skip_if_submitted?: boolean
          target_org_id?: string
          updated_at?: string
          updated_by?: string | null
          via_email?: boolean
          via_text?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "field_report_request_rules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_request_rules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_request_rules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_request_rules_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_report_request_rules_target_org_id_fkey"
            columns: ["target_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_request_rules_target_org_id_fkey"
            columns: ["target_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_report_request_rules_target_org_id_fkey"
            columns: ["target_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      field_reports: {
        Row: {
          audio_path: string | null
          created_at: string
          created_by: string
          crew_org_id: string
          id: string
          project_id: string
          raw_text: string | null
          report_date: string
          reviewer_org_id: string
          status: string
          submitted_at: string | null
          transcript: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          created_at?: string
          created_by?: string
          crew_org_id: string
          id?: string
          project_id: string
          raw_text?: string | null
          report_date?: string
          reviewer_org_id: string
          status?: string
          submitted_at?: string | null
          transcript?: string | null
          updated_at?: string
        }
        Update: {
          audio_path?: string | null
          created_at?: string
          created_by?: string
          crew_org_id?: string
          id?: string
          project_id?: string
          raw_text?: string | null
          report_date?: string
          reviewer_org_id?: string
          status?: string
          submitted_at?: string | null
          transcript?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_reports_crew_org_id_fkey"
            columns: ["crew_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_reports_crew_org_id_fkey"
            columns: ["crew_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_reports_crew_org_id_fkey"
            columns: ["crew_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_reports_reviewer_org_id_fkey"
            columns: ["reviewer_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_reports_reviewer_org_id_fkey"
            columns: ["reviewer_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "field_reports_reviewer_org_id_fkey"
            columns: ["reviewer_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      gc_owner_billings: {
        Row: {
          billed_amount: number
          billed_at: string
          billing_number: string | null
          collected_amount: number
          collected_at: string | null
          created_at: string
          created_by_user_id: string | null
          gc_org_id: string
          id: string
          notes: string | null
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billed_amount?: number
          billed_at?: string
          billing_number?: string | null
          collected_amount?: number
          collected_at?: string | null
          created_at?: string
          created_by_user_id?: string | null
          gc_org_id: string
          id?: string
          notes?: string | null
          project_id: string
          updated_at?: string
        }
        Update: {
          billed_amount?: number
          billed_at?: string
          billing_number?: string | null
          collected_amount?: number
          collected_at?: string | null
          created_at?: string
          created_by_user_id?: string | null
          gc_org_id?: string
          id?: string
          notes?: string | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gc_owner_billings_gc_org_id_fkey"
            columns: ["gc_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "gc_owner_billings_gc_org_id_fkey"
            columns: ["gc_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "gc_owner_billings_gc_org_id_fkey"
            columns: ["gc_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gc_owner_billings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      integrity_audit_findings: {
        Row: {
          actual: number | null
          check_key: string
          check_name: string
          created_at: string
          detail: string | null
          entity_id: string | null
          entity_type: string | null
          expected: number | null
          id: string
          project_id: string | null
          run_id: string
          severity: string
        }
        ComputedFields: never
        Insert: {
          actual?: number | null
          check_key: string
          check_name: string
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          entity_type?: string | null
          expected?: number | null
          id?: string
          project_id?: string | null
          run_id: string
          severity?: string
        }
        Update: {
          actual?: number | null
          check_key?: string
          check_name?: string
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          entity_type?: string | null
          expected?: number | null
          id?: string
          project_id?: string | null
          run_id?: string
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrity_audit_findings_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "integrity_audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      integrity_audit_runs: {
        Row: {
          checks_failed: number
          checks_run: number
          findings_count: number
          finished_at: string | null
          id: string
          started_at: string
          trigger_source: string
        }
        ComputedFields: never
        Insert: {
          checks_failed?: number
          checks_run?: number
          findings_count?: number
          finished_at?: string | null
          id?: string
          started_at?: string
          trigger_source?: string
        }
        Update: {
          checks_failed?: number
          checks_run?: number
          findings_count?: number
          finished_at?: string | null
          id?: string
          started_at?: string
          trigger_source?: string
        }
        Relationships: []
      }
      internal_config: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      invoice_external_invites: {
        Row: {
          approver_name: string | null
          created_at: string
          decision: string | null
          decision_note: string | null
          email: string
          expires_at: string
          id: string
          invited_at: string
          invited_by_user_id: string | null
          invoice_id: string
          responded_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          approver_name?: string | null
          created_at?: string
          decision?: string | null
          decision_note?: string | null
          email: string
          expires_at?: string
          id?: string
          invited_at?: string
          invited_by_user_id?: string | null
          invoice_id: string
          responded_at?: string | null
          token?: string
        }
        Update: {
          approver_name?: string | null
          created_at?: string
          decision?: string | null
          decision_note?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_at?: string
          invited_by_user_id?: string | null
          invoice_id?: string
          responded_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_external_invites_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_line_items: {
        Row: {
          billed_percent: number | null
          created_at: string
          current_billed: number
          description: string
          id: string
          invoice_id: string
          line_notes: string | null
          previous_billed: number
          rejected_from_invoice_id: string | null
          rejection_reason: string | null
          retainage_amount: number
          retainage_percent: number
          scheduled_value: number
          sort_order: number
          source_co_id: string | null
          source_entry_id: string | null
          source_entry_ids: string[] | null
          source_entry_type: string | null
          source_line_item_id: string | null
          sov_item_id: string | null
          total_billed: number
        }
        ComputedFields: never
        Insert: {
          billed_percent?: number | null
          created_at?: string
          current_billed?: number
          description: string
          id?: string
          invoice_id: string
          line_notes?: string | null
          previous_billed?: number
          rejected_from_invoice_id?: string | null
          rejection_reason?: string | null
          retainage_amount?: number
          retainage_percent?: number
          scheduled_value?: number
          sort_order?: number
          source_co_id?: string | null
          source_entry_id?: string | null
          source_entry_ids?: string[] | null
          source_entry_type?: string | null
          source_line_item_id?: string | null
          sov_item_id?: string | null
          total_billed?: number
        }
        Update: {
          billed_percent?: number | null
          created_at?: string
          current_billed?: number
          description?: string
          id?: string
          invoice_id?: string
          line_notes?: string | null
          previous_billed?: number
          rejected_from_invoice_id?: string | null
          rejection_reason?: string | null
          retainage_amount?: number
          retainage_percent?: number
          scheduled_value?: number
          sort_order?: number
          source_co_id?: string | null
          source_entry_id?: string | null
          source_entry_ids?: string[] | null
          source_entry_type?: string | null
          source_line_item_id?: string | null
          sov_item_id?: string | null
          total_billed?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_line_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_line_items_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_line_items_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_line_items_sov_item_id_fkey"
            columns: ["sov_item_id"]
            isOneToOne: false
            referencedRelation: "project_sov_items"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_number_counters: {
        Row: {
          last_value: number
          prefix: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          last_value?: number
          prefix: string
          project_id: string
          updated_at?: string
        }
        Update: {
          last_value?: number
          prefix?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_number_counters_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_payment_events: {
        Row: {
          actor_org_id: string | null
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: string
          invoice_id: string
          method: string | null
          note: string | null
          payment_date: string | null
          reason: string | null
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          actor_org_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          invoice_id: string
          method?: string | null
          note?: string | null
          payment_date?: string | null
          reason?: string | null
          reference?: string | null
        }
        Update: {
          actor_org_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          invoice_id?: string
          method?: string | null
          note?: string | null
          payment_date?: string | null
          reason?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payment_events_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_payment_reminders: {
        Row: {
          id: string
          invoice_id: string
          kind: string
          recipient_org_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          invoice_id: string
          kind: string
          recipient_org_id: string
          sent_at?: string
        }
        Update: {
          id?: string
          invoice_id?: string
          kind?: string
          recipient_org_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payment_reminders_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          billing_period_end: string
          billing_period_start: string
          co_ids: string[] | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          id: string
          invoice_number: string
          invoice_pdf_generated_at: string | null
          invoice_pdf_url: string | null
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          payment_note: string | null
          payment_reference: string | null
          payment_sent_at: string | null
          payment_sent_by: string | null
          payment_sent_method: string | null
          payment_sent_note: string | null
          payment_sent_reference: string | null
          po_id: string | null
          project_id: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          retainage_amount: number
          revision_count: number
          sov_id: string | null
          split_from_invoice_id: string | null
          status: string
          submitted_at: string | null
          submitted_by: string | null
          subtotal: number
          total_amount: number
          updated_at: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          billing_period_end: string
          billing_period_start: string
          co_ids?: string[] | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_number: string
          invoice_pdf_generated_at?: string | null
          invoice_pdf_url?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          payment_note?: string | null
          payment_reference?: string | null
          payment_sent_at?: string | null
          payment_sent_by?: string | null
          payment_sent_method?: string | null
          payment_sent_note?: string | null
          payment_sent_reference?: string | null
          po_id?: string | null
          project_id: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          retainage_amount?: number
          revision_count?: number
          sov_id?: string | null
          split_from_invoice_id?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          subtotal?: number
          total_amount?: number
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          billing_period_end?: string
          billing_period_start?: string
          co_ids?: string[] | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_number?: string
          invoice_pdf_generated_at?: string | null
          invoice_pdf_url?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          payment_note?: string | null
          payment_reference?: string | null
          payment_sent_at?: string | null
          payment_sent_by?: string | null
          payment_sent_method?: string | null
          payment_sent_note?: string | null
          payment_sent_reference?: string | null
          po_id?: string | null
          project_id?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          retainage_amount?: number
          revision_count?: number
          sov_id?: string | null
          split_from_invoice_id?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          subtotal?: number
          total_amount?: number
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_sov_id_fkey"
            columns: ["sov_id"]
            isOneToOne: false
            referencedRelation: "project_sov"
            referencedColumns: ["id"]
          },
        ]
      }
      material_orders: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          notes: string | null
          order_number: string | null
          ordering_mode: string
          status: Database["public"]["Enums"]["order_status"]
          submitted_at: string | null
          submitted_by: string | null
          supplier_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_number?: string | null
          ordering_mode: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_number?: string | null
          ordering_mode?: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      member_permissions: {
        Row: {
          can_approve_invoices: boolean
          can_create_pos: boolean
          can_create_rfis: boolean
          can_create_work_orders: boolean
          can_manage_team: boolean
          can_submit_time: boolean
          can_view_financials: boolean
          id: string
          updated_at: string
          user_org_role_id: string
        }
        ComputedFields: never
        Insert: {
          can_approve_invoices?: boolean
          can_create_pos?: boolean
          can_create_rfis?: boolean
          can_create_work_orders?: boolean
          can_manage_team?: boolean
          can_submit_time?: boolean
          can_view_financials?: boolean
          id?: string
          updated_at?: string
          user_org_role_id: string
        }
        Update: {
          can_approve_invoices?: boolean
          can_create_pos?: boolean
          can_create_rfis?: boolean
          can_create_work_orders?: boolean
          can_manage_team?: boolean
          can_submit_time?: boolean
          can_view_financials?: boolean
          id?: string
          updated_at?: string
          user_org_role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_permissions_user_org_role_id_fkey"
            columns: ["user_org_role_id"]
            isOneToOne: true
            referencedRelation: "user_org_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          channel: string
          delivered_at: string
          error: string | null
          id: string
          notification_id: string | null
          status: string
          subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          delivered_at?: string
          error?: string | null
          id?: string
          notification_id?: string | null
          status: string
          subscription_id?: string | null
        }
        Update: {
          channel?: string
          delivered_at?: string
          error?: string | null
          id?: string
          notification_id?: string | null
          status?: string
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_email_log: {
        Row: {
          created_at: string
          entity_id: string | null
          id: string
          notification_id: string | null
          notification_type: string
          reason: string | null
          recipient_email: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id?: string | null
          id?: string
          notification_id?: string | null
          notification_type: string
          reason?: string | null
          recipient_email: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          id?: string
          notification_id?: string | null
          notification_type?: string
          reason?: string | null
          recipient_email?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          id: string
          notification_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_sms_log: {
        Row: {
          created_at: string
          id: string
          notification_id: string
          notification_type: string
          provider_sid: string | null
          reason: string | null
          recipient_phone: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notification_id: string
          notification_type: string
          provider_sid?: string | null
          reason?: string | null
          recipient_phone?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notification_id?: string
          notification_type?: string
          provider_sid?: string | null
          reason?: string | null
          recipient_phone?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_url: string
          body: string | null
          created_at: string
          created_by: string | null
          delivery_channels: string[] | null
          entity_id: string
          entity_type: string
          event_key: string | null
          id: string
          is_read: boolean
          recipient_org_id: string
          recipient_user_id: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          field_report_request_channels: string[] | null
        }
        ComputedFields: "field_report_request_channels"
        Insert: {
          action_url: string
          body?: string | null
          created_at?: string
          created_by?: string | null
          delivery_channels?: string[] | null
          entity_id: string
          entity_type: string
          event_key?: string | null
          id?: string
          is_read?: boolean
          recipient_org_id: string
          recipient_user_id?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          action_url?: string
          body?: string | null
          created_at?: string
          created_by?: string | null
          delivery_channels?: string[] | null
          entity_id?: string
          entity_type?: string
          event_key?: string | null
          id?: string
          is_read?: boolean
          recipient_org_id?: string
          recipient_user_id?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_org_id_fkey"
            columns: ["recipient_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "notifications_recipient_org_id_fkey"
            columns: ["recipient_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "notifications_recipient_org_id_fkey"
            columns: ["recipient_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      nudge_log: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          sent_by: string
          sent_to_org: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          sent_by: string
          sent_to_org: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          sent_by?: string
          sent_to_org?: string
        }
        Relationships: [
          {
            foreignKeyName: "nudge_log_sent_to_org_fkey"
            columns: ["sent_to_org"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "nudge_log_sent_to_org_fkey"
            columns: ["sent_to_org"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "nudge_log_sent_to_org_fkey"
            columns: ["sent_to_org"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          catalog_item_id: string | null
          category: string | null
          computed_bf: number | null
          computed_lf: number | null
          created_at: string
          description: string
          from_pack: boolean
          id: string
          length_ft: number | null
          notes: string | null
          order_id: string
          pack_id: string | null
          pieces: number | null
          quantity: number
          supplier_sku: string | null
          thickness_in: number | null
          uom: string
          updated_at: string
          width_in: number | null
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: string | null
          category?: string | null
          computed_bf?: number | null
          computed_lf?: number | null
          created_at?: string
          description: string
          from_pack?: boolean
          id?: string
          length_ft?: number | null
          notes?: string | null
          order_id: string
          pack_id?: string | null
          pieces?: number | null
          quantity?: number
          supplier_sku?: string | null
          thickness_in?: number | null
          uom?: string
          updated_at?: string
          width_in?: number | null
        }
        Update: {
          catalog_item_id?: string | null
          category?: string | null
          computed_bf?: number | null
          computed_lf?: number | null
          created_at?: string
          description?: string
          from_pack?: boolean
          id?: string
          length_ft?: number | null
          notes?: string | null
          order_id?: string
          pack_id?: string | null
          pieces?: number | null
          quantity?: number
          supplier_sku?: string | null
          thickness_in?: number | null
          uom?: string
          updated_at?: string
          width_in?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "material_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "estimate_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      org_feature_overrides: {
        Row: {
          enabled: boolean
          feature_key: string
          id: string
          limit_value: number | null
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled: boolean
          feature_key: string
          id?: string
          limit_value?: number | null
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          feature_key?: string
          id?: string
          limit_value?: number | null
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_feature_overrides_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_feature_overrides_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_feature_overrides_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_invitations: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          status?: string
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_join_requests: {
        Row: {
          created_at: string
          id: string
          job_title: string | null
          organization_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_title?: string | null
          organization_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_title?: string | null
          organization_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_join_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_join_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_join_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_settings: {
        Row: {
          created_at: string
          default_crew_size: number | null
          default_hourly_rate: number | null
          default_workday_hours: number | null
          id: string
          labor_markup_percent: number | null
          minimum_service_charge: number | null
          organization_id: string
          updated_at: string
          use_fc_input_as_base: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_crew_size?: number | null
          default_hourly_rate?: number | null
          default_workday_hours?: number | null
          id?: string
          labor_markup_percent?: number | null
          minimum_service_charge?: number | null
          organization_id: string
          updated_at?: string
          use_fc_input_as_base?: boolean | null
        }
        Update: {
          created_at?: string
          default_crew_size?: number | null
          default_hourly_rate?: number | null
          default_workday_hours?: number | null
          id?: string
          labor_markup_percent?: number | null
          minimum_service_charge?: number | null
          organization_id?: string
          updated_at?: string
          use_fc_input_as_base?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "org_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "org_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: Json | null
          allow_join_requests: boolean
          created_at: string
          created_by: string | null
          default_equipment_markup_pct: number
          default_materials_markup_pct: number
          default_project_scope: string
          id: string
          insurance_expiration_date: string | null
          is_sample: boolean
          license_number: string | null
          logo_url: string | null
          name: string
          org_code: string
          phone: string | null
          subscription_plan_id: string | null
          trade: string | null
          trade_custom: string | null
          type: Database["public"]["Enums"]["org_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: Json | null
          allow_join_requests?: boolean
          created_at?: string
          created_by?: string | null
          default_equipment_markup_pct?: number
          default_materials_markup_pct?: number
          default_project_scope?: string
          id?: string
          insurance_expiration_date?: string | null
          is_sample?: boolean
          license_number?: string | null
          logo_url?: string | null
          name: string
          org_code: string
          phone?: string | null
          subscription_plan_id?: string | null
          trade?: string | null
          trade_custom?: string | null
          type: Database["public"]["Enums"]["org_type"]
          updated_at?: string
        }
        Update: {
          address?: Json | null
          allow_join_requests?: boolean
          created_at?: string
          created_by?: string | null
          default_equipment_markup_pct?: number
          default_materials_markup_pct?: number
          default_project_scope?: string
          id?: string
          insurance_expiration_date?: string | null
          is_sample?: boolean
          license_number?: string | null
          logo_url?: string | null
          name?: string
          org_code?: string
          phone?: string | null
          subscription_plan_id?: string | null
          trade?: string | null
          trade_custom?: string | null
          type?: Database["public"]["Enums"]["org_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_subscription_plan_id_fkey"
            columns: ["subscription_plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      pack_items: {
        Row: {
          catalog_item_id: string | null
          created_at: string
          description: string
          id: string
          notes: string | null
          pack_id: string
          quantity: number
          supplier_sku: string | null
          uom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: string | null
          created_at?: string
          description: string
          id?: string
          notes?: string | null
          pack_id: string
          quantity?: number
          supplier_sku?: string | null
          uom?: string
          updated_at?: string
        }
        Update: {
          catalog_item_id?: string | null
          created_at?: string
          description?: string
          id?: string
          notes?: string | null
          pack_id?: string
          quantity?: number
          supplier_sku?: string | null
          uom?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pack_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pack_items_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "estimate_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_applications: {
        Row: {
          application_number: number
          balance_to_finish: number
          co_ids: string[]
          created_at: string
          current_contract_sum: number
          current_payment_due: number
          generated_by_user_id: string | null
          id: string
          less_previous_applications: number
          net_change_orders: number
          original_contract_sum: number
          period_from: string | null
          period_to: string | null
          project_id: string
          retainage_held: number
          status: string
          total_completed: number
          total_earned_less_retainage: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_number?: number
          balance_to_finish?: number
          co_ids?: string[]
          created_at?: string
          current_contract_sum?: number
          current_payment_due?: number
          generated_by_user_id?: string | null
          id?: string
          less_previous_applications?: number
          net_change_orders?: number
          original_contract_sum?: number
          period_from?: string | null
          period_to?: string | null
          project_id: string
          retainage_held?: number
          status?: string
          total_completed?: number
          total_earned_less_retainage?: number
          updated_at?: string
        }
        Update: {
          application_number?: number
          balance_to_finish?: number
          co_ids?: string[]
          created_at?: string
          current_contract_sum?: number
          current_payment_due?: number
          generated_by_user_id?: string | null
          id?: string
          less_previous_applications?: number
          net_change_orders?: number
          original_contract_sum?: number
          period_from?: string | null
          period_to?: string | null
          project_id?: string
          retainage_held?: number
          status?: string
          total_completed?: number
          total_earned_less_retainage?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_applications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_push_devices: {
        Row: {
          apns_sandbox: boolean | null
          app_version: string | null
          created_at: string
          id: string
          last_seen_at: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          apns_sandbox?: boolean | null
          app_version?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          apns_sandbox?: boolean | null
          app_version?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_push_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "phone_push_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      phone_push_outbox: {
        Row: {
          created_at: string
          nonce: string
          notification_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          nonce: string
          notification_id: string
        }
        Update: {
          created_at?: string
          nonce?: string
          notification_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_push_outbox_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_features: {
        Row: {
          created_at: string
          enabled: boolean
          feature_key: string
          id: string
          limit_value: number | null
          plan_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          feature_key: string
          id?: string
          limit_value?: number | null
          plan_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          feature_key?: string
          id?: string
          limit_value?: number | null
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_features_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      platform_users: {
        Row: {
          created_at: string
          id: string
          last_impersonation_at: string | null
          platform_role: Database["public"]["Enums"]["platform_role"]
          two_factor_verified: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_impersonation_at?: string | null
          platform_role?: Database["public"]["Enums"]["platform_role"]
          two_factor_verified?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_impersonation_at?: string | null
          platform_role?: Database["public"]["Enums"]["platform_role"]
          two_factor_verified?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      po_line_items: {
        Row: {
          adjustment_reason: string | null
          computed_bf: number | null
          computed_lf: number | null
          created_at: string
          description: string
          id: string
          is_unavailable: boolean
          lead_time_days: number | null
          length_ft: number | null
          line_number: number
          line_total: number | null
          notes: string | null
          original_unit_price: number | null
          pieces: number | null
          po_id: string
          price_adjusted_by_supplier: boolean
          price_source: string | null
          quantity: number
          source_co_material_item_id: string | null
          source_estimate_item_id: string | null
          source_pack_name: string | null
          supplier_notes: string | null
          supplier_sku: string | null
          unit_price: number | null
          uom: string
        }
        ComputedFields: never
        Insert: {
          adjustment_reason?: string | null
          computed_bf?: number | null
          computed_lf?: number | null
          created_at?: string
          description: string
          id?: string
          is_unavailable?: boolean
          lead_time_days?: number | null
          length_ft?: number | null
          line_number: number
          line_total?: number | null
          notes?: string | null
          original_unit_price?: number | null
          pieces?: number | null
          po_id: string
          price_adjusted_by_supplier?: boolean
          price_source?: string | null
          quantity: number
          source_co_material_item_id?: string | null
          source_estimate_item_id?: string | null
          source_pack_name?: string | null
          supplier_notes?: string | null
          supplier_sku?: string | null
          unit_price?: number | null
          uom?: string
        }
        Update: {
          adjustment_reason?: string | null
          computed_bf?: number | null
          computed_lf?: number | null
          created_at?: string
          description?: string
          id?: string
          is_unavailable?: boolean
          lead_time_days?: number | null
          length_ft?: number | null
          line_number?: number
          line_total?: number | null
          notes?: string | null
          original_unit_price?: number | null
          pieces?: number | null
          po_id?: string
          price_adjusted_by_supplier?: boolean
          price_source?: string | null
          quantity?: number
          source_co_material_item_id?: string | null
          source_estimate_item_id?: string | null
          source_pack_name?: string | null
          supplier_notes?: string | null
          supplier_sku?: string | null
          unit_price?: number | null
          uom?: string
        }
        Relationships: [
          {
            foreignKeyName: "po_line_items_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "po_line_items_source_co_material_item_id_fkey"
            columns: ["source_co_material_item_id"]
            isOneToOne: false
            referencedRelation: "co_material_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "po_line_items_source_co_material_item_id_fkey"
            columns: ["source_co_material_item_id"]
            isOneToOne: false
            referencedRelation: "co_material_items_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "po_line_items_source_estimate_item_id_fkey"
            columns: ["source_estimate_item_id"]
            isOneToOne: false
            referencedRelation: "supplier_estimate_items"
            referencedColumns: ["id"]
          },
        ]
      }
      po_supplier_links: {
        Row: {
          created_at: string
          created_by: string
          email: string
          expires_at: string
          id: string
          po_id: string
          submitted_at: string | null
          submitted_count: number
          submitter_name: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          email: string
          expires_at?: string
          id?: string
          po_id: string
          submitted_at?: string | null
          submitted_count?: number
          submitter_name?: string | null
          token?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          po_id?: string
          submitted_at?: string | null
          submitted_count?: number
          submitter_name?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "po_supplier_links_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: Json | null
          created_at: string
          email: string
          first_name: string | null
          full_name: string | null
          hourly_rate: number | null
          id: string
          job_title: string | null
          language: string | null
          last_name: string | null
          phone: string | null
          preferred_contact_method: string | null
          timezone: string | null
          updated_at: string
          user_id: string
          view_preference: string | null
        }
        ComputedFields: never
        Insert: {
          address?: Json | null
          created_at?: string
          email: string
          first_name?: string | null
          full_name?: string | null
          hourly_rate?: number | null
          id?: string
          job_title?: string | null
          language?: string | null
          last_name?: string | null
          phone?: string | null
          preferred_contact_method?: string | null
          timezone?: string | null
          updated_at?: string
          user_id: string
          view_preference?: string | null
        }
        Update: {
          address?: Json | null
          created_at?: string
          email?: string
          first_name?: string | null
          full_name?: string | null
          hourly_rate?: number | null
          id?: string
          job_title?: string | null
          language?: string | null
          last_name?: string | null
          phone?: string | null
          preferred_contact_method?: string | null
          timezone?: string | null
          updated_at?: string
          user_id?: string
          view_preference?: string | null
        }
        Relationships: []
      }
      project_activity: {
        Row: {
          activity_type: string
          actor_company: string | null
          actor_name: string | null
          actor_user_id: string | null
          created_at: string
          description: string
          id: string
          metadata: Json | null
          project_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          actor_company?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          description: string
          id?: string
          metadata?: Json | null
          project_id: string
        }
        Update: {
          activity_type?: string
          actor_company?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          description?: string
          id?: string
          metadata?: Json | null
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_activity_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_contracts: {
        Row: {
          accepted_at: string | null
          allow_mobilization_line_item: boolean | null
          co_approved_sum: number
          contract_sum: number | null
          created_at: string
          created_by_user_id: string | null
          equipment_responsibility: string | null
          from_org_id: string | null
          from_role: string
          id: string
          labor_budget: number | null
          material_estimate_total: number | null
          material_markup_type: string | null
          material_markup_value: number | null
          material_responsibility: string | null
          notes: string | null
          original_contract_sum: number | null
          owner_contract_value: number | null
          project_id: string
          rejected_at: string | null
          rejection_note: string | null
          retainage_percent: number | null
          sent_at: string | null
          sow_status: string | null
          status: string | null
          to_org_id: string | null
          to_project_team_id: string | null
          to_role: string
          trade: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          allow_mobilization_line_item?: boolean | null
          co_approved_sum?: number
          contract_sum?: number | null
          created_at?: string
          created_by_user_id?: string | null
          equipment_responsibility?: string | null
          from_org_id?: string | null
          from_role: string
          id?: string
          labor_budget?: number | null
          material_estimate_total?: number | null
          material_markup_type?: string | null
          material_markup_value?: number | null
          material_responsibility?: string | null
          notes?: string | null
          original_contract_sum?: number | null
          owner_contract_value?: number | null
          project_id: string
          rejected_at?: string | null
          rejection_note?: string | null
          retainage_percent?: number | null
          sent_at?: string | null
          sow_status?: string | null
          status?: string | null
          to_org_id?: string | null
          to_project_team_id?: string | null
          to_role: string
          trade?: string | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          allow_mobilization_line_item?: boolean | null
          co_approved_sum?: number
          contract_sum?: number | null
          created_at?: string
          created_by_user_id?: string | null
          equipment_responsibility?: string | null
          from_org_id?: string | null
          from_role?: string
          id?: string
          labor_budget?: number | null
          material_estimate_total?: number | null
          material_markup_type?: string | null
          material_markup_value?: number | null
          material_responsibility?: string | null
          notes?: string | null
          original_contract_sum?: number | null
          owner_contract_value?: number | null
          project_id?: string
          rejected_at?: string | null
          rejection_note?: string | null
          retainage_percent?: number | null
          sent_at?: string | null
          sow_status?: string | null
          status?: string | null
          to_org_id?: string | null
          to_project_team_id?: string | null
          to_role?: string
          trade?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_contracts_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_contracts_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_contracts_from_org_id_fkey"
            columns: ["from_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_contracts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_contracts_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_contracts_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_contracts_to_org_id_fkey"
            columns: ["to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_contracts_to_project_team_id_fkey"
            columns: ["to_project_team_id"]
            isOneToOne: false
            referencedRelation: "project_team"
            referencedColumns: ["id"]
          },
        ]
      }
      project_designated_suppliers: {
        Row: {
          created_at: string
          designated_by: string
          id: string
          invited_email: string | null
          invited_name: string | null
          po_email: string | null
          project_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          designated_by: string
          id?: string
          invited_email?: string | null
          invited_name?: string | null
          po_email?: string | null
          project_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          designated_by?: string
          id?: string
          invited_email?: string | null
          invited_name?: string | null
          po_email?: string | null
          project_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_designated_suppliers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_estimates: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          project_id: string
          status: Database["public"]["Enums"]["estimate_status"]
          submitted_at: string | null
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          project_id: string
          status?: Database["public"]["Enums"]["estimate_status"]
          submitted_at?: string | null
          supplier_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          project_id?: string
          status?: Database["public"]["Enums"]["estimate_status"]
          submitted_at?: string | null
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_estimates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_estimates_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      project_framing_scope: {
        Row: {
          ai_summary: string | null
          answers: NonNullable<Json>
          created_at: string | null
          current_section: number
          generated_at: string | null
          id: string
          project_id: string
          scope_complete: boolean
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          answers?: NonNullable<Json>
          created_at?: string | null
          current_section?: number
          generated_at?: string | null
          id?: string
          project_id: string
          scope_complete?: boolean
          updated_at?: string | null
        }
        Update: {
          ai_summary?: string | null
          answers?: NonNullable<Json>
          created_at?: string | null
          current_section?: number
          generated_at?: string | null
          id?: string
          project_id?: string
          scope_complete?: boolean
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_framing_scope_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_guests: {
        Row: {
          accepted_at: string | null
          access_level: string | null
          created_at: string | null
          email: string
          expires_at: string | null
          id: string
          invited_at: string | null
          invited_by: string | null
          project_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          access_level?: string | null
          created_at?: string | null
          email: string
          expires_at?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          project_id: string
        }
        Update: {
          accepted_at?: string | null
          access_level?: string | null
          created_at?: string | null
          email?: string
          expires_at?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_guests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          expires_at: string
          id: string
          invited_by_user_id: string | null
          invited_email: string
          invited_name: string | null
          invited_org_name: string | null
          project_id: string
          project_team_id: string | null
          role: string
          status: string
          token: string
          trade: string | null
          trade_custom: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          invited_by_user_id?: string | null
          invited_email: string
          invited_name?: string | null
          invited_org_name?: string | null
          project_id: string
          project_team_id?: string | null
          role: string
          status?: string
          token?: string
          trade?: string | null
          trade_custom?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          invited_by_user_id?: string | null
          invited_email?: string
          invited_name?: string | null
          invited_org_name?: string | null
          project_id?: string
          project_team_id?: string | null
          role?: string
          status?: string
          token?: string
          trade?: string | null
          trade_custom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_invites_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_invites_project_team_id_fkey"
            columns: ["project_team_id"]
            isOneToOne: false
            referencedRelation: "project_team"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          added_by: string | null
          created_at: string
          id: string
          organization_id: string
          project_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          id?: string
          organization_id: string
          project_id: string
          status?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          id?: string
          organization_id?: string
          project_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_participants: {
        Row: {
          accepted_at: string | null
          id: string
          invite_status: string
          invited_at: string
          invited_by: string | null
          lead_pm_user_id: string | null
          material_responsibility: string | null
          no_estimate_confirmed: boolean | null
          organization_id: string
          po_requires_approval: boolean | null
          project_id: string
          role: Database["public"]["Enums"]["org_type"] | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          id?: string
          invite_status?: string
          invited_at?: string
          invited_by?: string | null
          lead_pm_user_id?: string | null
          material_responsibility?: string | null
          no_estimate_confirmed?: boolean | null
          organization_id: string
          po_requires_approval?: boolean | null
          project_id: string
          role?: Database["public"]["Enums"]["org_type"] | null
        }
        Update: {
          accepted_at?: string | null
          id?: string
          invite_status?: string
          invited_at?: string
          invited_by?: string | null
          lead_pm_user_id?: string | null
          material_responsibility?: string | null
          no_estimate_confirmed?: boolean | null
          organization_id?: string
          po_requires_approval?: boolean | null
          project_id?: string
          role?: Database["public"]["Enums"]["org_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "project_participants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_participants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_participants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_participants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_profiles: {
        Row: {
          basement_type: string | null
          corridor_type: string | null
          created_at: string
          deck_porch_type: string | null
          entry_type: string | null
          floor_system: string | null
          foundation_types: string[]
          framing_system: string | null
          garage_car_count: number | null
          garage_types: string[]
          has_balcony: boolean
          has_basement: boolean
          has_clubhouse: boolean
          has_commercial_spaces: boolean
          has_corridors: boolean
          has_covered_porch: boolean
          has_deck: boolean
          has_deck_balcony: boolean
          has_elevator: boolean
          has_garage: boolean
          has_pool: boolean
          has_shed: boolean
          has_stairs: boolean
          id: string
          is_complete: boolean
          number_of_buildings: number
          project_id: string
          project_type_id: string
          roof_system: string | null
          roof_type: string | null
          scope_backout: boolean | null
          scope_backout_blocking: boolean
          scope_backout_blocking_items: string[]
          scope_backout_nailer_plates: boolean
          scope_backout_pickup_framing: boolean
          scope_backout_shimming: boolean
          scope_backout_stud_repair: boolean
          scope_curtain_wall: boolean | null
          scope_deck_type: string | null
          scope_decks_railings: boolean | null
          scope_exterior_trim: boolean | null
          scope_exterior_trim_type: string | null
          scope_extras: string[] | null
          scope_fascia_type: string | null
          scope_fire_stopping: boolean | null
          scope_garage_framing: boolean | null
          scope_garage_trim_openings: boolean | null
          scope_patio_door_type: string | null
          scope_patio_doors: boolean | null
          scope_railings: boolean | null
          scope_sheathing: boolean | null
          scope_siding: boolean | null
          scope_siding_level: string | null
          scope_siding_type: string | null
          scope_soffit_fascia: boolean | null
          scope_soffit_type: string | null
          scope_stairs_scope: boolean | null
          scope_storefront_framing: boolean | null
          scope_windows_install: boolean | null
          scope_windows_type: string | null
          scope_wrb: boolean | null
          scope_wrb_type: string | null
          special_rooms: string[] | null
          stair_types: string[]
          stories: number
          stories_per_unit: number | null
          structure_type: string | null
          units_per_building: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          basement_type?: string | null
          corridor_type?: string | null
          created_at?: string
          deck_porch_type?: string | null
          entry_type?: string | null
          floor_system?: string | null
          foundation_types?: string[]
          framing_system?: string | null
          garage_car_count?: number | null
          garage_types?: string[]
          has_balcony?: boolean
          has_basement?: boolean
          has_clubhouse?: boolean
          has_commercial_spaces?: boolean
          has_corridors?: boolean
          has_covered_porch?: boolean
          has_deck?: boolean
          has_deck_balcony?: boolean
          has_elevator?: boolean
          has_garage?: boolean
          has_pool?: boolean
          has_shed?: boolean
          has_stairs?: boolean
          id?: string
          is_complete?: boolean
          number_of_buildings?: number
          project_id: string
          project_type_id: string
          roof_system?: string | null
          roof_type?: string | null
          scope_backout?: boolean | null
          scope_backout_blocking?: boolean
          scope_backout_blocking_items?: string[]
          scope_backout_nailer_plates?: boolean
          scope_backout_pickup_framing?: boolean
          scope_backout_shimming?: boolean
          scope_backout_stud_repair?: boolean
          scope_curtain_wall?: boolean | null
          scope_deck_type?: string | null
          scope_decks_railings?: boolean | null
          scope_exterior_trim?: boolean | null
          scope_exterior_trim_type?: string | null
          scope_extras?: string[] | null
          scope_fascia_type?: string | null
          scope_fire_stopping?: boolean | null
          scope_garage_framing?: boolean | null
          scope_garage_trim_openings?: boolean | null
          scope_patio_door_type?: string | null
          scope_patio_doors?: boolean | null
          scope_railings?: boolean | null
          scope_sheathing?: boolean | null
          scope_siding?: boolean | null
          scope_siding_level?: string | null
          scope_siding_type?: string | null
          scope_soffit_fascia?: boolean | null
          scope_soffit_type?: string | null
          scope_stairs_scope?: boolean | null
          scope_storefront_framing?: boolean | null
          scope_windows_install?: boolean | null
          scope_windows_type?: string | null
          scope_wrb?: boolean | null
          scope_wrb_type?: string | null
          special_rooms?: string[] | null
          stair_types?: string[]
          stories?: number
          stories_per_unit?: number | null
          structure_type?: string | null
          units_per_building?: number | null
          updated_at?: string
        }
        Update: {
          basement_type?: string | null
          corridor_type?: string | null
          created_at?: string
          deck_porch_type?: string | null
          entry_type?: string | null
          floor_system?: string | null
          foundation_types?: string[]
          framing_system?: string | null
          garage_car_count?: number | null
          garage_types?: string[]
          has_balcony?: boolean
          has_basement?: boolean
          has_clubhouse?: boolean
          has_commercial_spaces?: boolean
          has_corridors?: boolean
          has_covered_porch?: boolean
          has_deck?: boolean
          has_deck_balcony?: boolean
          has_elevator?: boolean
          has_garage?: boolean
          has_pool?: boolean
          has_shed?: boolean
          has_stairs?: boolean
          id?: string
          is_complete?: boolean
          number_of_buildings?: number
          project_id?: string
          project_type_id?: string
          roof_system?: string | null
          roof_type?: string | null
          scope_backout?: boolean | null
          scope_backout_blocking?: boolean
          scope_backout_blocking_items?: string[]
          scope_backout_nailer_plates?: boolean
          scope_backout_pickup_framing?: boolean
          scope_backout_shimming?: boolean
          scope_backout_stud_repair?: boolean
          scope_curtain_wall?: boolean | null
          scope_deck_type?: string | null
          scope_decks_railings?: boolean | null
          scope_exterior_trim?: boolean | null
          scope_exterior_trim_type?: string | null
          scope_extras?: string[] | null
          scope_fascia_type?: string | null
          scope_fire_stopping?: boolean | null
          scope_garage_framing?: boolean | null
          scope_garage_trim_openings?: boolean | null
          scope_patio_door_type?: string | null
          scope_patio_doors?: boolean | null
          scope_railings?: boolean | null
          scope_sheathing?: boolean | null
          scope_siding?: boolean | null
          scope_siding_level?: string | null
          scope_siding_type?: string | null
          scope_soffit_fascia?: boolean | null
          scope_soffit_type?: string | null
          scope_stairs_scope?: boolean | null
          scope_storefront_framing?: boolean | null
          scope_windows_install?: boolean | null
          scope_windows_type?: string | null
          scope_wrb?: boolean | null
          scope_wrb_type?: string | null
          special_rooms?: string[] | null
          stair_types?: string[]
          stories?: number
          stories_per_unit?: number | null
          structure_type?: string | null
          units_per_building?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_profiles_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_profiles_project_type_id_fkey"
            columns: ["project_type_id"]
            isOneToOne: false
            referencedRelation: "project_types"
            referencedColumns: ["id"]
          },
        ]
      }
      project_relationships: {
        Row: {
          billing_direction: string
          created_at: string
          downstream_participant_id: string
          id: string
          material_responsibility: string | null
          po_requires_upstream_approval: boolean
          project_id: string
          relationship_type: string
          upstream_participant_id: string
        }
        ComputedFields: never
        Insert: {
          billing_direction?: string
          created_at?: string
          downstream_participant_id: string
          id?: string
          material_responsibility?: string | null
          po_requires_upstream_approval?: boolean
          project_id: string
          relationship_type: string
          upstream_participant_id: string
        }
        Update: {
          billing_direction?: string
          created_at?: string
          downstream_participant_id?: string
          id?: string
          material_responsibility?: string | null
          po_requires_upstream_approval?: boolean
          project_id?: string
          relationship_type?: string
          upstream_participant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_relationships_downstream_participant_id_fkey"
            columns: ["downstream_participant_id"]
            isOneToOne: false
            referencedRelation: "project_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_relationships_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_relationships_upstream_participant_id_fkey"
            columns: ["upstream_participant_id"]
            isOneToOne: false
            referencedRelation: "project_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      project_rfis: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by_user_id: string | null
          assigned_to_org_id: string
          created_at: string
          due_date: string | null
          id: string
          location_data: Json | null
          priority: string
          project_id: string
          question: string
          reference_area: string | null
          rfi_number: number
          status: string
          subject: string
          submitted_by_org_id: string
          submitted_by_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by_user_id?: string | null
          assigned_to_org_id: string
          created_at?: string
          due_date?: string | null
          id?: string
          location_data?: Json | null
          priority?: string
          project_id: string
          question: string
          reference_area?: string | null
          rfi_number?: number
          status?: string
          subject: string
          submitted_by_org_id: string
          submitted_by_user_id?: string | null
          updated_at?: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by_user_id?: string | null
          assigned_to_org_id?: string
          created_at?: string
          due_date?: string | null
          id?: string
          location_data?: Json | null
          priority?: string
          project_id?: string
          question?: string
          reference_area?: string | null
          rfi_number?: number
          status?: string
          subject?: string
          submitted_by_org_id?: string
          submitted_by_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_rfis_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_rfis_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_rfis_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_rfis_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_rfis_submitted_by_org_id_fkey"
            columns: ["submitted_by_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_rfis_submitted_by_org_id_fkey"
            columns: ["submitted_by_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_rfis_submitted_by_org_id_fkey"
            columns: ["submitted_by_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_schedule_items: {
        Row: {
          color: string | null
          created_at: string | null
          created_by: string | null
          dependency_ids: string[] | null
          end_date: string | null
          id: string
          item_type: string
          progress: number | null
          project_id: string
          sort_order: number | null
          sov_item_id: string | null
          start_date: string
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          created_by?: string | null
          dependency_ids?: string[] | null
          end_date?: string | null
          id?: string
          item_type?: string
          progress?: number | null
          project_id: string
          sort_order?: number | null
          sov_item_id?: string | null
          start_date: string
          title: string
          updated_at?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string | null
          created_by?: string | null
          dependency_ids?: string[] | null
          end_date?: string | null
          id?: string
          item_type?: string
          progress?: number | null
          project_id?: string
          sort_order?: number | null
          sov_item_id?: string | null
          start_date?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_schedule_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_schedule_items_sov_item_id_fkey"
            columns: ["sov_item_id"]
            isOneToOne: false
            referencedRelation: "project_sov_items"
            referencedColumns: ["id"]
          },
        ]
      }
      project_scope_assignments: {
        Row: {
          assigned_role: string
          assigned_to_org_id: string
          created_at: string | null
          id: string
          project_id: string
          scope_item_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_role: string
          assigned_to_org_id: string
          created_at?: string | null
          id?: string
          project_id: string
          scope_item_id: string
        }
        Update: {
          assigned_role?: string
          assigned_to_org_id?: string
          created_at?: string | null
          id?: string
          project_id?: string
          scope_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_scope_assignments_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_scope_assignments_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_scope_assignments_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_scope_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_scope_assignments_scope_item_id_fkey"
            columns: ["scope_item_id"]
            isOneToOne: false
            referencedRelation: "scope_items"
            referencedColumns: ["id"]
          },
        ]
      }
      project_scope_details: {
        Row: {
          balcony_type: string | null
          basement_finish: string | null
          basement_type: string | null
          bathrooms: number | null
          bedrooms: number | null
          construction_type: string | null
          construction_type_other: string | null
          created_at: string
          decking_included: boolean | null
          decking_type: string | null
          decking_type_other: string | null
          decorative_included: boolean | null
          decorative_item_other: string | null
          decorative_items: Json | null
          ext_doors_included: boolean | null
          fascia_included: boolean | null
          fascia_soffit_material: string | null
          fascia_soffit_material_other: string | null
          floors: number | null
          foundation_type: string | null
          framing_method: string | null
          garage_cars: number | null
          garage_type: string | null
          has_balconies: boolean | null
          has_covered_porches: boolean | null
          has_elevator: boolean | null
          has_roof_deck: boolean | null
          has_shared_walls: boolean | null
          home_type: string | null
          id: string
          lot_size_acres: number | null
          num_buildings: number | null
          num_units: number | null
          project_id: string
          roof_deck_type: string | null
          roof_type: string | null
          scope_description: string | null
          shaft_type: string | null
          shaft_type_notes: string | null
          siding_included: boolean | null
          siding_material_other: string | null
          siding_materials: Json | null
          soffit_included: boolean | null
          stairs_type: string | null
          stories: number | null
          stories_per_unit: number | null
          total_sqft: number | null
          updated_at: string
          windows_included: boolean | null
          wrb_included: boolean | null
        }
        ComputedFields: never
        Insert: {
          balcony_type?: string | null
          basement_finish?: string | null
          basement_type?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          construction_type?: string | null
          construction_type_other?: string | null
          created_at?: string
          decking_included?: boolean | null
          decking_type?: string | null
          decking_type_other?: string | null
          decorative_included?: boolean | null
          decorative_item_other?: string | null
          decorative_items?: Json | null
          ext_doors_included?: boolean | null
          fascia_included?: boolean | null
          fascia_soffit_material?: string | null
          fascia_soffit_material_other?: string | null
          floors?: number | null
          foundation_type?: string | null
          framing_method?: string | null
          garage_cars?: number | null
          garage_type?: string | null
          has_balconies?: boolean | null
          has_covered_porches?: boolean | null
          has_elevator?: boolean | null
          has_roof_deck?: boolean | null
          has_shared_walls?: boolean | null
          home_type?: string | null
          id?: string
          lot_size_acres?: number | null
          num_buildings?: number | null
          num_units?: number | null
          project_id: string
          roof_deck_type?: string | null
          roof_type?: string | null
          scope_description?: string | null
          shaft_type?: string | null
          shaft_type_notes?: string | null
          siding_included?: boolean | null
          siding_material_other?: string | null
          siding_materials?: Json | null
          soffit_included?: boolean | null
          stairs_type?: string | null
          stories?: number | null
          stories_per_unit?: number | null
          total_sqft?: number | null
          updated_at?: string
          windows_included?: boolean | null
          wrb_included?: boolean | null
        }
        Update: {
          balcony_type?: string | null
          basement_finish?: string | null
          basement_type?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          construction_type?: string | null
          construction_type_other?: string | null
          created_at?: string
          decking_included?: boolean | null
          decking_type?: string | null
          decking_type_other?: string | null
          decorative_included?: boolean | null
          decorative_item_other?: string | null
          decorative_items?: Json | null
          ext_doors_included?: boolean | null
          fascia_included?: boolean | null
          fascia_soffit_material?: string | null
          fascia_soffit_material_other?: string | null
          floors?: number | null
          foundation_type?: string | null
          framing_method?: string | null
          garage_cars?: number | null
          garage_type?: string | null
          has_balconies?: boolean | null
          has_covered_porches?: boolean | null
          has_elevator?: boolean | null
          has_roof_deck?: boolean | null
          has_shared_walls?: boolean | null
          home_type?: string | null
          id?: string
          lot_size_acres?: number | null
          num_buildings?: number | null
          num_units?: number | null
          project_id?: string
          roof_deck_type?: string | null
          roof_type?: string | null
          scope_description?: string | null
          shaft_type?: string | null
          shaft_type_notes?: string | null
          siding_included?: boolean | null
          siding_material_other?: string | null
          siding_materials?: Json | null
          soffit_included?: boolean | null
          stairs_type?: string | null
          stories?: number | null
          stories_per_unit?: number | null
          total_sqft?: number | null
          updated_at?: string
          windows_included?: boolean | null
          wrb_included?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "project_scope_details_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_scope_selections: {
        Row: {
          created_at: string
          id: string
          is_conflict: boolean
          is_new: boolean
          is_on: boolean
          profile_id: string
          project_id: string
          scope_item_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_conflict?: boolean
          is_new?: boolean
          is_on?: boolean
          profile_id: string
          project_id: string
          scope_item_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_conflict?: boolean
          is_new?: boolean
          is_on?: boolean
          profile_id?: string
          project_id?: string
          scope_item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_scope_selections_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "project_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_scope_selections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_scope_selections_scope_item_id_fkey"
            columns: ["scope_item_id"]
            isOneToOne: false
            referencedRelation: "scope_items"
            referencedColumns: ["id"]
          },
        ]
      }
      project_settings_audit: {
        Row: {
          changed_by: string | null
          created_at: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
          project_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          project_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_settings_audit_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_setup_answers: {
        Row: {
          field_key: string
          id: string
          project_id: string
          updated_at: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          field_key: string
          id?: string
          project_id: string
          updated_at?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          field_key?: string
          id?: string
          project_id?: string
          updated_at?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "project_setup_answers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_sov: {
        Row: {
          contract_id: string | null
          created_at: string
          created_from_template_key: string | null
          id: string
          is_locked: boolean
          locked_at: string | null
          locked_by: string | null
          previous_version_id: string | null
          project_id: string
          project_profile_id: string | null
          scope_snapshot: Json | null
          source_co_id: string | null
          sov_kind: string
          sov_name: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          contract_id?: string | null
          created_at?: string
          created_from_template_key?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          previous_version_id?: string | null
          project_id: string
          project_profile_id?: string | null
          scope_snapshot?: Json | null
          source_co_id?: string | null
          sov_kind?: string
          sov_name?: string | null
          version?: number
        }
        Update: {
          contract_id?: string | null
          created_at?: string
          created_from_template_key?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          previous_version_id?: string | null
          project_id?: string
          project_profile_id?: string | null
          scope_snapshot?: Json | null
          source_co_id?: string | null
          sov_kind?: string
          sov_name?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_sov_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_sov_previous_version_id_fkey"
            columns: ["previous_version_id"]
            isOneToOne: false
            referencedRelation: "project_sov"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_sov_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_sov_project_profile_id_fkey"
            columns: ["project_profile_id"]
            isOneToOne: false
            referencedRelation: "project_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_sov_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_sov_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      project_sov_items: {
        Row: {
          ai_original_pct: number | null
          billed_to_date: number | null
          billing_status: string
          created_at: string
          default_enabled: boolean
          floor_label: string | null
          id: string
          is_locked: boolean
          item_group: string | null
          item_name: string
          line_category: string
          percent_of_contract: number | null
          project_id: string
          remaining_amount: number
          scheduled_value: number | null
          scope_section_slug: string | null
          sort_order: number
          source: string
          sov_id: string | null
          total_billed_amount: number | null
          total_completion_percent: number | null
          updated_at: string | null
          value_amount: number | null
        }
        ComputedFields: never
        Insert: {
          ai_original_pct?: number | null
          billed_to_date?: number | null
          billing_status?: string
          created_at?: string
          default_enabled?: boolean
          floor_label?: string | null
          id?: string
          is_locked?: boolean
          item_group?: string | null
          item_name: string
          line_category?: string
          percent_of_contract?: number | null
          project_id: string
          remaining_amount?: number
          scheduled_value?: number | null
          scope_section_slug?: string | null
          sort_order?: number
          source?: string
          sov_id?: string | null
          total_billed_amount?: number | null
          total_completion_percent?: number | null
          updated_at?: string | null
          value_amount?: number | null
        }
        Update: {
          ai_original_pct?: number | null
          billed_to_date?: number | null
          billing_status?: string
          created_at?: string
          default_enabled?: boolean
          floor_label?: string | null
          id?: string
          is_locked?: boolean
          item_group?: string | null
          item_name?: string
          line_category?: string
          percent_of_contract?: number | null
          project_id?: string
          remaining_amount?: number
          scheduled_value?: number | null
          scope_section_slug?: string | null
          sort_order?: number
          source?: string
          sov_id?: string | null
          total_billed_amount?: number | null
          total_completion_percent?: number | null
          updated_at?: string | null
          value_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_sov_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_sov_items_sov_id_fkey"
            columns: ["sov_id"]
            isOneToOne: false
            referencedRelation: "project_sov"
            referencedColumns: ["id"]
          },
        ]
      }
      project_summary_paragraphs: {
        Row: {
          end_date: string
          organization_id: string
          paragraph: string
          project_id: string
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          end_date: string
          organization_id: string
          paragraph: string
          project_id: string
          start_date: string
          updated_at?: string
        }
        Update: {
          end_date?: string
          organization_id?: string
          paragraph?: string
          project_id?: string
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_summary_paragraphs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_summary_paragraphs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_summary_paragraphs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_summary_paragraphs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_team: {
        Row: {
          accepted_at: string | null
          access_level: string | null
          created_at: string
          id: string
          invited_at: string
          invited_by_user_id: string | null
          invited_email: string | null
          invited_name: string | null
          invited_org_name: string | null
          is_self_performing: boolean
          labor_rate: number | null
          org_id: string | null
          project_id: string
          role: string
          status: string
          trade: string | null
          trade_custom: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          access_level?: string | null
          created_at?: string
          id?: string
          invited_at?: string
          invited_by_user_id?: string | null
          invited_email?: string | null
          invited_name?: string | null
          invited_org_name?: string | null
          is_self_performing?: boolean
          labor_rate?: number | null
          org_id?: string | null
          project_id: string
          role: string
          status?: string
          trade?: string | null
          trade_custom?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          access_level?: string | null
          created_at?: string
          id?: string
          invited_at?: string
          invited_by_user_id?: string | null
          invited_email?: string | null
          invited_name?: string | null
          invited_org_name?: string | null
          is_self_performing?: boolean
          labor_rate?: number | null
          org_id?: string | null
          project_id?: string
          role?: string
          status?: string
          trade?: string | null
          trade_custom?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_team_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_team_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "project_team_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_team_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_types: {
        Row: {
          created_at: string
          default_number_of_buildings: number
          default_stories: number
          default_units_per_building: number | null
          id: string
          is_commercial: boolean
          is_multifamily: boolean
          is_single_family: boolean
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_number_of_buildings?: number
          default_stories?: number
          default_units_per_building?: number | null
          id?: string
          is_commercial?: boolean
          is_multifamily?: boolean
          is_single_family?: boolean
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          default_number_of_buildings?: number
          default_stories?: number
          default_units_per_building?: number | null
          id?: string
          is_commercial?: boolean
          is_multifamily?: boolean
          is_single_family?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          address: Json | null
          adopted_from_supplier_org_id: string | null
          architect_approval_email: string | null
          architect_approval_required: boolean
          build_type: string | null
          city: string | null
          contract_mode: string
          created_at: string
          created_by: string | null
          created_by_org_id: string | null
          description: string | null
          id: string
          is_practice: boolean
          labor_taxable: boolean
          mobilization_enabled: boolean | null
          name: string
          organization_id: string
          owner_approval_email: string | null
          owner_approval_threshold: number | null
          parties: Json | null
          project_type: string | null
          require_photos_on_submit: boolean
          retainage_percent: number | null
          retainage_release_trigger: string
          role_label_overrides: NonNullable<Json>
          sales_tax_rate: number
          scope: Json | null
          setup_completion_required: boolean
          start_date: string | null
          state: string | null
          status: string
          structures: Json | null
          tax_jurisdiction_label: string | null
          tc_markup_visibility: string
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: Json | null
          adopted_from_supplier_org_id?: string | null
          architect_approval_email?: string | null
          architect_approval_required?: boolean
          build_type?: string | null
          city?: string | null
          contract_mode?: string
          created_at?: string
          created_by?: string | null
          created_by_org_id?: string | null
          description?: string | null
          id?: string
          is_practice?: boolean
          labor_taxable?: boolean
          mobilization_enabled?: boolean | null
          name: string
          organization_id: string
          owner_approval_email?: string | null
          owner_approval_threshold?: number | null
          parties?: Json | null
          project_type?: string | null
          require_photos_on_submit?: boolean
          retainage_percent?: number | null
          retainage_release_trigger?: string
          role_label_overrides?: NonNullable<Json>
          sales_tax_rate?: number
          scope?: Json | null
          setup_completion_required?: boolean
          start_date?: string | null
          state?: string | null
          status?: string
          structures?: Json | null
          tax_jurisdiction_label?: string | null
          tc_markup_visibility?: string
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address?: Json | null
          adopted_from_supplier_org_id?: string | null
          architect_approval_email?: string | null
          architect_approval_required?: boolean
          build_type?: string | null
          city?: string | null
          contract_mode?: string
          created_at?: string
          created_by?: string | null
          created_by_org_id?: string | null
          description?: string | null
          id?: string
          is_practice?: boolean
          labor_taxable?: boolean
          mobilization_enabled?: boolean | null
          name?: string
          organization_id?: string
          owner_approval_email?: string | null
          owner_approval_threshold?: number | null
          parties?: Json | null
          project_type?: string | null
          require_photos_on_submit?: boolean
          retainage_percent?: number | null
          retainage_release_trigger?: string
          role_label_overrides?: NonNullable<Json>
          sales_tax_rate?: number
          scope?: Json | null
          setup_completion_required?: boolean
          start_date?: string | null
          state?: string | null
          status?: string
          structures?: Json | null
          tax_jurisdiction_label?: string | null
          tc_markup_visibility?: string
          updated_at?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_adopted_from_supplier_org_id_fkey"
            columns: ["adopted_from_supplier_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_adopted_from_supplier_org_id_fkey"
            columns: ["adopted_from_supplier_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_adopted_from_supplier_org_id_fkey"
            columns: ["adopted_from_supplier_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by_org_id: string | null
          delivered_at: string | null
          download_count: number | null
          download_token: string | null
          download_token_expires_at: string | null
          id: string
          material_order_id: string | null
          notes: string | null
          ordered_at: string | null
          organization_id: string
          pack_modified: boolean | null
          po_name: string
          po_number: string
          po_subtotal_estimate_items: number | null
          po_subtotal_non_estimate_items: number | null
          po_subtotal_total: number | null
          po_tax_total: number | null
          po_total: number | null
          priced_at: string | null
          priced_by: string | null
          pricing_owner_org_id: string | null
          project_id: string | null
          ready_for_delivery_at: string | null
          sales_tax_percent: number | null
          sent_at: string | null
          sent_by: string | null
          source_change_order_id: string | null
          source_change_order_material_request: boolean
          source_estimate_id: string | null
          source_pack_name: string | null
          status: Database["public"]["Enums"]["po_status"]
          submitted_at: string | null
          submitted_by: string | null
          supplier_id: string
          tax_percent_applied: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by_org_id?: string | null
          delivered_at?: string | null
          download_count?: number | null
          download_token?: string | null
          download_token_expires_at?: string | null
          id?: string
          material_order_id?: string | null
          notes?: string | null
          ordered_at?: string | null
          organization_id: string
          pack_modified?: boolean | null
          po_name: string
          po_number: string
          po_subtotal_estimate_items?: number | null
          po_subtotal_non_estimate_items?: number | null
          po_subtotal_total?: number | null
          po_tax_total?: number | null
          po_total?: number | null
          priced_at?: string | null
          priced_by?: string | null
          pricing_owner_org_id?: string | null
          project_id?: string | null
          ready_for_delivery_at?: string | null
          sales_tax_percent?: number | null
          sent_at?: string | null
          sent_by?: string | null
          source_change_order_id?: string | null
          source_change_order_material_request?: boolean
          source_estimate_id?: string | null
          source_pack_name?: string | null
          status?: Database["public"]["Enums"]["po_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id: string
          tax_percent_applied?: number | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by_org_id?: string | null
          delivered_at?: string | null
          download_count?: number | null
          download_token?: string | null
          download_token_expires_at?: string | null
          id?: string
          material_order_id?: string | null
          notes?: string | null
          ordered_at?: string | null
          organization_id?: string
          pack_modified?: boolean | null
          po_name?: string
          po_number?: string
          po_subtotal_estimate_items?: number | null
          po_subtotal_non_estimate_items?: number | null
          po_subtotal_total?: number | null
          po_tax_total?: number | null
          po_total?: number | null
          priced_at?: string | null
          priced_by?: string | null
          pricing_owner_org_id?: string | null
          project_id?: string | null
          ready_for_delivery_at?: string | null
          sales_tax_percent?: number | null
          sent_at?: string | null
          sent_by?: string | null
          source_change_order_id?: string | null
          source_change_order_material_request?: boolean
          source_estimate_id?: string | null
          source_pack_name?: string | null
          status?: Database["public"]["Enums"]["po_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id?: string
          tax_percent_applied?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "purchase_orders_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "purchase_orders_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_material_order_id_fkey"
            columns: ["material_order_id"]
            isOneToOne: false
            referencedRelation: "material_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "purchase_orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "purchase_orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_pricing_owner_org_id_fkey"
            columns: ["pricing_owner_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "purchase_orders_pricing_owner_org_id_fkey"
            columns: ["pricing_owner_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "purchase_orders_pricing_owner_org_id_fkey"
            columns: ["pricing_owner_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_source_change_order_id_fkey"
            columns: ["source_change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_source_change_order_id_fkey"
            columns: ["source_change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_source_estimate_id_fkey"
            columns: ["source_estimate_id"]
            isOneToOne: false
            referencedRelation: "supplier_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string | null
          endpoint: string
          id: string
          is_active: boolean | null
          p256dh_key: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_key: string
          created_at?: string | null
          endpoint: string
          id?: string
          is_active?: boolean | null
          p256dh_key: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          auth_key?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          is_active?: boolean | null
          p256dh_key?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reminders: {
        Row: {
          completed: boolean | null
          created_at: string | null
          description: string | null
          due_date: string
          id: string
          org_id: string
          project_id: string | null
          title: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean | null
          created_at?: string | null
          description?: string | null
          due_date: string
          id?: string
          org_id: string
          project_id?: string | null
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          completed?: boolean | null
          created_at?: string | null
          description?: string | null
          due_date?: string
          id?: string
          org_id?: string
          project_id?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "reminders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "reminders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      report_remaining_cost_estimates: {
        Row: {
          as_of_date: string
          organization_id: string
          pending_cost: number | null
          project_id: string
          remaining_cost: number
        }
        ComputedFields: never
        Insert: {
          as_of_date: string
          organization_id: string
          pending_cost?: number | null
          project_id: string
          remaining_cost: number
        }
        Update: {
          as_of_date?: string
          organization_id?: string
          pending_cost?: number | null
          project_id?: string
          remaining_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "report_remaining_cost_estimates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "report_remaining_cost_estimates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "report_remaining_cost_estimates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_remaining_cost_estimates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      return_items: {
        Row: {
          accepted_qty: number | null
          condition: string
          condition_notes: string | null
          created_at: string
          credit_line_total: number | null
          credit_unit_price: number | null
          description_snapshot: string
          id: string
          nonreturnable_reason: string | null
          original_unit_price: number | null
          po_id: string
          po_line_item_id: string
          qty_requested: number
          reason: string | null
          reason_notes: string | null
          return_id: string
          returnable_flag: string
          uom: string
        }
        ComputedFields: never
        Insert: {
          accepted_qty?: number | null
          condition?: string
          condition_notes?: string | null
          created_at?: string
          credit_line_total?: number | null
          credit_unit_price?: number | null
          description_snapshot: string
          id?: string
          nonreturnable_reason?: string | null
          original_unit_price?: number | null
          po_id: string
          po_line_item_id: string
          qty_requested?: number
          reason?: string | null
          reason_notes?: string | null
          return_id: string
          returnable_flag?: string
          uom?: string
        }
        Update: {
          accepted_qty?: number | null
          condition?: string
          condition_notes?: string | null
          created_at?: string
          credit_line_total?: number | null
          credit_unit_price?: number | null
          description_snapshot?: string
          id?: string
          nonreturnable_reason?: string | null
          original_unit_price?: number | null
          po_id?: string
          po_line_item_id?: string
          qty_requested?: number
          reason?: string | null
          reason_notes?: string | null
          return_id?: string
          returnable_flag?: string
          uom?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_items_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_items_po_line_item_id_fkey"
            columns: ["po_line_item_id"]
            isOneToOne: false
            referencedRelation: "po_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "returns"
            referencedColumns: ["id"]
          },
        ]
      }
      returns: {
        Row: {
          closed_at: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by_org_id: string
          created_by_user_id: string | null
          credit_subtotal: number | null
          id: string
          instructions: string | null
          net_credit_total: number | null
          pickup_date: string | null
          pickup_type: string | null
          pricing_owner_org_id: string | null
          project_id: string
          reason: string
          reason_notes: string | null
          restocking_total: number | null
          restocking_type: string | null
          restocking_value: number | null
          return_number: string | null
          status: string
          supplier_org_id: string
          urgency: string | null
          wrong_type: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by_org_id: string
          created_by_user_id?: string | null
          credit_subtotal?: number | null
          id?: string
          instructions?: string | null
          net_credit_total?: number | null
          pickup_date?: string | null
          pickup_type?: string | null
          pricing_owner_org_id?: string | null
          project_id: string
          reason: string
          reason_notes?: string | null
          restocking_total?: number | null
          restocking_type?: string | null
          restocking_value?: number | null
          return_number?: string | null
          status?: string
          supplier_org_id: string
          urgency?: string | null
          wrong_type?: string | null
        }
        Update: {
          closed_at?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by_org_id?: string
          created_by_user_id?: string | null
          credit_subtotal?: number | null
          id?: string
          instructions?: string | null
          net_credit_total?: number | null
          pickup_date?: string | null
          pickup_type?: string | null
          pricing_owner_org_id?: string | null
          project_id?: string
          reason?: string
          reason_notes?: string | null
          restocking_total?: number | null
          restocking_type?: string | null
          restocking_value?: number | null
          return_number?: string | null
          status?: string
          supplier_org_id?: string
          urgency?: string | null
          wrong_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "returns_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "returns_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "returns_created_by_org_id_fkey"
            columns: ["created_by_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_pricing_owner_org_id_fkey"
            columns: ["pricing_owner_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "returns_pricing_owner_org_id_fkey"
            columns: ["pricing_owner_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "returns_pricing_owner_org_id_fkey"
            columns: ["pricing_owner_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_supplier_org_id_fkey"
            columns: ["supplier_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "returns_supplier_org_id_fkey"
            columns: ["supplier_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "returns_supplier_org_id_fkey"
            columns: ["supplier_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rfi_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_type: string | null
          file_url: string
          id: string
          rfi_id: string
          uploaded_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_type?: string | null
          file_url: string
          id?: string
          rfi_id: string
          uploaded_by_user_id?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_type?: string | null
          file_url?: string
          id?: string
          rfi_id?: string
          uploaded_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rfi_attachments_rfi_id_fkey"
            columns: ["rfi_id"]
            isOneToOne: false
            referencedRelation: "rfis"
            referencedColumns: ["id"]
          },
        ]
      }
      rfis: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by_user_id: string | null
          asked_at: string
          created_at: string
          due_date: string | null
          id: string
          project_id: string
          question: string
          rfi_number: string
          status: string
          submitted_by_org_id: string | null
          submitted_by_user_id: string | null
          submitted_to_org_id: string | null
          title: string
          updated_at: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by_user_id?: string | null
          asked_at?: string
          created_at?: string
          due_date?: string | null
          id?: string
          project_id: string
          question: string
          rfi_number: string
          status?: string
          submitted_by_org_id?: string | null
          submitted_by_user_id?: string | null
          submitted_to_org_id?: string | null
          title: string
          updated_at?: string
          urgency?: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by_user_id?: string | null
          asked_at?: string
          created_at?: string
          due_date?: string | null
          id?: string
          project_id?: string
          question?: string
          rfi_number?: string
          status?: string
          submitted_by_org_id?: string | null
          submitted_by_user_id?: string | null
          submitted_to_org_id?: string | null
          title?: string
          updated_at?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "rfis_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfis_submitted_by_org_id_fkey"
            columns: ["submitted_by_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "rfis_submitted_by_org_id_fkey"
            columns: ["submitted_by_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "rfis_submitted_by_org_id_fkey"
            columns: ["submitted_by_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfis_submitted_to_org_id_fkey"
            columns: ["submitted_to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "rfis_submitted_to_org_id_fkey"
            columns: ["submitted_to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "rfis_submitted_to_org_id_fkey"
            columns: ["submitted_to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scope_items: {
        Row: {
          created_at: string
          default_on: boolean
          display_order: number
          excluded_project_types: string[]
          id: string
          item_type: string
          label: string
          min_stories: number | null
          only_project_types: string[] | null
          required_feature: string | null
          section_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_on?: boolean
          display_order?: number
          excluded_project_types?: string[]
          id?: string
          item_type?: string
          label: string
          min_stories?: number | null
          only_project_types?: string[] | null
          required_feature?: string | null
          section_id: string
        }
        Update: {
          created_at?: string
          default_on?: boolean
          display_order?: number
          excluded_project_types?: string[]
          id?: string
          item_type?: string
          label?: string
          min_stories?: number | null
          only_project_types?: string[] | null
          required_feature?: string | null
          section_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scope_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "scope_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      scope_sections: {
        Row: {
          always_visible: boolean
          created_at: string
          description: string | null
          display_order: number
          id: string
          label: string
          required_feature: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          always_visible?: boolean
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          label: string
          required_feature?: string | null
          slug: string
        }
        Update: {
          always_visible?: boolean
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          label?: string
          required_feature?: string | null
          slug?: string
        }
        Relationships: []
      }
      setup_questions: {
        Row: {
          created_at: string | null
          field_key: string
          id: string
          input_type: string
          label: string
          notes: string | null
          options_by_type: NonNullable<Json>
          phase: number
          phase_name: string
          section: string
          sort_order: number
          trigger_condition: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          field_key: string
          id?: string
          input_type: string
          label: string
          notes?: string | null
          options_by_type?: NonNullable<Json>
          phase: number
          phase_name: string
          section: string
          sort_order: number
          trigger_condition?: string | null
        }
        Update: {
          created_at?: string | null
          field_key?: string
          id?: string
          input_type?: string
          label?: string
          notes?: string | null
          options_by_type?: NonNullable<Json>
          phase?: number
          phase_name?: string
          section?: string
          sort_order?: number
          trigger_condition?: string | null
        }
        Relationships: []
      }
      sms_consents: {
        Row: {
          consented_at: string
          disclosure_text: string
          disclosure_version: string
          full_name: string
          id: string
          ip_address: string | null
          phone: string
          source_page: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          consented_at?: string
          disclosure_text: string
          disclosure_version: string
          full_name: string
          id?: string
          ip_address?: string | null
          phone: string
          source_page: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          consented_at?: string
          disclosure_text?: string
          disclosure_version?: string
          full_name?: string
          id?: string
          ip_address?: string | null
          phone?: string
          source_page?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      sov_invoice_lines: {
        Row: {
          amount_billed: number
          created_at: string
          id: string
          invoice_id: string
          sov_item_id: string
        }
        ComputedFields: never
        Insert: {
          amount_billed: number
          created_at?: string
          id?: string
          invoice_id: string
          sov_item_id: string
        }
        Update: {
          amount_billed?: number
          created_at?: string
          id?: string
          invoice_id?: string
          sov_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sov_invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sov_invoice_lines_sov_item_id_fkey"
            columns: ["sov_item_id"]
            isOneToOne: false
            referencedRelation: "project_sov_items"
            referencedColumns: ["id"]
          },
        ]
      }
      sov_templates: {
        Row: {
          created_at: string
          description: string | null
          display_name: string
          generator_rules: NonNullable<Json>
          id: string
          template_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_name: string
          generator_rules?: NonNullable<Json>
          id?: string
          template_key: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_name?: string
          generator_rules?: NonNullable<Json>
          id?: string
          template_key?: string
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          annual_price: number | null
          created_at: string
          description: string | null
          display_name: string
          id: string
          is_active: boolean
          monthly_price: number | null
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          annual_price?: number | null
          created_at?: string
          description?: string | null
          display_name: string
          id?: string
          is_active?: boolean
          monthly_price?: number | null
          name: string
          sort_order?: number
        }
        Update: {
          annual_price?: number | null
          created_at?: string
          description?: string | null
          display_name?: string
          id?: string
          is_active?: boolean
          monthly_price?: number | null
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      supplier_estimate_items: {
        Row: {
          catalog_item_id: string | null
          created_at: string | null
          description: string
          estimate_id: string
          id: string
          line_total: number | null
          notes: string | null
          pack_name: string | null
          pieces_per_unit: number | null
          quantity: number
          supplier_sku: string | null
          unit_price: number
          uom: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: string | null
          created_at?: string | null
          description: string
          estimate_id: string
          id?: string
          line_total?: never
          notes?: string | null
          pack_name?: string | null
          pieces_per_unit?: number | null
          quantity?: number
          supplier_sku?: string | null
          unit_price?: number
          uom?: string
        }
        Update: {
          catalog_item_id?: string | null
          created_at?: string | null
          description?: string
          estimate_id?: string
          id?: string
          line_total?: never
          notes?: string | null
          pack_name?: string | null
          pieces_per_unit?: number | null
          quantity?: number
          supplier_sku?: string | null
          unit_price?: number
          uom?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_estimate_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_estimate_items_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "supplier_estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_estimates: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          change_order_id: string | null
          created_at: string | null
          id: string
          name: string
          notes: string | null
          project_id: string
          sales_tax_percent: number | null
          scope: string
          status: string
          submitted_at: string | null
          supplier_org_id: string
          total_amount: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          change_order_id?: string | null
          created_at?: string | null
          id?: string
          name: string
          notes?: string | null
          project_id: string
          sales_tax_percent?: number | null
          scope?: string
          status?: string
          submitted_at?: string | null
          supplier_org_id: string
          total_amount?: number | null
          updated_at?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          change_order_id?: string | null
          created_at?: string | null
          id?: string
          name?: string
          notes?: string | null
          project_id?: string
          sales_tax_percent?: number | null
          scope?: string
          status?: string
          submitted_at?: string | null
          supplier_org_id?: string
          total_amount?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_estimates_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_estimates_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_estimates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_estimates_supplier_org_id_fkey"
            columns: ["supplier_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "supplier_estimates_supplier_org_id_fkey"
            columns: ["supplier_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "supplier_estimates_supplier_org_id_fkey"
            columns: ["supplier_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_quotes: {
        Row: {
          created_at: string
          description: string
          id: string
          notes: string | null
          quantity: number
          supplier_id: string
          tc_markup_percent: number | null
          tc_notes: string | null
          unit_cost: number
          uom: string
          updated_at: string
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          notes?: string | null
          quantity?: number
          supplier_id: string
          tc_markup_percent?: number | null
          tc_notes?: string | null
          unit_cost?: number
          uom?: string
          updated_at?: string
          work_item_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          notes?: string | null
          quantity?: number
          supplier_id?: string
          tc_markup_percent?: number | null
          tc_notes?: string | null
          unit_cost?: number
          uom?: string
          updated_at?: string
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_quotes_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          contact_info: string | null
          created_at: string
          id: string
          is_system: boolean
          name: string
          organization_id: string
          supplier_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_info?: string | null
          created_at?: string
          id?: string
          is_system?: boolean
          name: string
          organization_id: string
          supplier_code: string
          updated_at?: string
        }
        Update: {
          contact_info?: string | null
          created_at?: string
          id?: string
          is_system?: boolean
          name?: string
          organization_id?: string
          supplier_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "suppliers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "suppliers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_actions_log: {
        Row: {
          action_summary: string | null
          action_type: string
          after_snapshot: Json | null
          before_snapshot: Json | null
          created_at: string
          created_by_email: string | null
          created_by_name: string | null
          created_by_user_id: string
          id: string
          reason: string
          target_org_id: string | null
          target_org_name: string | null
          target_project_id: string | null
          target_project_name: string | null
          target_user_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_summary?: string | null
          action_type: string
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          created_at?: string
          created_by_email?: string | null
          created_by_name?: string | null
          created_by_user_id: string
          id?: string
          reason: string
          target_org_id?: string | null
          target_org_name?: string | null
          target_project_id?: string | null
          target_project_name?: string | null
          target_user_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action_summary?: string | null
          action_type?: string
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          created_at?: string
          created_by_email?: string | null
          created_by_name?: string | null
          created_by_user_id?: string
          id?: string
          reason?: string
          target_org_id?: string | null
          target_org_name?: string | null
          target_project_id?: string | null
          target_project_name?: string | null
          target_user_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tm_billable_slices: {
        Row: {
          created_at: string
          id: string
          invoice_reference: string | null
          invoiced_at: string | null
          labor_amount: number
          markup_amount: number
          material_amount: number
          period_id: string
          slice_number: number
          total_amount: number
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invoice_reference?: string | null
          invoiced_at?: string | null
          labor_amount?: number
          markup_amount?: number
          material_amount?: number
          period_id: string
          slice_number: number
          total_amount?: number
          work_item_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invoice_reference?: string | null
          invoiced_at?: string | null
          labor_amount?: number
          markup_amount?: number
          material_amount?: number
          period_id?: string
          slice_number?: number
          total_amount?: number
          work_item_id?: string
        }
        Relationships: []
      }
      trades: {
        Row: {
          created_at: string
          display_order: number
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          name?: string
        }
        Relationships: []
      }
      trusted_partners: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          organization_id: string
          partner_org_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          organization_id: string
          partner_org_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string
          partner_org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trusted_partners_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "trusted_partners_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "trusted_partners_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trusted_partners_partner_org_id_fkey"
            columns: ["partner_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "trusted_partners_partner_org_id_fkey"
            columns: ["partner_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "trusted_partners_partner_org_id_fkey"
            columns: ["partner_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_notification_preferences: {
        Row: {
          created_at: string | null
          id: string
          overdue_invoices: boolean | null
          pending_approvals: boolean | null
          push_enabled: boolean | null
          push_frequency: string | null
          push_quiet_hours_end: string | null
          push_quiet_hours_start: string | null
          updated_at: string | null
          user_id: string
          work_order_updates: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          overdue_invoices?: boolean | null
          pending_approvals?: boolean | null
          push_enabled?: boolean | null
          push_frequency?: string | null
          push_quiet_hours_end?: string | null
          push_quiet_hours_start?: string | null
          updated_at?: string | null
          user_id: string
          work_order_updates?: boolean | null
        }
        Update: {
          created_at?: string | null
          id?: string
          overdue_invoices?: boolean | null
          pending_approvals?: boolean | null
          push_enabled?: boolean | null
          push_frequency?: string | null
          push_quiet_hours_end?: string | null
          push_quiet_hours_start?: string | null
          updated_at?: string | null
          user_id?: string
          work_order_updates?: boolean | null
        }
        Relationships: []
      }
      user_org_roles: {
        Row: {
          created_at: string
          id: string
          is_admin: boolean
          organization_id: string
          project_scope: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_admin?: boolean
          organization_id: string
          project_scope?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_admin?: boolean
          organization_id?: string
          project_scope?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_org_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "user_org_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "user_org_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_org_roles_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "user_org_roles_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_settings: {
        Row: {
          created_at: string
          email_digest_frequency: string
          id: string
          notify_change_orders: boolean | null
          notify_email: boolean | null
          notify_estimate: boolean
          notify_field_report_reminder: boolean | null
          notify_inv_approved: boolean
          notify_inv_paid: boolean
          notify_inv_rejected: boolean
          notify_inv_submitted: boolean
          notify_invites: boolean | null
          notify_invoices: boolean | null
          notify_join_request: boolean
          notify_po: boolean
          notify_project_invite: boolean
          notify_push: boolean
          notify_sms: boolean | null
          notify_wo_approved: boolean
          notify_wo_assigned: boolean
          notify_wo_input_requested: boolean
          notify_wo_rejected: boolean
          notify_wo_submitted: boolean
          onboarding_dismissed: boolean
          sms_prompt_dismiss_count: number
          sms_prompt_dismissed_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_digest_frequency?: string
          id?: string
          notify_change_orders?: boolean | null
          notify_email?: boolean | null
          notify_estimate?: boolean
          notify_field_report_reminder?: boolean | null
          notify_inv_approved?: boolean
          notify_inv_paid?: boolean
          notify_inv_rejected?: boolean
          notify_inv_submitted?: boolean
          notify_invites?: boolean | null
          notify_invoices?: boolean | null
          notify_join_request?: boolean
          notify_po?: boolean
          notify_project_invite?: boolean
          notify_push?: boolean
          notify_sms?: boolean | null
          notify_wo_approved?: boolean
          notify_wo_assigned?: boolean
          notify_wo_input_requested?: boolean
          notify_wo_rejected?: boolean
          notify_wo_submitted?: boolean
          onboarding_dismissed?: boolean
          sms_prompt_dismiss_count?: number
          sms_prompt_dismissed_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email_digest_frequency?: string
          id?: string
          notify_change_orders?: boolean | null
          notify_email?: boolean | null
          notify_estimate?: boolean
          notify_field_report_reminder?: boolean | null
          notify_inv_approved?: boolean
          notify_inv_paid?: boolean
          notify_inv_rejected?: boolean
          notify_inv_submitted?: boolean
          notify_invites?: boolean | null
          notify_invoices?: boolean | null
          notify_join_request?: boolean
          notify_po?: boolean
          notify_project_invite?: boolean
          notify_push?: boolean
          notify_sms?: boolean | null
          notify_wo_approved?: boolean
          notify_wo_assigned?: boolean
          notify_wo_input_requested?: boolean
          notify_wo_rejected?: boolean
          notify_wo_submitted?: boolean
          onboarding_dismissed?: boolean
          sms_prompt_dismiss_count?: number
          sms_prompt_dismissed_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_order_catalog: {
        Row: {
          category_bg: string
          category_color: string
          category_icon: string
          category_id: string
          category_name: string
          created_at: string | null
          division: string
          group_id: string
          group_label: string
          id: string
          item_name: string
          org_id: string | null
          sort_order: number | null
          unit: string
        }
        ComputedFields: never
        Insert: {
          category_bg?: string
          category_color?: string
          category_icon?: string
          category_id: string
          category_name: string
          created_at?: string | null
          division: string
          group_id: string
          group_label: string
          id?: string
          item_name: string
          org_id?: string | null
          sort_order?: number | null
          unit: string
        }
        Update: {
          category_bg?: string
          category_color?: string
          category_icon?: string
          category_id?: string
          category_name?: string
          created_at?: string | null
          division?: string
          group_id?: string
          group_label?: string
          id?: string
          item_name?: string
          org_id?: string | null
          sort_order?: number | null
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_catalog_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "work_order_catalog_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "work_order_catalog_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      change_orders_role_view: {
        Row: {
          ai_intake_id: string | null
          approved_amount: number | null
          approved_at: string | null
          architect_approval_status: string | null
          architect_approved_at: string | null
          architect_approver_name: string | null
          architect_rejection_note: string | null
          assembly_state: string | null
          assigned_to_org_id: string | null
          blocked_by_rfi_id: string | null
          closed_for_pricing_at: string | null
          co_equipment_responsible_override: string | null
          co_material_responsible_override: string | null
          co_number: string | null
          combined_at: string | null
          combined_co_id: string | null
          completed_at: string | null
          completion_acknowledged_at: string | null
          contracted_at: string | null
          created_at: string | null
          created_by_role: string | null
          created_by_user_id: string | null
          crew_approved_at: string | null
          crew_approved_by_user_id: string | null
          document_type: string | null
          draft_shared_with_next: boolean | null
          entry_source: Database["public"]["Enums"]["co_entry_source"] | null
          equipment_needed: boolean | null
          equipment_responsible: string | null
          equipment_tax: number | null
          estimated_finish_date: string | null
          fc_input_needed: boolean | null
          fc_pricing_submitted_at: string | null
          gc_budget: number | null
          gc_owner_markup_percent: number | null
          id: string | null
          kept_internal: boolean | null
          labor_tax: number | null
          labor_taxable_snapshot: boolean | null
          location_tag: string | null
          materials_needed: boolean | null
          materials_on_site: boolean | null
          materials_responsible: string | null
          materials_tax: number | null
          not_passed_reason: string | null
          nte_cap: number | null
          nte_increase_approved: boolean | null
          nte_increase_requested: number | null
          org_id: string | null
          originating_org_id: string | null
          owner_approval_status: string | null
          owner_approved_at: string | null
          owner_approver_name: string | null
          owner_rejection_note: string | null
          parent_co_id: string | null
          passed_to_owner: boolean | null
          pricing_type: string | null
          problem_summary: string | null
          problem_voice_url: string | null
          project_id: string | null
          reason: string | null
          reason_note: string | null
          rejected_at: string | null
          rejection_note: string | null
          retainage_amount: number | null
          retainage_released: boolean | null
          retainage_released_at: string | null
          shared_at: string | null
          status: string | null
          submitted_at: string | null
          tax_rate_snapshot: number | null
          tc_snapshot_hourly_rate: number | null
          tc_snapshot_markup_percent: number | null
          tc_submitted_price: number | null
          title: string | null
          total_tax: number | null
          trigger_code: string | null
          updated_at: string | null
          use_fc_pricing_base: boolean | null
          withdrawn_at: string | null
          withdrawn_reason: string | null
          work_completed_on: string | null
          work_progress_checked_at: string | null
          work_start_date: string | null
          work_started_at: string | null
        }
        ComputedFields: never
        Insert: {
          ai_intake_id?: string | null
          approved_amount?: never
          approved_at?: string | null
          architect_approval_status?: string | null
          architect_approved_at?: string | null
          architect_approver_name?: string | null
          architect_rejection_note?: string | null
          assembly_state?: string | null
          assigned_to_org_id?: string | null
          blocked_by_rfi_id?: string | null
          closed_for_pricing_at?: string | null
          co_equipment_responsible_override?: string | null
          co_material_responsible_override?: string | null
          co_number?: string | null
          combined_at?: string | null
          combined_co_id?: string | null
          completed_at?: string | null
          completion_acknowledged_at?: string | null
          contracted_at?: string | null
          created_at?: string | null
          created_by_role?: string | null
          created_by_user_id?: string | null
          crew_approved_at?: never
          crew_approved_by_user_id?: never
          document_type?: string | null
          draft_shared_with_next?: boolean | null
          entry_source?: Database["public"]["Enums"]["co_entry_source"] | null
          equipment_needed?: boolean | null
          equipment_responsible?: string | null
          equipment_tax?: never
          estimated_finish_date?: string | null
          fc_input_needed?: boolean | null
          fc_pricing_submitted_at?: string | null
          gc_budget?: never
          gc_owner_markup_percent?: never
          id?: string | null
          kept_internal?: never
          labor_tax?: never
          labor_taxable_snapshot?: boolean | null
          location_tag?: string | null
          materials_needed?: boolean | null
          materials_on_site?: boolean | null
          materials_responsible?: string | null
          materials_tax?: never
          not_passed_reason?: never
          nte_cap?: never
          nte_increase_approved?: boolean | null
          nte_increase_requested?: never
          org_id?: string | null
          originating_org_id?: string | null
          owner_approval_status?: string | null
          owner_approved_at?: string | null
          owner_approver_name?: string | null
          owner_rejection_note?: string | null
          parent_co_id?: string | null
          passed_to_owner?: never
          pricing_type?: string | null
          problem_summary?: string | null
          problem_voice_url?: string | null
          project_id?: string | null
          reason?: string | null
          reason_note?: string | null
          rejected_at?: string | null
          rejection_note?: string | null
          retainage_amount?: never
          retainage_released?: boolean | null
          retainage_released_at?: string | null
          shared_at?: string | null
          status?: string | null
          submitted_at?: string | null
          tax_rate_snapshot?: number | null
          tc_snapshot_hourly_rate?: never
          tc_snapshot_markup_percent?: never
          tc_submitted_price?: never
          title?: string | null
          total_tax?: never
          trigger_code?: string | null
          updated_at?: string | null
          use_fc_pricing_base?: boolean | null
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
          work_completed_on?: string | null
          work_progress_checked_at?: string | null
          work_start_date?: string | null
          work_started_at?: string | null
        }
        Update: {
          ai_intake_id?: string | null
          approved_amount?: never
          approved_at?: string | null
          architect_approval_status?: string | null
          architect_approved_at?: string | null
          architect_approver_name?: string | null
          architect_rejection_note?: string | null
          assembly_state?: string | null
          assigned_to_org_id?: string | null
          blocked_by_rfi_id?: string | null
          closed_for_pricing_at?: string | null
          co_equipment_responsible_override?: string | null
          co_material_responsible_override?: string | null
          co_number?: string | null
          combined_at?: string | null
          combined_co_id?: string | null
          completed_at?: string | null
          completion_acknowledged_at?: string | null
          contracted_at?: string | null
          created_at?: string | null
          created_by_role?: string | null
          created_by_user_id?: string | null
          crew_approved_at?: never
          crew_approved_by_user_id?: never
          document_type?: string | null
          draft_shared_with_next?: boolean | null
          entry_source?: Database["public"]["Enums"]["co_entry_source"] | null
          equipment_needed?: boolean | null
          equipment_responsible?: string | null
          equipment_tax?: never
          estimated_finish_date?: string | null
          fc_input_needed?: boolean | null
          fc_pricing_submitted_at?: string | null
          gc_budget?: never
          gc_owner_markup_percent?: never
          id?: string | null
          kept_internal?: never
          labor_tax?: never
          labor_taxable_snapshot?: boolean | null
          location_tag?: string | null
          materials_needed?: boolean | null
          materials_on_site?: boolean | null
          materials_responsible?: string | null
          materials_tax?: never
          not_passed_reason?: never
          nte_cap?: never
          nte_increase_approved?: boolean | null
          nte_increase_requested?: never
          org_id?: string | null
          originating_org_id?: string | null
          owner_approval_status?: string | null
          owner_approved_at?: string | null
          owner_approver_name?: string | null
          owner_rejection_note?: string | null
          parent_co_id?: string | null
          passed_to_owner?: never
          pricing_type?: string | null
          problem_summary?: string | null
          problem_voice_url?: string | null
          project_id?: string | null
          reason?: string | null
          reason_note?: string | null
          rejected_at?: string | null
          rejection_note?: string | null
          retainage_amount?: never
          retainage_released?: boolean | null
          retainage_released_at?: string | null
          shared_at?: string | null
          status?: string | null
          submitted_at?: string | null
          tax_rate_snapshot?: number | null
          tc_snapshot_hourly_rate?: never
          tc_snapshot_markup_percent?: never
          tc_submitted_price?: never
          title?: string | null
          total_tax?: never
          trigger_code?: string | null
          updated_at?: string | null
          use_fc_pricing_base?: boolean | null
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
          work_completed_on?: string | null
          work_progress_checked_at?: string | null
          work_start_date?: string | null
          work_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "change_orders_ai_intake_fk"
            columns: ["ai_intake_id"]
            isOneToOne: false
            referencedRelation: "co_ai_intakes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_assigned_to_org_id_fkey"
            columns: ["assigned_to_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_blocked_by_rfi_id_fkey"
            columns: ["blocked_by_rfi_id"]
            isOneToOne: false
            referencedRelation: "rfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_combined_co_id_fkey"
            columns: ["combined_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_combined_co_id_fkey"
            columns: ["combined_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["contact_user_id"]
          },
          {
            foreignKeyName: "change_orders_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "change_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_originating_org_id_fkey"
            columns: ["originating_org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_originating_org_id_fkey"
            columns: ["originating_org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "change_orders_originating_org_id_fkey"
            columns: ["originating_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_parent_co_id_fkey"
            columns: ["parent_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_parent_co_id_fkey"
            columns: ["parent_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      co_equipment_items_role_view: {
        Row: {
          added_by_role: string | null
          billed_amount: number | null
          co_id: string | null
          cost: number | null
          created_at: string | null
          description: string | null
          duration_note: string | null
          id: string | null
          markup_amount: number | null
          markup_percent: number | null
          notes: string | null
          org_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_by_role?: string | null
          billed_amount?: never
          co_id?: string | null
          cost?: never
          created_at?: string | null
          description?: string | null
          duration_note?: string | null
          id?: string | null
          markup_amount?: never
          markup_percent?: never
          notes?: string | null
          org_id?: string | null
        }
        Update: {
          added_by_role?: string | null
          billed_amount?: never
          co_id?: string | null
          cost?: never
          created_at?: string | null
          description?: string | null
          duration_note?: string | null
          id?: string | null
          markup_amount?: never
          markup_percent?: never
          notes?: string | null
          org_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co_equipment_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_equipment_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_equipment_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_equipment_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_equipment_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_labor_entries_role_view: {
        Row: {
          actual_cost_note: string | null
          base_hourly_rate: number | null
          base_lump_sum: number | null
          co_id: string | null
          co_line_item_id: string | null
          created_at: string | null
          crew_rejection_note: string | null
          crew_review_status: string | null
          crew_reviewed_at: string | null
          crew_reviewed_by_user_id: string | null
          crew_size: number | null
          days: number | null
          description: string | null
          entered_by_role: string | null
          entry_date: string | null
          gc_approved: boolean | null
          gc_approved_at: string | null
          hourly_rate: number | null
          hours: number | null
          hours_per_day: number | null
          id: string | null
          is_actual_cost: boolean | null
          line_total: number | null
          lump_sum: number | null
          markup_percent: number | null
          org_id: string | null
          pricing_mode: string | null
          source_fc_entry_ids: string[] | null
        }
        ComputedFields: never
        Insert: {
          actual_cost_note?: string | null
          base_hourly_rate?: never
          base_lump_sum?: never
          co_id?: string | null
          co_line_item_id?: string | null
          created_at?: string | null
          crew_rejection_note?: string | null
          crew_review_status?: string | null
          crew_reviewed_at?: string | null
          crew_reviewed_by_user_id?: string | null
          crew_size?: number | null
          days?: number | null
          description?: string | null
          entered_by_role?: string | null
          entry_date?: string | null
          gc_approved?: boolean | null
          gc_approved_at?: string | null
          hourly_rate?: number | null
          hours?: number | null
          hours_per_day?: number | null
          id?: string | null
          is_actual_cost?: boolean | null
          line_total?: number | null
          lump_sum?: number | null
          markup_percent?: never
          org_id?: string | null
          pricing_mode?: string | null
          source_fc_entry_ids?: string[] | null
        }
        Update: {
          actual_cost_note?: string | null
          base_hourly_rate?: never
          base_lump_sum?: never
          co_id?: string | null
          co_line_item_id?: string | null
          created_at?: string | null
          crew_rejection_note?: string | null
          crew_review_status?: string | null
          crew_reviewed_at?: string | null
          crew_reviewed_by_user_id?: string | null
          crew_size?: number | null
          days?: number | null
          description?: string | null
          entered_by_role?: string | null
          entry_date?: string | null
          gc_approved?: boolean | null
          gc_approved_at?: string | null
          hourly_rate?: number | null
          hours?: number | null
          hours_per_day?: number | null
          id?: string | null
          is_actual_cost?: boolean | null
          line_total?: number | null
          lump_sum?: number | null
          markup_percent?: never
          org_id?: string | null
          pricing_mode?: string | null
          source_fc_entry_ids?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "co_labor_entries_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_co_line_item_id_fkey"
            columns: ["co_line_item_id"]
            isOneToOne: false
            referencedRelation: "co_line_items_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_labor_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_labor_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_labor_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_line_items_role_view: {
        Row: {
          ai_confidence: number | null
          ai_reasoning: string | null
          approval_decided_at: string | null
          approval_decided_by: string | null
          approval_rejection_reason: string | null
          approval_status: string | null
          catalog_item_id: string | null
          category_name: string | null
          co_id: string | null
          completed_at: string | null
          completed_by_user_id: string | null
          created_at: string | null
          created_by_role: string | null
          description: string | null
          division: string | null
          group_key: string | null
          id: string | null
          item_name: string | null
          labor_pricing_method: string | null
          location_tag: string | null
          nte_cap: number | null
          org_id: string | null
          pricing_mode: string | null
          pricing_type: string | null
          qty: number | null
          quantity_source: string | null
          reason: string | null
          scenario_id: string | null
          sort_order: number | null
          source: Database["public"]["Enums"]["co_line_source"] | null
          task_index: number | null
          task_phase: string | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: number | null
          ai_reasoning?: string | null
          approval_decided_at?: string | null
          approval_decided_by?: string | null
          approval_rejection_reason?: string | null
          approval_status?: string | null
          catalog_item_id?: string | null
          category_name?: string | null
          co_id?: string | null
          completed_at?: string | null
          completed_by_user_id?: string | null
          created_at?: string | null
          created_by_role?: string | null
          description?: string | null
          division?: string | null
          group_key?: string | null
          id?: string | null
          item_name?: string | null
          labor_pricing_method?: string | null
          location_tag?: string | null
          nte_cap?: never
          org_id?: string | null
          pricing_mode?: string | null
          pricing_type?: string | null
          qty?: number | null
          quantity_source?: string | null
          reason?: string | null
          scenario_id?: string | null
          sort_order?: number | null
          source?: Database["public"]["Enums"]["co_line_source"] | null
          task_index?: number | null
          task_phase?: string | null
          unit?: string | null
        }
        Update: {
          ai_confidence?: number | null
          ai_reasoning?: string | null
          approval_decided_at?: string | null
          approval_decided_by?: string | null
          approval_rejection_reason?: string | null
          approval_status?: string | null
          catalog_item_id?: string | null
          category_name?: string | null
          co_id?: string | null
          completed_at?: string | null
          completed_by_user_id?: string | null
          created_at?: string | null
          created_by_role?: string | null
          description?: string | null
          division?: string | null
          group_key?: string | null
          id?: string | null
          item_name?: string | null
          labor_pricing_method?: string | null
          location_tag?: string | null
          nte_cap?: never
          org_id?: string | null
          pricing_mode?: string | null
          pricing_type?: string | null
          qty?: number | null
          quantity_source?: string | null
          reason?: string | null
          scenario_id?: string | null
          sort_order?: number | null
          source?: Database["public"]["Enums"]["co_line_source"] | null
          task_index?: number | null
          task_phase?: string | null
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co_line_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_line_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_line_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_line_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_line_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_line_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_material_items_role_view: {
        Row: {
          added_by_role: string | null
          billed_amount: number | null
          co_id: string | null
          created_at: string | null
          description: string | null
          id: string | null
          is_on_site: boolean | null
          line_cost: number | null
          line_number: number | null
          markup_amount: number | null
          markup_percent: number | null
          notes: string | null
          org_id: string | null
          quantity: number | null
          supplier_sku: string | null
          unit_cost: number | null
          uom: string | null
        }
        ComputedFields: never
        Insert: {
          added_by_role?: string | null
          billed_amount?: never
          co_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          is_on_site?: boolean | null
          line_cost?: never
          line_number?: number | null
          markup_amount?: never
          markup_percent?: never
          notes?: string | null
          org_id?: string | null
          quantity?: number | null
          supplier_sku?: string | null
          unit_cost?: never
          uom?: string | null
        }
        Update: {
          added_by_role?: string | null
          billed_amount?: never
          co_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          is_on_site?: boolean | null
          line_cost?: never
          line_number?: number | null
          markup_amount?: never
          markup_percent?: never
          notes?: string | null
          org_id?: string | null
          quantity?: number | null
          supplier_sku?: string | null
          unit_cost?: never
          uom?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co_material_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_material_items_co_id_fkey"
            columns: ["co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_material_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "connected_team_target_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_material_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organization_join_directory"
            referencedColumns: ["org_id"]
          },
          {
            foreignKeyName: "co_material_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      co_sov_contract_rollup: {
        Row: {
          approved_co_count: number | null
          contract_id: string | null
          line_count: number | null
          project_id: string | null
          total_billed_to_date: number | null
          total_remaining: number | null
          total_scheduled_value: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "co_sov_lines_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      co_sov_per_co_view: {
        Row: {
          contract_id: string | null
          line_count: number | null
          project_id: string | null
          source_co_id: string | null
          total_billed_to_date: number | null
          total_remaining: number | null
          total_scheduled_value: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "co_sov_lines_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "co_sov_lines_source_co_id_fkey"
            columns: ["source_co_id"]
            isOneToOne: false
            referencedRelation: "change_orders_role_view"
            referencedColumns: ["id"]
          },
        ]
      }
      connected_team_target_directory: {
        Row: {
          city_state: string | null
          contact_email: string | null
          contact_name: string | null
          contact_user_id: string | null
          org_id: string | null
          org_name: string | null
          org_trade: string | null
          org_type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      organization_join_directory: {
        Row: {
          admin_name: string | null
          allow_join_requests: boolean | null
          org_address: Json | null
          org_id: string | null
          org_name: string | null
          org_trade: string | null
          org_type: string | null
        }
        ComputedFields: never
        Insert: {
          admin_name?: never
          allow_join_requests?: boolean | null
          org_address?: never
          org_id?: string | null
          org_name?: string | null
          org_trade?: string | null
          org_type?: never
        }
        Update: {
          admin_name?: never
          allow_join_requests?: boolean | null
          org_address?: never
          org_id?: string | null
          org_name?: string | null
          org_trade?: string | null
          org_type?: never
        }
        Relationships: []
      }
      supplier_quotes_public: {
        Row: {
          created_at: string | null
          description: string | null
          id: string | null
          notes: string | null
          quantity: number | null
          supplier_id: string | null
          unit_cost: number | null
          uom: string | null
          updated_at: string | null
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string | null
          notes?: string | null
          quantity?: number | null
          supplier_id?: string | null
          unit_cost?: number | null
          uom?: string | null
          updated_at?: string | null
          work_item_id?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string | null
          notes?: string | null
          quantity?: number | null
          supplier_id?: string | null
          unit_cost?: number | null
          uom?: string | null
          updated_at?: string | null
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_quotes_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _assert_co_line_reviewer: { Args: { _co_id: string }; Returns: undefined }
      _assert_crew_upstream_pricing_ready: {
        Args: {
          _co_id: string
          _require_reviewed_crew_entries: boolean
          _upstream_biller_org_id: string
        }
        Returns: undefined
      }
      _audit_co_total: { Args: { _co_id: string }; Returns: number }
      _co_billing_snapshot: {
        Args: { _co_id: string; _org_id: string }
        Returns: Json
      }
      _co_issuer_billable_total: {
        Args: { p_co_id: string; p_org_id: string }
        Returns: number
      }
      _co_pricing_change_block: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["change_orders"]["Row"],
            Database["public"]["Tables"]["change_orders"]["ComputedFields"]
          >
        }
        Returns: string
      }
      _co_procurement_snapshot: { Args: { _co_id: string }; Returns: Json }
      _co_target_contract_id: {
        Args: { _org_a: string; _org_b: string; _project_id: string }
        Returns: string
      }
      _crew_entries_snapshot: {
        Args: { _co_id: string; _org_id: string }
        Returns: Json
      }
      _invoice_payment_parties: {
        Args: { _invoice_id: string }
        Returns: {
          issuer_org: string
          payer_org: string
          payer_org_alt: string
        }[]
      }
      _notify_org_users: {
        Args: {
          _body: string
          _entity_id: string
          _entity_type: string
          _key: string
          _org: string
          _title: string
          _type: string
          _url: string
        }
        Returns: undefined
      }
      _review_actor: {
        Args: { _uid: string }
        Returns: Record<string, unknown>
      }
      _wo_invoice_attribution: {
        Args: {
          p_direction: string
          p_exclude_invoice_id: string
          p_org_id: string
          p_project_id: string
        }
        Returns: {
          amount: number
          co_id: string
          entry_ids: string[]
          invoice_id: string
          is_draft: boolean
          legacy: boolean
        }[]
      }
      accept_org_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      accept_project_invite: {
        Args: { _project_id: string }
        Returns: undefined
      }
      accept_project_invite_v2: {
        Args: {
          _org_address?: Json
          _org_id?: string
          _org_name?: string
          _token: string
          _user_id: string
        }
        Returns: Json
      }
      anonymize_user_references: {
        Args: { _user_id: string }
        Returns: undefined
      }
      approve_change_order_atomic: {
        Args: {
          _backcharge_amount?: number
          _backcharge_org_id?: string
          _backcharge_responsible_name?: string
          _co_id: string
          _not_passed_reason?: string
          _nte_cap?: number
          _owner_markup_percent?: number
          _owner_price?: number
          _pass_to_owner?: boolean
        }
        Returns: Json
      }
      approve_co_nte_increase: {
        Args: { _co_id: string; _nte_log_id: string }
        Returns: {
          ai_intake_id: string | null
          approved_amount: number | null
          approved_at: string | null
          architect_approval_status: string
          architect_approval_token: string | null
          architect_approved_at: string | null
          architect_approver_email: string | null
          architect_approver_name: string | null
          architect_rejection_note: string | null
          architect_signed_record_path: string | null
          assembly_state: string | null
          assigned_to_org_id: string | null
          blocked_by_rfi_id: string | null
          closed_for_pricing_at: string | null
          co_equipment_responsible_override: string | null
          co_material_responsible_override: string | null
          co_number: string | null
          combined_at: string | null
          combined_co_id: string | null
          completed_at: string | null
          completion_acknowledged_at: string | null
          contracted_at: string | null
          created_at: string | null
          created_by_role: string
          created_by_user_id: string | null
          crew_approved_at: string | null
          crew_approved_by_user_id: string | null
          document_type: string
          draft_shared_with_next: boolean
          entry_source: Database["public"]["Enums"]["co_entry_source"]
          equipment_needed: boolean
          equipment_responsible: string | null
          equipment_tax: number | null
          estimated_finish_date: string | null
          fc_input_needed: boolean
          fc_pricing_submitted_at: string | null
          gc_budget: number | null
          gc_owner_markup_percent: number | null
          id: string
          kept_internal: boolean
          labor_tax: number | null
          labor_taxable_snapshot: boolean | null
          location_tag: string | null
          materials_needed: boolean
          materials_on_site: boolean
          materials_responsible: string | null
          materials_tax: number | null
          not_passed_reason: string | null
          nte_alert_cap: number | null
          nte_alert_level: number | null
          nte_cap: number | null
          nte_increase_approved: boolean | null
          nte_increase_requested: number | null
          org_id: string
          originating_org_id: string | null
          owner_approval_status: string
          owner_approval_token: string | null
          owner_approved_at: string | null
          owner_approver_email: string | null
          owner_approver_name: string | null
          owner_rejection_note: string | null
          owner_signed_record_path: string | null
          parent_co_id: string | null
          passed_to_owner: boolean | null
          pricing_type: string
          problem_summary: string | null
          problem_voice_url: string | null
          project_id: string
          reason: string | null
          reason_note: string | null
          rejected_at: string | null
          rejection_note: string | null
          retainage_amount: number | null
          retainage_released: boolean
          retainage_released_at: string | null
          shared_at: string | null
          status: string
          submitted_at: string | null
          tax_rate_snapshot: number | null
          tc_snapshot_hourly_rate: number | null
          tc_snapshot_markup_percent: number | null
          tc_submitted_price: number | null
          title: string | null
          total_tax: number | null
          trigger_code: string | null
          updated_at: string | null
          use_fc_pricing_base: boolean | null
          withdrawn_at: string | null
          withdrawn_reason: string | null
          work_completed_on: string | null
          work_progress_checked_at: string | null
          work_reminder_sent_at: string | null
          work_start_date: string | null
          work_started_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "change_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      approve_crew_change_order: {
        Args: { _co_id: string; _keep_internal?: boolean }
        Returns: undefined
      }
      approve_invoice_with_line_rejections: {
        Args: { _invoice_id: string; _rejections: Json }
        Returns: string
      }
      approve_join_request: {
        Args: { _request_id: string }
        Returns: undefined
      }
      approve_phone_order_atomic: {
        Args: {
          _co_id: string
          _not_passed_reason?: string
          _owner_markup_percent?: number
          _pass_to_owner?: boolean
        }
        Returns: Json
      }
      build_co_sov: { Args: { _co_id: string }; Returns: string }
      can_accept_project_invite: {
        Args: { _user_id: string }
        Returns: boolean
      }
      can_access_change_order: {
        Args: { _co_id: string; _user_id?: string }
        Returns: boolean
      }
      can_access_co_photo_object: { Args: { _name: string }; Returns: boolean }
      can_access_daily_log_photo_object: {
        Args: { _name: string }
        Returns: boolean
      }
      can_access_field_capture_object: {
        Args: { _name: string }
        Returns: boolean
      }
      can_access_field_report_photo_object: {
        Args: { _object_name: string }
        Returns: boolean
      }
      can_approve_supplier_po: {
        Args: { _po_id: string; _user_id?: string }
        Returns: boolean
      }
      can_approve_upstream_po: {
        Args: { _po_id: string; _user_id: string }
        Returns: boolean
      }
      can_delete_change_order: {
        Args: { _co_id: string; _user_id?: string }
        Returns: boolean
      }
      can_manage_project_access: {
        Args: { _org_id: string; _user_id?: string }
        Returns: boolean
      }
      can_manage_report_forecast: {
        Args: { _org_id: string; _project_id: string }
        Returns: boolean
      }
      can_notify_user: {
        Args: { _recipient_org_id: string; _recipient_user_id: string }
        Returns: boolean
      }
      can_request_fc_change_order_input: {
        Args: { _co_id: string; _fc_org_id: string; _user_id?: string }
        Returns: boolean
      }
      can_see_co_labor_entry: {
        Args: {
          _co_id: string
          _entry_org_id: string
          _is_actual_cost: boolean
          _user_id?: string
        }
        Returns: boolean
      }
      can_see_financials: { Args: { _user_id: string }; Returns: boolean }
      can_see_margins: { Args: { _user_id: string }; Returns: boolean }
      can_see_project: { Args: { p_project_id: string }; Returns: boolean }
      can_supplier_edit_po_pricing: {
        Args: { _po_id: string; _user_id?: string }
        Returns: boolean
      }
      can_upload_field_report_photo: {
        Args: { _report: string }
        Returns: boolean
      }
      can_view_field_report_photos: {
        Args: { _report: string; _user: string }
        Returns: boolean
      }
      can_view_po_pricing: { Args: { po_id: string }; Returns: boolean }
      catalog_facets: { Args: { p_supplier_id: string }; Returns: Json }
      change_co_pricing_type: {
        Args: {
          _co_id: string
          _nte_cap?: number
          _reason?: string
          _to_type: string
        }
        Returns: string
      }
      change_org_member_role: {
        Args: { p_member_role_id: string; p_new_role: string }
        Returns: undefined
      }
      check_org_setup_needed: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      co_grand_total: { Args: { _co_id: string }; Returns: number }
      co_proposed_total: { Args: { _co_id: string }; Returns: number }
      co_sov_display_name: {
        Args: { _co_number: string; _title: string }
        Returns: string
      }
      co_viewer_role: { Args: { _co_id: string }; Returns: string }
      complete_co_item: { Args: { _item_id: string }; Returns: string }
      complete_co_order: {
        Args: { _co_id: string; _completed_on?: string }
        Returns: undefined
      }
      complete_fc_change_order_input: {
        Args: { _co_id: string }
        Returns: {
          accepted_at: string | null
          co_id: string
          collaborator_type: string
          completed_at: string | null
          completed_by_user_id: string | null
          created_at: string
          id: string
          invited_by_user_id: string | null
          organization_id: string
          rejected_at: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "change_order_collaborators"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_project_adoption: {
        Args: {
          p_contract_mode: string
          p_owner_org_id: string
          p_project_id: string
          p_project_type: string
        }
        Returns: undefined
      }
      complete_signup:
        | {
            Args: {
              _first_name: string
              _last_name: string
              _org_name?: string
              _org_type?: Database["public"]["Enums"]["org_type"]
              _phone?: string
              _trade?: string
              _trade_custom?: string
            }
            Returns: Json
          }
        | {
            Args: {
              _first_name: string
              _job_title?: string
              _last_name: string
              _org_address?: Json
              _org_name?: string
              _org_phone?: string
              _org_type?: Database["public"]["Enums"]["org_type"]
              _trade?: string
              _trade_custom?: string
              _user_phone?: string
            }
            Returns: Json
          }
      compute_catalog_normalized_search: {
        Args: {
          item_row: Omit<
            Database["public"]["Tables"]["catalog_items"]["Row"],
            Database["public"]["Tables"]["catalog_items"]["ComputedFields"]
          >
        }
        Returns: string
      }
      confirm_crew_pricing_review: {
        Args: { _decisions: Json; _submission_id: string }
        Returns: undefined
      }
      confirm_field_material_receipt: {
        Args: { p_item_id: string; p_quantity: number }
        Returns: undefined
      }
      confirm_invoice_payment_received: {
        Args: {
          _invoice_id: string
          _method?: string
          _note?: string
          _received_on: string
          _reference?: string
        }
        Returns: undefined
      }
      correct_invoice_payment: {
        Args: { _invoice_id: string; _reason: string }
        Returns: string
      }
      create_field_material_order: {
        Args: { p_item_id: string }
        Returns: string
      }
      create_organization_and_set_admin: {
        Args: {
          _address?: Json
          _org_name: string
          _org_phone?: string
          _org_type: Database["public"]["Enums"]["org_type"]
          _user_first_name?: string
          _user_last_name?: string
          _user_phone?: string
        }
        Returns: Json
      }
      current_user_verified_email: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      decide_co_correction: {
        Args: { _approve: boolean; _co_id: string; _from_org_id: string }
        Returns: undefined
      }
      decide_co_price_revision: {
        Args: { _approve: boolean; _revision_id: string }
        Returns: undefined
      }
      decide_co_pricing_type_request: {
        Args: { _approve: boolean; _note?: string; _request_id: string }
        Returns: undefined
      }
      decide_field_item: {
        Args: { p_decision: string; p_item_id: string; p_reason?: string }
        Returns: undefined
      }
      decline_org_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      decline_project_invite: {
        Args: { _project_id: string }
        Returns: undefined
      }
      delete_field_report_request_rule: {
        Args: { _id: string }
        Returns: undefined
      }
      delete_own_account: { Args: Record<PropertyKey, never>; Returns: Json }
      dismiss_sms_opt_in_prompt: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ensure_practice_project: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ensure_tm_project_contracts: {
        Args: { _project_id: string }
        Returns: undefined
      }
      field_material_order_status: {
        Args: { p_item_id: string }
        Returns: {
          po_id: string
          status: Database["public"]["Enums"]["po_status"]
          supplier_name: string
        }[]
      }
      field_report_notification_channels: {
        Args: { _notification_id: string }
        Returns: string[]
      }
      field_report_party: {
        Args: { _report: string; _user: string }
        Returns: string
      }
      field_report_reminder_targets: {
        Args: { _audience?: string; _day: string }
        Returns: {
          kind: string
          org_id: string
          project_id: string
          project_name: string
          report_id: string
          user_id: string
        }[]
      }
      field_report_request_channels: {
        Args: {
          _alert: Omit<
            Database["public"]["Tables"]["notifications"]["Row"],
            Database["public"]["Tables"]["notifications"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      field_report_request_options: {
        Args: Record<PropertyKey, never>
        Returns: {
          lead_user_id: string
          org_id: string
          people: Json
          project_id: string
          project_name: string
          target_org_id: string
          target_org_name: string
        }[]
      }
      field_report_request_people: {
        Args: {
          _day: string
          _org_id: string
          _project_id: string
          _recipient: string
        }
        Returns: string[]
      }
      field_report_request_targets: {
        Args: { _project_id: string }
        Returns: {
          org_id: string
          org_name: string
          state: string
        }[]
      }
      finalize_co_line_review: { Args: { _co_id: string }; Returns: Json }
      finalize_tm_work_order: {
        Args: {
          p_change_order_id: string
          p_fc_hours: number
          p_fc_rate: number
          p_tc_hours: number
          p_tc_rate: number
          p_user_id: string
        }
        Returns: undefined
      }
      forward_change_order_to_upstream_gc: {
        Args: { _co_id: string }
        Returns: undefined
      }
      generate_po_number: { Args: { org_id: string }; Returns: string }
      get_actor_info: {
        Args: Record<PropertyKey, never>
        Returns: Record<string, unknown>
      }
      get_company_yearly_report: {
        Args: {
          _end_date: string
          _org_id: string
          _project_id?: string
          _start_date: string
        }
        Returns: Json
      }
      get_company_yearly_report_with_baselines: {
        Args: {
          _end_date: string
          _org_id: string
          _project_id?: string
          _start_date: string
        }
        Returns: Json
      }
      get_company_yearly_report_with_forecast: {
        Args: {
          _end_date: string
          _org_id: string
          _project_id?: string
          _start_date: string
        }
        Returns: Json
      }
      get_invite_by_token_v2: { Args: { _token: string }; Returns: Json }
      get_my_hourly_rate: { Args: Record<PropertyKey, never>; Returns: number }
      get_my_notifications: {
        Args: { _limit?: number; _offset?: number }
        Returns: {
          action_url: string
          body: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          is_read: boolean
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }[]
      }
      get_org_features: {
        Args: { p_org_id: string }
        Returns: {
          enabled: boolean
          feature_key: string
          limit_value: number
          source: string
        }[]
      }
      get_platform_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["platform_role"]
      }
      get_project_access_level: {
        Args: { _project_id: string; _user_id: string }
        Returns: string
      }
      get_project_lead_pms: {
        Args: { _project_id: string }
        Returns: {
          email: string
          full_name: string
          job_title: string
          organization_id: string
          organization_name: string
          phone: string
          user_id: string
        }[]
      }
      get_project_period_summary: {
        Args: { _end_date: string; _project_id: string; _start_date: string }
        Returns: Json
      }
      get_project_relationships: {
        Args: { _project_id: string }
        Returns: {
          downstream_org_code: string
          downstream_org_name: string
          downstream_role: Database["public"]["Enums"]["org_type"]
          id: string
          material_responsibility: string
          po_requires_upstream_approval: boolean
          relationship_type: string
          upstream_org_code: string
          upstream_org_name: string
          upstream_role: Database["public"]["Enums"]["org_type"]
        }[]
      }
      get_unread_count: { Args: Record<PropertyKey, never>; Returns: number }
      get_user_org_id: { Args: { _user_id: string }; Returns: string }
      get_user_role_in_org: {
        Args: { _org_id: string; _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_wo_billing_status: {
        Args: {
          p_co_ids: string[]
          p_direction?: string
          p_exclude_invoice_id?: string
          p_org_id: string
          p_project_id: string
        }
        Returns: {
          billed: number
          co_id: string
          draft: number
          entry_ids: string[]
          legacy_billed: number
          legacy_fully_billed: boolean
        }[]
      }
      has_co_v4_flag: {
        Args: { _flag: string; _org_id: string }
        Returns: boolean
      }
      has_project_access: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invite_org_to_project:
        | {
            Args: { _org_code: string; _project_id: string; _role: string }
            Returns: string
          }
        | {
            Args: {
              _material_responsibility?: string
              _org_code: string
              _po_requires_approval?: boolean
              _project_id: string
              _role: string
            }
            Returns: string
          }
      invite_org_to_project_by_id: {
        Args: {
          _material_responsibility?: string
          _org_id: string
          _po_requires_approval?: boolean
          _project_id: string
          _role: string
        }
        Returns: string
      }
      invoice_payment_reminders_due: {
        Args: {
          _confirm_days?: number
          _max_reminders?: number
          _now?: string
          _payer_days?: number
          _repeat_days?: number
        }
        Returns: {
          invoice_id: string
          kind: string
          other_org: string
          recipient_org: string
          reminders_sent: number
          waiting_since: string
        }[]
      }
      is_field_reviewer_pair: {
        Args: { _crew: string; _project: string; _reviewer: string }
        Returns: boolean
      }
      is_gc_or_tc_pm: { Args: { _user_id: string }; Returns: boolean }
      is_gc_pm: { Args: { _user_id: string }; Returns: boolean }
      is_invited_org_admin: { Args: { _project_id: string }; Returns: boolean }
      is_org_admin: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      is_platform_staff: { Args: { _user_id: string }; Returns: boolean }
      is_platform_user: { Args: { _user_id: string }; Returns: boolean }
      is_pm_role: { Args: { _user_id: string }; Returns: boolean }
      is_project_participant: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_supplier_for_purchase_order: {
        Args: { _po_id: string; _user_id?: string }
        Returns: boolean
      }
      is_supplier_raised_po: { Args: { _po_id: string }; Returns: boolean }
      link_field_item_conversion: {
        Args: { p_co_id?: string; p_item_id: string; p_po_id?: string }
        Returns: undefined
      }
      list_billable_change_orders: {
        Args: {
          p_exclude_invoice_id?: string
          p_from_org_id: string
          p_project_id: string
        }
        Returns: {
          already_billed: number
          billed: number
          co_id: string
          co_number: string
          contract_id: string
          contract_sum: number
          description: string
          draft: number
          from_org_name: string
          grand_total: number
          remaining: number
          title: string
          to_org_id: string
          to_org_name: string
          to_role: string
        }[]
      }
      list_field_report_request_history: {
        Args: Record<PropertyKey, never>
        Returns: {
          direction: string
          id: string
          org_name: string
          outcome: string
          project_name: string
          recipients: number
          sent_at: string
          step: string
          target_org_name: string
        }[]
      }
      list_field_report_request_rules: {
        Args: Record<PropertyKey, never>
        Returns: {
          asked_today_at: string
          days: number[]
          direction: string
          enabled: boolean
          followup_time: string
          id: string
          org_id: string
          org_name: string
          project_id: string
          project_name: string
          received_today: boolean
          recipient_name: string
          recipient_user_id: string
          request_kind: string
          send_time: string
          set_by_name: string
          skip_if_submitted: boolean
          target_org_id: string
          target_org_name: string
          texts_ready: boolean
          via_email: boolean
          via_text: boolean
        }[]
      }
      list_project_co_scopes: {
        Args: { _project_id: string }
        Returns: {
          co_number: string
          document_type: string
          id: string
          title: string
        }[]
      }
      log_support_action: {
        Args: {
          p_action_summary?: string
          p_action_type?: string
          p_after_snapshot?: Json
          p_before_snapshot?: Json
          p_reason?: string
          p_target_org_id?: string
          p_target_org_name?: string
          p_target_project_id?: string
          p_target_project_name?: string
          p_target_user_email?: string
          p_target_user_id?: string
        }
        Returns: string
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_notification_read: {
        Args: { _notification_id: string }
        Returns: undefined
      }
      next_invoice_sequence: {
        Args: { p_prefix: string; p_project_id: string }
        Returns: number
      }
      normalize_phone: { Args: { phone: string }; Returns: string }
      notify_estimate_decision: {
        Args: { _approved: boolean; _estimate_id: string; _reason?: string }
        Returns: number
      }
      org_shares_project_with_user: {
        Args: { _org_id: string }
        Returns: boolean
      }
      practice_partner_approve_order: {
        Args: { _co_id: string }
        Returns: Json
      }
      project_buyer_setup_complete: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      projects_visible_via_org: { Args: { p_user: string }; Returns: string[] }
      proposal_parties: {
        Args: { _org_id: string; _project_id: string }
        Returns: Json
      }
      recalc_po_totals: { Args: { _po_id: string }; Returns: undefined }
      recalc_sov_item_billing: {
        Args: { _sov_item_id: string }
        Returns: undefined
      }
      recalc_supplier_estimate_total: {
        Args: { _estimate_id: string }
        Returns: undefined
      }
      recent_catalog_items: {
        Args: {
          p_days?: number
          p_limit?: number
          p_project_id?: string
          p_supplier_id: string
        }
        Returns: {
          category: string
          description: string
          dimension: string
          id: string
          last_ordered: string
          length: string
          name: string
          secondary_category: string
          supplier_sku: string
          times_ordered: number
          uom_default: string
        }[]
      }
      record_crew_job_draw: {
        Args: {
          p_amount: number
          p_date: string
          p_percent: number
          p_task_id: string
        }
        Returns: string
      }
      record_crew_job_draw_once: {
        Args: {
          p_amount: number
          p_date: string
          p_percent: number
          p_request_id: string
          p_task_id: string
        }
        Returns: string
      }
      record_invoice_payment_sent: {
        Args: {
          _invoice_id: string
          _method?: string
          _note?: string
          _reference?: string
          _sent_on: string
        }
        Returns: undefined
      }
      record_sms_consent: {
        Args: {
          _consented: boolean
          _disclosure_text: string
          _disclosure_version: string
          _full_name: string
          _phone: string
          _source_page: string
          _user_agent?: string
        }
        Returns: string
      }
      register_phone_push_device: {
        Args: { _app_version?: string; _platform: string; _token: string }
        Returns: string
      }
      reject_join_request: { Args: { _request_id: string }; Returns: undefined }
      reject_tm_period: {
        Args: { notes?: string; period_id: string }
        Returns: undefined
      }
      remove_org_member: {
        Args: { _target_role_id: string }
        Returns: undefined
      }
      report_nte_usage: {
        Args: { _co_id: string; _used: number }
        Returns: number
      }
      request_fc_change_order_input: {
        Args: { _co_id: string; _fc_org_id: string }
        Returns: {
          accepted_at: string | null
          co_id: string
          collaborator_type: string
          completed_at: string | null
          completed_by_user_id: string | null
          created_at: string
          id: string
          invited_by_user_id: string | null
          organization_id: string
          rejected_at: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "change_order_collaborators"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_field_report: {
        Args: { _org_id: string; _project_id: string }
        Returns: number
      }
      resend_project_invite: {
        Args: { _project_id: string; _team_member_id: string }
        Returns: undefined
      }
      reset_project_setup: {
        Args: { p_project_id: string }
        Returns: undefined
      }
      resolve_co_material_pricing_owner: {
        Args: { _actor_org_id: string; _co_id: string }
        Returns: string
      }
      resolve_supplier_po_buyer_org: {
        Args: { _project_id: string; _supplier_org_id: string }
        Returns: string
      }
      return_crew_change_order_for_fix: {
        Args: { _co_id: string; _note: string }
        Returns: undefined
      }
      review_co_line_items: {
        Args: { _co_id: string; _decisions: Json }
        Returns: undefined
      }
      review_fc_labor_entry: {
        Args: { _decision: string; _entry_id: string; _note?: string }
        Returns: {
          actual_cost_note: string | null
          base_hourly_rate: number | null
          base_lump_sum: number | null
          co_id: string
          co_line_item_id: string
          created_at: string | null
          crew_pricing_derived: boolean
          crew_rejection_note: string | null
          crew_review_status: string | null
          crew_reviewed_at: string | null
          crew_reviewed_by_user_id: string | null
          crew_size: number | null
          days: number | null
          description: string | null
          entered_by_role: string
          entry_date: string
          gc_approved: boolean
          gc_approved_at: string | null
          hourly_rate: number | null
          hours: number | null
          hours_per_day: number | null
          id: string
          is_actual_cost: boolean
          line_total: number | null
          lump_sum: number | null
          markup_percent: number
          org_id: string
          pricing_mode: string
          source_fc_entry_ids: string[] | null
        }
        SetofOptions: {
          from: "*"
          to: "co_labor_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      run_integrity_audit: { Args: { _source?: string }; Returns: string }
      save_field_report_request_rule: {
        Args: {
          _days: number[]
          _enabled: boolean
          _followup_time: string
          _id: string
          _project_id: string
          _recipient_user_id: string
          _request_kind: string
          _send_time: string
          _skip_if_submitted: boolean
          _target_org_id: string
          _via_email: boolean
          _via_text: boolean
        }
        Returns: string
      }
      save_picker_order: {
        Args: { _existing_co_id: string; _orders: Json; _project_id: string }
        Returns: Json
      }
      save_po_line_pricing: {
        Args: { _lines: Json; _po_id: string }
        Returns: number
      }
      search_catalog: {
        Args: {
          category_filter?: string
          search_query: string
          supplier_filter?: string
        }
        Returns: {
          category: Database["public"]["Enums"]["catalog_category"]
          description: string
          id: string
          rank: number
          search_keywords: string[]
          size_or_spec: string
          supplier_id: string
          supplier_sku: string
          uom_default: string
        }[]
      }
      search_catalog_v2: {
        Args: {
          category_filter?: string
          manufacturer_filter?: string
          max_results?: number
          search_query?: string
          secondary_category_filter?: string
        }
        Returns: {
          bundle_qty: number
          bundle_type: string
          category: string
          color: string
          description: string
          dimension: string
          id: string
          length: string
          manufacturer: string
          name: string
          rank: number
          secondary_category: string
          size_or_spec: string
          supplier_sku: string
          thickness: string
          uom_default: string
          wood_species: string
        }[]
      }
      search_catalog_v3: {
        Args: {
          p_category?: string
          p_limit?: number
          p_query?: string
          p_secondary?: string
          p_supplier_id?: string
        }
        Returns: {
          bundle_qty: number
          bundle_type: string
          category: string
          color: string
          description: string
          dimension: string
          id: string
          length: string
          manufacturer: string
          name: string
          score: number
          secondary_category: string
          supplier_id: string
          supplier_sku: string
          thickness: string
          uom_default: string
          wood_species: string
        }[]
      }
      search_existing_team_targets: {
        Args: { _limit?: number; _project_id?: string; _query: string }
        Returns: {
          city_state: string
          contact_email: string
          contact_name: string
          contact_user_id: string
          org_id: string
          org_name: string
          org_trade: string
          org_type: string
          result_type: string
        }[]
      }
      search_invite_targets: {
        Args: { _limit?: number; _query: string }
        Returns: {
          city_state: string
          display_name: string
          email: string
          id: string
          org_type: Database["public"]["Enums"]["org_type"]
          organization_name: string
          result_type: string
        }[]
      }
      search_organizations_for_join:
        | {
            Args: { _limit?: number; _query: string }
            Returns: {
              admin_name: string
              city: string
              id: string
              name: string
              org_type: Database["public"]["Enums"]["org_type"]
              state: string
              trade: string
            }[]
          }
        | {
            Args: {
              _limit?: number
              _query?: string
              _state?: string
              _trade?: string
            }
            Returns: {
              admin_name: string
              allow_join_requests: boolean
              org_address: Json
              org_id: string
              org_name: string
              org_trade: string
              org_type: string
            }[]
          }
      send_field_report_reminders: {
        Args: { _force?: boolean }
        Returns: number
      }
      send_field_report_request_rules: {
        Args: { _at?: string }
        Returns: number
      }
      send_fixed_work_completion_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      send_invoice_payment_reminders: {
        Args: {
          _confirm_days?: number
          _max_reminders?: number
          _payer_days?: number
          _repeat_days?: number
        }
        Returns: number
      }
      send_nudge: {
        Args: { _entity_id: string; _entity_type: string }
        Returns: undefined
      }
      send_work_order_assignment_notification: {
        Args: {
          _change_order_id: string
          _recipient_org_id: string
          _work_order_title: string
        }
        Returns: undefined
      }
      set_co_item_completion: {
        Args: { _completed: boolean; _completed_on?: string; _item_id: string }
        Returns: string
      }
      set_co_item_labor_pricing_method: {
        Args: { _item_id: string; _method: string; _org_id: string }
        Returns: undefined
      }
      set_co_nte_ceiling: {
        Args: { _ceiling: number; _co_id: string }
        Returns: number
      }
      set_co_procurement_responsibility: {
        Args: { _co_id: string; _kind: string; _responsible: string }
        Returns: undefined
      }
      set_co_work_dates: {
        Args: { _co_id: string; _finish: string; _start: string }
        Returns: undefined
      }
      set_co_work_progress: {
        Args: { _co_id: string; _completed_on?: string; _status: string }
        Returns: undefined
      }
      set_crew_change_order_internal: {
        Args: { _co_id: string; _internal: boolean }
        Returns: {
          ai_intake_id: string | null
          approved_amount: number | null
          approved_at: string | null
          architect_approval_status: string
          architect_approval_token: string | null
          architect_approved_at: string | null
          architect_approver_email: string | null
          architect_approver_name: string | null
          architect_rejection_note: string | null
          architect_signed_record_path: string | null
          assembly_state: string | null
          assigned_to_org_id: string | null
          blocked_by_rfi_id: string | null
          closed_for_pricing_at: string | null
          co_equipment_responsible_override: string | null
          co_material_responsible_override: string | null
          co_number: string | null
          combined_at: string | null
          combined_co_id: string | null
          completed_at: string | null
          completion_acknowledged_at: string | null
          contracted_at: string | null
          created_at: string | null
          created_by_role: string
          created_by_user_id: string | null
          crew_approved_at: string | null
          crew_approved_by_user_id: string | null
          document_type: string
          draft_shared_with_next: boolean
          entry_source: Database["public"]["Enums"]["co_entry_source"]
          equipment_needed: boolean
          equipment_responsible: string | null
          equipment_tax: number | null
          estimated_finish_date: string | null
          fc_input_needed: boolean
          fc_pricing_submitted_at: string | null
          gc_budget: number | null
          gc_owner_markup_percent: number | null
          id: string
          kept_internal: boolean
          labor_tax: number | null
          labor_taxable_snapshot: boolean | null
          location_tag: string | null
          materials_needed: boolean
          materials_on_site: boolean
          materials_responsible: string | null
          materials_tax: number | null
          not_passed_reason: string | null
          nte_alert_cap: number | null
          nte_alert_level: number | null
          nte_cap: number | null
          nte_increase_approved: boolean | null
          nte_increase_requested: number | null
          org_id: string
          originating_org_id: string | null
          owner_approval_status: string
          owner_approval_token: string | null
          owner_approved_at: string | null
          owner_approver_email: string | null
          owner_approver_name: string | null
          owner_rejection_note: string | null
          owner_signed_record_path: string | null
          parent_co_id: string | null
          passed_to_owner: boolean | null
          pricing_type: string
          problem_summary: string | null
          problem_voice_url: string | null
          project_id: string
          reason: string | null
          reason_note: string | null
          rejected_at: string | null
          rejection_note: string | null
          retainage_amount: number | null
          retainage_released: boolean
          retainage_released_at: string | null
          shared_at: string | null
          status: string
          submitted_at: string | null
          tax_rate_snapshot: number | null
          tc_snapshot_hourly_rate: number | null
          tc_snapshot_markup_percent: number | null
          tc_submitted_price: number | null
          title: string | null
          total_tax: number | null
          trigger_code: string | null
          updated_at: string | null
          use_fc_pricing_base: boolean | null
          withdrawn_at: string | null
          withdrawn_reason: string | null
          work_completed_on: string | null
          work_progress_checked_at: string | null
          work_reminder_sent_at: string | null
          work_start_date: string | null
          work_started_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "change_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_crew_pricing_base: {
        Args: { _co_id: string; _enabled: boolean; _org_id: string }
        Returns: undefined
      }
      set_field_report_request_rule_enabled: {
        Args: { _enabled: boolean; _id: string }
        Returns: undefined
      }
      set_member_project_scope: {
        Args: { _scope: string; _target_role_id: string }
        Returns: undefined
      }
      set_own_change_order_internal: {
        Args: { _co_id: string; _internal: boolean }
        Returns: undefined
      }
      set_project_lead_pm: {
        Args: { _org_id: string; _project_id: string; _user_id: string }
        Returns: undefined
      }
      set_project_member_access: {
        Args: { _active: boolean; _project_id: string; _user_id: string }
        Returns: undefined
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      sms_opt_in_prompt_state: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      storage_first_folder_uuid: { Args: { _name: string }; Returns: string }
      submit_co_correction: {
        Args: { _co_id: string; _from_org_id: string }
        Returns: undefined
      }
      submit_co_price_revision: {
        Args: { _co_id: string }
        Returns: {
          co_id: string
          decided_at: string | null
          decided_by: string | null
          from_org_id: string
          id: string
          previous_price: number
          proposed_price: number
          proposed_total: number
          scope_snapshot: NonNullable<Json>
          status: string
          submitted_at: string
          submitted_by: string
          to_org_id: string
        }
        SetofOptions: {
          from: "*"
          to: "co_price_revisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_field_report: { Args: { p_report_id: string }; Returns: undefined }
      suggest_orgs_by_email_domain: {
        Args: { _email: string }
        Returns: {
          allow_join_requests: boolean
          member_count: number
          org_id: string
          org_name: string
          org_type: string
        }[]
      }
      transfer_admin: { Args: { _target_role_id: string }; Returns: undefined }
      unregister_phone_push_device: {
        Args: { _token: string }
        Returns: undefined
      }
      update_co_description: {
        Args: {
          _co_id: string
          _description: string
          _line_item_id: string
          _request_review: boolean
          _title: string
        }
        Returns: undefined
      }
      update_member_job_title: {
        Args: { _job_title: string; _target_user_id: string }
        Returns: undefined
      }
      update_member_permissions: {
        Args: {
          _can_approve_invoices?: boolean
          _can_create_pos?: boolean
          _can_create_work_orders?: boolean
          _can_manage_team?: boolean
          _can_submit_time?: boolean
          _can_view_financials?: boolean
          _target_role_id: string
        }
        Returns: undefined
      }
      update_sov_billing_totals: {
        Args: { p_project_id: string }
        Returns: undefined
      }
      update_sov_line_percentages: {
        Args: {
          p_contract_value: number
          p_retainage_pct: number
          p_updates: Json
        }
        Returns: undefined
      }
      user_has_active_projects: { Args: { _user_id: string }; Returns: boolean }
      user_has_read_notification: {
        Args: { _notification_id: string; _user_id: string }
        Returns: boolean
      }
      user_in_org: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      user_is_gc_in_org: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      user_is_project_participant: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      user_is_work_item_participant: {
        Args: { _user_id: string; _work_item_id: string }
        Returns: boolean
      }
      validate_sov_percent_total: {
        Args: { p_sov_id: string }
        Returns: boolean
      }
      verify_notification_trigger_secret: {
        Args: { _candidate: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "GC_PM" | "TC_PM" | "FS" | "SUPPLIER" | "FC_PM"
      catalog_category:
        | "Dimensional"
        | "Engineered"
        | "Sheathing"
        | "Hardware"
        | "Fasteners"
        | "Other"
        | "Decking"
        | "Exterior"
        | "Interior"
        | "Roofing"
        | "Structural"
        | "Adhesives"
        | "Insulation"
        | "Concrete"
        | "FramingLumber"
        | "Drywall"
        | "FramingAccessories"
      co_entry_source: "picker_v3" | "ai_intake" | "guided_v4" | "field_pn"
      co_line_source:
        | "manual"
        | "picker_v3"
        | "ai_split"
        | "guided_v4"
        | "scenario_library"
      estimate_status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED"
      notification_type:
        | "PROJECT_INVITE"
        | "WORK_ITEM_INVITE"
        | "PO_SENT"
        | "CHANGE_SUBMITTED"
        | "CHANGE_APPROVED"
        | "CHANGE_REJECTED"
        | "PROJECT_ADDED"
        | "WORK_ORDER_ASSIGNED"
        | "INVOICE_SUBMITTED"
        | "INVOICE_APPROVED"
        | "INVOICE_REJECTED"
        | "RFI_SUBMITTED"
        | "RFI_ANSWERED"
        | "JOIN_REQUEST"
        | "NUDGE"
        | "NTE_REQUESTED"
        | "NTE_APPROVED"
        | "NTE_REJECTED"
        | "CO_SHARED"
        | "CO_RECALLED"
        | "CO_CLOSED_FOR_PRICING"
        | "CO_COMPLETED"
        | "CO_ACKNOWLEDGED"
        | "CO_SCOPE_ADDED"
        | "NTE_WARNING_80"
        | "NTE_BLOCKED_100"
        | "FC_PRICING_SUBMITTED"
        | "CO_WITHDRAWN"
        | "BACKCHARGE_CREATED"
        | "RETAINAGE_RELEASED"
        | "INVOICE_PAID"
        | "PO_APPROVED"
        | "ESTIMATE_SUBMITTED"
        | "ESTIMATE_APPROVED"
        | "PO_PENDING_APPROVAL"
        | "PO_RETURNED"
        | "ESTIMATE_PARSED"
        | "FIELD_REPORT_SUBMITTED"
        | "FIELD_ITEM_RELEASED"
        | "FIELD_ITEM_HELD"
        | "FIELD_ITEM_CONVERTED"
        | "FIELD_REPORT_REMINDER"
        | "CO_WORK_CHECKIN"
        | "NTE_WARNING_95"
        | "INVOICE_PAYMENT_SENT"
        | "INVOICE_PAYMENT_CORRECTED"
        | "INVOICE_PAYMENT_REMINDER"
        | "INVOICE_CONFIRM_REMINDER"
      order_status:
        | "DRAFT"
        | "SUBMITTED"
        | "APPROVED"
        | "FULFILLED"
        | "CANCELLED"
      org_type: "GC" | "TC" | "SUPPLIER" | "FC"
      pack_type: "LOOSE_MODIFIABLE" | "ENGINEERED_LOCKED"
      platform_role:
        | "NONE"
        | "PLATFORM_OWNER"
        | "PLATFORM_ADMIN"
        | "SUPPORT_AGENT"
      po_status:
        | "DRAFT"
        | "SENT"
        | "ACTIVE"
        | "PENDING_APPROVAL"
        | "SUBMITTED"
        | "PRICED"
        | "ORDERED"
        | "DELIVERED"
        | "FINALIZED"
        | "READY_FOR_DELIVERY"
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
    Enums: {
      app_role: ["GC_PM", "TC_PM", "FS", "SUPPLIER", "FC_PM"],
      catalog_category: [
        "Dimensional",
        "Engineered",
        "Sheathing",
        "Hardware",
        "Fasteners",
        "Other",
        "Decking",
        "Exterior",
        "Interior",
        "Roofing",
        "Structural",
        "Adhesives",
        "Insulation",
        "Concrete",
        "FramingLumber",
        "Drywall",
        "FramingAccessories",
      ],
      co_entry_source: ["picker_v3", "ai_intake", "guided_v4", "field_pn"],
      co_line_source: [
        "manual",
        "picker_v3",
        "ai_split",
        "guided_v4",
        "scenario_library",
      ],
      estimate_status: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"],
      notification_type: [
        "PROJECT_INVITE",
        "WORK_ITEM_INVITE",
        "PO_SENT",
        "CHANGE_SUBMITTED",
        "CHANGE_APPROVED",
        "CHANGE_REJECTED",
        "PROJECT_ADDED",
        "WORK_ORDER_ASSIGNED",
        "INVOICE_SUBMITTED",
        "INVOICE_APPROVED",
        "INVOICE_REJECTED",
        "RFI_SUBMITTED",
        "RFI_ANSWERED",
        "JOIN_REQUEST",
        "NUDGE",
        "NTE_REQUESTED",
        "NTE_APPROVED",
        "NTE_REJECTED",
        "CO_SHARED",
        "CO_RECALLED",
        "CO_CLOSED_FOR_PRICING",
        "CO_COMPLETED",
        "CO_ACKNOWLEDGED",
        "CO_SCOPE_ADDED",
        "NTE_WARNING_80",
        "NTE_BLOCKED_100",
        "FC_PRICING_SUBMITTED",
        "CO_WITHDRAWN",
        "BACKCHARGE_CREATED",
        "RETAINAGE_RELEASED",
        "INVOICE_PAID",
        "PO_APPROVED",
        "ESTIMATE_SUBMITTED",
        "ESTIMATE_APPROVED",
        "PO_PENDING_APPROVAL",
        "PO_RETURNED",
        "ESTIMATE_PARSED",
        "FIELD_REPORT_SUBMITTED",
        "FIELD_ITEM_RELEASED",
        "FIELD_ITEM_HELD",
        "FIELD_ITEM_CONVERTED",
        "FIELD_REPORT_REMINDER",
        "CO_WORK_CHECKIN",
        "NTE_WARNING_95",
        "INVOICE_PAYMENT_SENT",
        "INVOICE_PAYMENT_CORRECTED",
        "INVOICE_PAYMENT_REMINDER",
        "INVOICE_CONFIRM_REMINDER",
      ],
      order_status: [
        "DRAFT",
        "SUBMITTED",
        "APPROVED",
        "FULFILLED",
        "CANCELLED",
      ],
      org_type: ["GC", "TC", "SUPPLIER", "FC"],
      pack_type: ["LOOSE_MODIFIABLE", "ENGINEERED_LOCKED"],
      platform_role: [
        "NONE",
        "PLATFORM_OWNER",
        "PLATFORM_ADMIN",
        "SUPPORT_AGENT",
      ],
      po_status: [
        "DRAFT",
        "SENT",
        "ACTIVE",
        "PENDING_APPROVAL",
        "SUBMITTED",
        "PRICED",
        "ORDERED",
        "DELIVERED",
        "FINALIZED",
        "READY_FOR_DELIVERY",
      ],
    },
  },
} as const
