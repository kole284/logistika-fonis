import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, LOGIN_PATH } from "./config";

/**
 * Refreshes the Supabase session cookie and sends anyone without a session to
 * /login (remembering where they were going). Roles are not checked here: the
 * pages and server actions do that through src/lib/auth/dal.ts. The login
 * page itself decides what a signed-in visitor sees (they may have a session
 * but no access).
 */
export async function updateSession(request: NextRequest) {
  // When Supabase doesn't accept the redirect URL it sends the Google sign-in
  // to the Site URL (/?code=… or /?error=…); hand it on to the callback.
  const { searchParams } = request.nextUrl;
  if (request.nextUrl.pathname === "/" && (searchParams.has("code") || searchParams.has("error"))) {
    const callback = request.nextUrl.clone();
    callback.pathname = "/auth/callback";
    return NextResponse.redirect(callback);
  }

  let response = NextResponse.next({ request });
  // One Supabase project (FONIS) holds the accounts, as for the HR panel.
  const { url, anonKey } = getSupabaseConfig();

  const supabase = createServerClient(
    url,
    anonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getUser() validates the token with Supabase; getSession() would not.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  if (!user && pathname !== LOGIN_PATH) {
    const target = request.nextUrl.clone();
    target.pathname = LOGIN_PATH;
    target.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    const redirect = NextResponse.redirect(target);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }
  return response;
}
