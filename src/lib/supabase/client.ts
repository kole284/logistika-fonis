import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig, SCHEMAS, type DbScope } from "./config";

/** A browser client for the logistika schema (realtime, client reads). */
export function createClient(scope: DbScope = "logistika") {
  const { url, anonKey } = getSupabaseConfig();
  return createBrowserClient(url, anonKey, { db: { schema: SCHEMAS[scope] } });
}
