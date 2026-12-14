export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Logistika uses the same Supabase project as the HR panel (FONIS).
 * Accounts and platform roles live in the shared `public` schema and are only
 * read from here. Logistika's own tables live in their own schema, which must
 * be added to Exposed schemas in the Data API settings.
 */
export const SHARED_SCHEMA = "public";
export const LOGISTIKA_SCHEMA = "public-logistika";

export type DbScope = "shared" | "logistika";

export const SCHEMAS = {
  shared: SHARED_SCHEMA,
  logistika: LOGISTIKA_SCHEMA,
} as const satisfies Record<DbScope, string>;

export const LOGIN_PATH = "/login";

/**
 * Each variable must be read as a literal `process.env.NAME`: Next.js only
 * inlines NEXT_PUBLIC_* values into the browser bundle for static references.
 * The key is the `sb_publishable_...` key; the legacy anon key is a fallback.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    const missing = [
      !url && "NEXT_PUBLIC_SUPABASE_URL",
      !anonKey && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ].filter(Boolean);
    throw new Error(`Nedostaje promenljiva okruženja: ${missing.join(", ")}`);
  }
  return { url, anonKey };
}
