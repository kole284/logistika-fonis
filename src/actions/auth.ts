"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/paths";
import { LOGIN_PATH } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type SignInResult = { ok: false; error: string };

/**
 * One sign-in for every project: the accounts live in the shared FONIS
 * Supabase project. On success this redirects (to `next`), so it only ever
 * returns a failure. Who may see anything is public.member, checked by the
 * pages and by RLS.
 */
export async function signIn(
  email: string,
  password: string,
  next: string = "/",
): Promise<SignInResult> {
  const supabase = await createClient("shared");
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { ok: false, error: `Greška pri prijavljivanju: ${error.message}` };
  }
  redirect(safeNextPath(next));
}

/**
 * Google sign-in, for @fonis.rs accounts only: `hd` shows only those in
 * Google's account chooser, and the database's before-user-created hook
 * refuses any other. Google sends the user back to /auth/callback.
 */
export async function signInWithGoogle(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  const origin = await requestOrigin();

  const supabase = await createClient("shared");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { hd: "fonis.rs", prompt: "select_account" },
    },
  });

  if (error || !data.url) {
    console.error("Google prijava nije pokrenuta", error?.message);
    redirect(`${LOGIN_PATH}?error=greska`);
  }
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient("shared");
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(`Greška pri odjavljivanju: ${error.message}`);
  }
  redirect(LOGIN_PATH);
}

/** The site's own origin; server actions are POSTs, which carry Origin. */
async function requestOrigin() {
  const list = await headers();
  const origin = list.get("origin");
  if (origin) return origin;
  const host = list.get("x-forwarded-host") ?? list.get("host");
  const proto = list.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}
