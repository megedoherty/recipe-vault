export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.1';
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      category: {
        Row: {
          id: number;
          name: string;
        };
        Insert: {
          id?: number;
          name: string;
        };
        Update: {
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      equipment: {
        Row: {
          id: number;
          name: string;
        };
        Insert: {
          id?: number;
          name: string;
        };
        Update: {
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      ingredient: {
        Row: {
          category: string;
          id: number;
          name: string;
          parent_id: number | null;
        };
        Insert: {
          category: string;
          id?: number;
          name: string;
          parent_id?: number | null;
        };
        Update: {
          category?: string;
          id?: number;
          name?: string;
          parent_id?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'ingredient_catalog_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'ingredient';
            referencedColumns: ['id'];
          },
        ];
      };
      meal_type: {
        Row: {
          id: number;
          name: string;
        };
        Insert: {
          id?: number;
          name: string;
        };
        Update: {
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      occasion: {
        Row: {
          id: number;
          name: string;
        };
        Insert: {
          id?: number;
          name: string;
        };
        Update: {
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      recipe: {
        Row: {
          bookmarked: boolean;
          category_id: number | null;
          created_at: string;
          id: string;
          image_url: string | null;
          ingredient_section_order: Json | null;
          instruction_section_order: Json | null;
          instructions: Json | null;
          made: boolean;
          meal_type_id: number | null;
          name: string;
          notes: string | null;
          occasion_id: number | null;
          rating: number | null;
          servings: number | null;
          source_url: string | null;
          storage: Json | null;
          updated_at: string | null;
          user_id: string | null;
        };
        Insert: {
          bookmarked?: boolean;
          category_id?: number | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          ingredient_section_order?: Json | null;
          instruction_section_order?: Json | null;
          instructions?: Json | null;
          made?: boolean;
          meal_type_id?: number | null;
          name: string;
          notes?: string | null;
          occasion_id?: number | null;
          rating?: number | null;
          servings?: number | null;
          source_url?: string | null;
          storage?: Json | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          bookmarked?: boolean;
          category_id?: number | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          ingredient_section_order?: Json | null;
          instruction_section_order?: Json | null;
          instructions?: Json | null;
          made?: boolean;
          meal_type_id?: number | null;
          name?: string;
          notes?: string | null;
          occasion_id?: number | null;
          rating?: number | null;
          servings?: number | null;
          source_url?: string | null;
          storage?: Json | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recipe_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'category';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recipe_meal_type_id_fkey';
            columns: ['meal_type_id'];
            isOneToOne: false;
            referencedRelation: 'meal_type';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recipe_ocassion_id_fkey';
            columns: ['occasion_id'];
            isOneToOne: false;
            referencedRelation: 'occasion';
            referencedColumns: ['id'];
          },
        ];
      };
      recipe_equipment: {
        Row: {
          equipment_id: number;
          id: number;
          recipe_id: string;
        };
        Insert: {
          equipment_id: number;
          id?: number;
          recipe_id: string;
        };
        Update: {
          equipment_id?: number;
          id?: number;
          recipe_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recipe_equipment_equipment_id_fkey';
            columns: ['equipment_id'];
            isOneToOne: false;
            referencedRelation: 'equipment';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recipe_equipment_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipe';
            referencedColumns: ['id'];
          },
        ];
      };
      recipe_ingredient: {
        Row: {
          id: string;
          ingredient_id: number | null;
          name: string;
          position: number;
          quantity: string | null;
          recipe_id: string | null;
          section: string | null;
        };
        Insert: {
          id?: string;
          ingredient_id?: number | null;
          name: string;
          position: number;
          quantity?: string | null;
          recipe_id?: string | null;
          section?: string | null;
        };
        Update: {
          id?: string;
          ingredient_id?: number | null;
          name?: string;
          position?: number;
          quantity?: string | null;
          recipe_id?: string | null;
          section?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'ingredien_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipe';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ingredient_ingredient_id_fkey';
            columns: ['ingredient_id'];
            isOneToOne: false;
            referencedRelation: 'ingredient';
            referencedColumns: ['id'];
          },
        ];
      };
      shopping_list_item: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          note: string | null;
          normalized_ingredient_id: number | null;
          purchased: boolean;
          quantity: string | null;
          recipe_id: string | null;
          recipe_name: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          note?: string | null;
          normalized_ingredient_id?: number | null;
          purchased?: boolean;
          quantity?: string | null;
          recipe_id?: string | null;
          recipe_name?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          note?: string | null;
          normalized_ingredient_id?: number | null;
          purchased?: boolean;
          quantity?: string | null;
          recipe_id?: string | null;
          recipe_name?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shopping_list_item_normalized_ingredient_id_fkey';
            columns: ['normalized_ingredient_id'];
            isOneToOne: false;
            referencedRelation: 'ingredient';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shopping_list_item_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipe';
            referencedColumns: ['id'];
          },
        ];
      };
      shopping_list_follow: {
        Row: {
          created_at: string;
          id: string;
          share_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          share_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          share_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shopping_list_follow_share_id_fkey';
            columns: ['share_id'];
            isOneToOne: false;
            referencedRelation: 'shopping_list_share';
            referencedColumns: ['id'];
          },
        ];
      };
      shopping_list_share: {
        Row: {
          created_at: string;
          id: string;
          owner_id: string;
          token: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          owner_id: string;
          token?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          owner_id?: string;
          token?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      can_modify_recipe: { Args: { recipe_id: string }; Returns: boolean };
      create_recipe: {
        Args: {
          p_equipment_ids: number[];
          p_ingredients: Json;
          p_recipe: Json;
        };
        Returns: string;
      };
      follow_shared_shopping_list: {
        Args: { p_token: string };
        Returns: boolean;
      };
      get_followed_shopping_lists: {
        Args: never;
        Returns: { created_at: string; token: string }[];
      };
      get_shared_shopping_list: { Args: { p_token: string }; Returns: Json };
      is_admin: { Args: never; Returns: boolean };
      unfollow_shared_shopping_list: {
        Args: { p_token: string };
        Returns: undefined;
      };
      update_recipe: {
        Args: {
          p_equipment_ids: number[];
          p_ingredients: Json;
          p_recipe: Json;
          p_recipe_id: string;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
