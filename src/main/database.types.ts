/** Supabase schema types (generated from the DeskPaws project; keep in sync with migrations). */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: { PostgrestVersion: '17.1' };
  public: {
    Tables: {
      backups: {
        Row: { app_version: string; data: NonNullable<Json>; updated_at: string; user_id: string };
        Insert: {
          app_version?: string;
          data: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          app_version?: string;
          data?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      gallery_packs: {
        Row: {
          author: string;
          created_at: string;
          data: NonNullable<Json>;
          downloads: number;
          hidden: boolean;
          id: string;
          likes: number;
          name_en: string;
          name_tr: string;
          owner: string;
          pack_id: string;
        };
        Insert: {
          author?: string;
          created_at?: string;
          data: NonNullable<Json>;
          downloads?: number;
          hidden?: boolean;
          id?: string;
          name_en: string;
          name_tr: string;
          owner?: string;
          pack_id: string;
        };
        Update: {
          author?: string;
          data?: NonNullable<Json>;
          name_en?: string;
          name_tr?: string;
        };
        Relationships: [];
      };
      gallery_reports: {
        Row: { pack: string; user_id: string; reason: string; created_at: string };
        Insert: { pack: string; user_id?: string; reason: string; created_at?: string };
        Update: { reason?: string };
        Relationships: [];
      };
      gallery_likes: {
        Row: { pack: string; user_id: string; created_at: string };
        Insert: { pack: string; user_id?: string; created_at?: string };
        Update: { pack?: string };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      count_download: { Args: { pack: string }; Returns: undefined };
      delete_my_account: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
