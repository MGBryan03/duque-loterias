export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          actor_id: string | null;
          created_at: string;
          draw_id: string | null;
          event_type: string;
          id: number;
          ip: string | null;
          payload: Json;
          terminal_id: string | null;
          ticket_id: string | null;
          user_agent: string | null;
        };
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          draw_id?: string | null;
          event_type: string;
          id?: number;
          ip?: string | null;
          payload?: Json;
          terminal_id?: string | null;
          ticket_id?: string | null;
          user_agent?: string | null;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          draw_id?: string | null;
          event_type?: string;
          id?: number;
          ip?: string | null;
          payload?: Json;
          terminal_id?: string | null;
          ticket_id?: string | null;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      draws: {
        Row: {
          close_at: string;
          code: string;
          created_at: string;
          draw_at: string;
          drawn_at: string | null;
          id: string;
          locked_at: string | null;
          lottery_type_id: string;
          result: Json | null;
          result_hash: string | null;
          start_at: string;
          status: Database["public"]["Enums"]["draw_status"];
          tickets_hash: string | null;
          updated_at: string;
        };
        Insert: {
          close_at: string;
          code: string;
          created_at?: string;
          draw_at: string;
          drawn_at?: string | null;
          id?: string;
          locked_at?: string | null;
          lottery_type_id: string;
          result?: Json | null;
          result_hash?: string | null;
          start_at: string;
          status?: Database["public"]["Enums"]["draw_status"];
          tickets_hash?: string | null;
          updated_at?: string;
        };
        Update: {
          close_at?: string;
          code?: string;
          created_at?: string;
          draw_at?: string;
          drawn_at?: string | null;
          id?: string;
          locked_at?: string | null;
          lottery_type_id?: string;
          result?: Json | null;
          result_hash?: string | null;
          start_at?: string;
          status?: Database["public"]["Enums"]["draw_status"];
          tickets_hash?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "draws_lottery_type_id_fkey";
            columns: ["lottery_type_id"];
            isOneToOne: false;
            referencedRelation: "lottery_types";
            referencedColumns: ["id"];
          },
        ];
      };
      lottery_types: {
        Row: {
          active: boolean;
          code: string;
          config: Json;
          created_at: string;
          engine: string;
          id: string;
          legally_authorized: boolean;
          max_amount: number;
          min_amount: number;
          name: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          code: string;
          config?: Json;
          created_at?: string;
          engine: string;
          id?: string;
          legally_authorized?: boolean;
          max_amount?: number;
          min_amount?: number;
          name: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          config?: Json;
          created_at?: string;
          engine?: string;
          id?: string;
          legally_authorized?: boolean;
          max_amount?: number;
          min_amount?: number;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          email: string | null;
          id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          email?: string | null;
          id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          email?: string | null;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      retailers: {
        Row: {
          created_at: string;
          document: string | null;
          id: string;
          name: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          document?: string | null;
          id?: string;
          name: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          document?: string | null;
          id?: string;
          name?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      system_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Relationships: [];
      };
      banca_cambistas: {
        Row: {
          id: string;
          usuario: string;
          nome_completo: string;
          status: string;
          senha_texto: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          usuario: string;
          nome_completo: string;
          status?: string;
          senha_texto: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          usuario?: string;
          nome_completo?: string;
          status?: string;
          senha_texto?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      terminal_heartbeats: {
        Row: {
          app_version: string | null;
          created_at: string;
          id: number;
          latency_ms: number | null;
          printer_status: string | null;
          terminal_id: string;
        };
        Insert: {
          app_version?: string | null;
          created_at?: string;
          id?: number;
          latency_ms?: number | null;
          printer_status?: string | null;
          terminal_id: string;
        };
        Update: {
          app_version?: string | null;
          created_at?: string;
          id?: number;
          latency_ms?: number | null;
          printer_status?: string | null;
          terminal_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "terminal_heartbeats_terminal_id_fkey";
            columns: ["terminal_id"];
            isOneToOne: false;
            referencedRelation: "terminals";
            referencedColumns: ["id"];
          },
        ];
      };
      terminals: {
        Row: {
          app_version: string | null;
          code: string;
          created_at: string;
          device_id: string | null;
          firmware_version: string | null;
          id: string;
          last_sale_at: string | null;
          last_seen_at: string | null;
          latency_ms: number | null;
          name: string;
          printer_status: string;
          retailer_id: string;
          sdk_code: string;
          status: Database["public"]["Enums"]["terminal_status"];
          updated_at: string;
        };
        Insert: {
          app_version?: string | null;
          code: string;
          created_at?: string;
          device_id?: string | null;
          firmware_version?: string | null;
          id?: string;
          last_sale_at?: string | null;
          last_seen_at?: string | null;
          latency_ms?: number | null;
          name: string;
          printer_status?: string;
          retailer_id: string;
          sdk_code?: string;
          status?: Database["public"]["Enums"]["terminal_status"];
          updated_at?: string;
        };
        Update: {
          app_version?: string | null;
          code?: string;
          created_at?: string;
          device_id?: string | null;
          firmware_version?: string | null;
          id?: string;
          last_sale_at?: string | null;
          last_seen_at?: string | null;
          latency_ms?: number | null;
          name?: string;
          printer_status?: string;
          retailer_id?: string;
          sdk_code?: string;
          status?: Database["public"]["Enums"]["terminal_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "terminals_retailer_id_fkey";
            columns: ["retailer_id"];
            isOneToOne: false;
            referencedRelation: "retailers";
            referencedColumns: ["id"];
          },
        ];
      };
      tickets: {
        Row: {
          amount: number;
          bet_data: Json;
          client_request_id: string;
          created_at: string;
          currency: string;
          draw_id: string;
          id: string;
          issued_at: string;
          metadata: Json;
          operator_id: string | null;
          retailer_id: string | null;
          security_hash: string;
          status: Database["public"]["Enums"]["ticket_status"];
          terminal_id: string | null;
          ticket_number: string;
          verification_code: string;
          cambista_id: string | null;
          commission_amount: number | null;
          net_amount: number | null;
          dados_aposta: Json | null;
          prize_won: number | null;
        };
        Insert: {
          amount: number;
          bet_data: Json;
          client_request_id: string;
          created_at?: string;
          currency?: string;
          draw_id: string;
          id?: string;
          issued_at?: string;
          metadata?: Json;
          operator_id?: string | null;
          retailer_id?: string | null;
          security_hash: string;
          status?: Database["public"]["Enums"]["ticket_status"];
          terminal_id?: string | null;
          ticket_number: string;
          verification_code: string;
          cambista_id?: string | null;
          commission_amount?: number | null;
          net_amount?: number | null;
          dados_aposta?: Json | null;
          prize_won?: number | null;
        };
        Update: {
          amount?: number;
          bet_data?: Json;
          client_request_id?: string;
          created_at?: string;
          currency?: string;
          draw_id?: string;
          id?: string;
          issued_at?: string;
          metadata?: Json;
          operator_id?: string | null;
          retailer_id?: string | null;
          security_hash?: string;
          status?: Database["public"]["Enums"]["ticket_status"];
          terminal_id?: string | null;
          ticket_number?: string;
          verification_code?: string;
          cambista_id?: string | null;
          commission_amount?: number | null;
          net_amount?: number | null;
          dados_aposta?: Json | null;
          prize_won?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "tickets_draw_id_fkey";
            columns: ["draw_id"];
            isOneToOne: false;
            referencedRelation: "draws";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_retailer_id_fkey";
            columns: ["retailer_id"];
            isOneToOne: false;
            referencedRelation: "retailers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_terminal_id_fkey";
            columns: ["terminal_id"];
            isOneToOne: false;
            referencedRelation: "terminals";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      auto_close_draws: { Args: never; Returns: number };
      create_draw: {
        Args: {
          _close_at: string;
          _code: string;
          _draw_at: string;
          _lottery_type_id: string;
          _start_at: string;
        };
        Returns: {
          close_at: string;
          code: string;
          created_at: string;
          draw_at: string;
          drawn_at: string | null;
          id: string;
          locked_at: string | null;
          lottery_type_id: string;
          result: Json | null;
          result_hash: string | null;
          start_at: string;
          status: Database["public"]["Enums"]["draw_status"];
          tickets_hash: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "draws";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_ticket: {
        Args: {
          _amount: number;
          _bet_data: Json;
          _client_request_id: string;
          _draw_id: string;
          _terminal_id: string;
        };
        Returns: {
          amount: number;
          bet_data: Json;
          client_request_id: string;
          created_at: string;
          currency: string;
          draw_id: string;
          id: string;
          issued_at: string;
          metadata: Json;
          operator_id: string | null;
          retailer_id: string | null;
          security_hash: string;
          status: Database["public"]["Enums"]["ticket_status"];
          terminal_id: string | null;
          ticket_number: string;
          verification_code: string;
        };
        SetofOptions: {
          from: "*";
          to: "tickets";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_ticket_v2: {
        Args: {
          _amount: number;
          _bet_data: Json;
          _cambista_usuario: string;
          _client_request_id: string;
          _draw_id: string;
          _terminal_id: string;
        };
        Returns: Json;
      };
      execute_draw: {
        Args: { _draw_id: string };
        Returns: {
          close_at: string;
          code: string;
          created_at: string;
          draw_at: string;
          drawn_at: string | null;
          id: string;
          locked_at: string | null;
          lottery_type_id: string;
          result: Json | null;
          result_hash: string | null;
          start_at: string;
          status: Database["public"]["Enums"]["draw_status"];
          tickets_hash: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "draws";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin: { Args: { _user_id: string }; Returns: boolean };
      is_staff: { Args: { _user_id: string }; Returns: boolean };
      is_sole_admin_user: { Args: { _user_id: string }; Returns: boolean };
      set_sole_admin_email: { Args: { _email: string }; Returns: string };
      lock_draw: {
        Args: { _draw_id: string };
        Returns: {
          close_at: string;
          code: string;
          created_at: string;
          draw_at: string;
          drawn_at: string | null;
          id: string;
          locked_at: string | null;
          lottery_type_id: string;
          result: Json | null;
          result_hash: string | null;
          start_at: string;
          status: Database["public"]["Enums"]["draw_status"];
          tickets_hash: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "draws";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      secure_rand_int: { Args: { _bound: number }; Returns: number };
      set_printer_sdk: {
        Args: { _sdk_code: string; _terminal_id: string };
        Returns: {
          app_version: string | null;
          code: string;
          created_at: string;
          device_id: string | null;
          firmware_version: string | null;
          id: string;
          last_sale_at: string | null;
          last_seen_at: string | null;
          latency_ms: number | null;
          name: string;
          printer_status: string;
          retailer_id: string;
          sdk_code: string;
          status: Database["public"]["Enums"]["terminal_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "terminals";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_terminal_status: {
        Args: {
          _status: Database["public"]["Enums"]["terminal_status"];
          _terminal_id: string;
        };
        Returns: {
          app_version: string | null;
          code: string;
          created_at: string;
          device_id: string | null;
          firmware_version: string | null;
          id: string;
          last_sale_at: string | null;
          last_seen_at: string | null;
          latency_ms: number | null;
          name: string;
          printer_status: string;
          retailer_id: string;
          sdk_code: string;
          status: Database["public"]["Enums"]["terminal_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "terminals";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sha256_hex: { Args: { _input: string }; Returns: string };
      terminal_heartbeat: {
        Args: {
          _app_version: string;
          _latency_ms: number;
          _printer_status: string;
          _terminal_id: string;
        };
        Returns: {
          app_version: string | null;
          code: string;
          created_at: string;
          device_id: string | null;
          firmware_version: string | null;
          id: string;
          last_sale_at: string | null;
          last_seen_at: string | null;
          latency_ms: number | null;
          name: string;
          printer_status: string;
          retailer_id: string;
          sdk_code: string;
          status: Database["public"]["Enums"]["terminal_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "terminals";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      validate_bet: {
        Args: {
          _amount: number;
          _bet: Json;
          _lottery: Database["public"]["Tables"]["lottery_types"]["Row"];
        };
        Returns: undefined;
      };
      verify_ticket: {
        Args: { _verification_code: string };
        Returns: {
          amount: number;
          draw_code: string;
          draw_status: Database["public"]["Enums"]["draw_status"];
          issued_at: string;
          lottery: string;
          result: Json;
          security_hash: string;
          status: Database["public"]["Enums"]["ticket_status"];
          ticket_number: string;
        }[];
      };
    };
    Enums: {
      app_role: "SUPER_ADMIN" | "ADMIN" | "OPERATOR" | "RETAILER" | "AUDITOR" | "USER";
      draw_status: "OPEN" | "CLOSING" | "CLOSED" | "DRAWING" | "DRAWN" | "CANCELLED";
      terminal_status: "ONLINE" | "OFFLINE" | "DEGRADED" | "BLOCKED";
      ticket_status: "ISSUED" | "CANCELLED" | "WINNER" | "LOSER";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;
export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["SUPER_ADMIN", "ADMIN", "OPERATOR", "RETAILER", "AUDITOR", "USER"],
      draw_status: ["OPEN", "CLOSING", "CLOSED", "DRAWING", "DRAWN", "CANCELLED"],
      terminal_status: ["ONLINE", "OFFLINE", "DEGRADED", "BLOCKED"],
      ticket_status: ["ISSUED", "CANCELLED", "WINNER", "LOSER"],
    },
  },
} as const;

// === CÓDIGO DA MAQUININHA GENÉRICA (SUPORTE INTEGRADO DE HARDWARE) ===

export interface TerminalConfig {
  id_maquina?: string;
  modelo_nome: string;
  serial_maquina: string;
  sdk_identificador: string;
  chave_ativacao: string;
  status_banca: "ATIVO" | "BLOQUEADO";
}

export interface BilheteBichoPrint {
  bilhete_id: string;
  concurso_id: string;
  data_hora: string;
  modalidade: string;
  palpite_numeros: string;
  valor_jogado: number;
  hash_autenticacao: string;
}
