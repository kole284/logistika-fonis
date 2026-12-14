import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/paths";
import { LOGIN_PATH } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { isFonisEmail } from "@/lib/sender";

/**
 * Google → Supabase → here with `?code=`. Exchanges the code for the session
 * cookie. When the before-user-created hook refused the account (not
 * @fonis.rs), Supabase sends `?error=` instead of a code.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const toLogin = (error: string) => {
    const login = new URL(LOGIN_PATH, origin);
    login.searchParams.set("error", error);
    if (next !== "/") login.searchParams.set("next", next);
    return NextResponse.redirect(login);
  };

  if (!code) {
    return toLogin(searchParams.get("error") ? "samo_fonis" : "greska");
  }

  const supabase = await createClient("shared");
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    console.error("Google prijava nije uspela", exchangeError.code);
    return toLogin("greska");
  }

  // Use Supabase's verified user, never OAuth query parameters or metadata
  // supplied by the browser, for the domain and confirmation checks.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) {
    console.error("Google korisnik nije potvrđen", userError.code);
    return toLogin("greska");
  }

  const email = user?.email?.trim().toLowerCase() ?? "";
  if (!user || !user.email_confirmed_at || !isFonisEmail(email)) {
    await supabase.auth.signOut();
    return toLogin("samo_fonis");
  }

  // A Google account that is not a member (removed from public.member).
  const { data: isMember } = await supabase.rpc("is_member");
  if (isMember !== true) {
    await supabase.auth.signOut();
    return toLogin("nema_pristup");
  }

  return NextResponse.redirect(new URL(next, origin));
}
