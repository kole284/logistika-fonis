import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Every page needs a session, except the sign-in flow itself; static files
// don't run through here. /login does too, to keep the session cookie fresh.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|auth/callback|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
