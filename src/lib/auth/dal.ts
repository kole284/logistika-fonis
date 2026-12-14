import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { LOGIN_PATH } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { accessFrom, canLead, canWork, logistikaAccess, type Access, type LogistikaAccess } from "./roles";

export interface Viewer {
  userId: string;
  email: string;
  /** null: signed in, but not a member of the FONIS platform. */
  access: Access | null;
}

/**
 * The signed-in user and their roles, once per request. Only reads: the
 * proxy checks that a session exists, pages and server actions check roles
 * here, and the database checks them again (RLS).
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const shared = await createClient("shared");
  const {
    data: { user },
  } = await shared.auth.getUser();
  if (!user) return null;

  const { data: myAccess, error } = await shared.rpc("my_access");
  if (error) console.error("Greška pri učitavanju prava pristupa", error.code);

  // Until the logistika schema exists this fails, and everyone is a viewer.
  const logistika = await createClient("logistika");
  const { data: role } = await logistika.rpc("my_role");

  return { userId: user.id, email: user.email ?? "", access: accessFrom(myAccess, role) };
});

/** For pages: signed in and a FONIS member, or off to the login page. */
export async function requireAccess(): Promise<{
  userId: string;
  access: Access;
  role: LogistikaAccess;
}> {
  const viewer = await getViewer();
  if (!viewer) redirect(LOGIN_PATH);
  if (!viewer.access) redirect(`${LOGIN_PATH}?error=nema_pristup`);
  return { userId: viewer.userId, access: viewer.access, role: logistikaAccess(viewer.access) };
}

/**
 * For server actions, which must check on their own (a page check doesn't
 * cover them). Returns an error message, or null when allowed.
 */
export async function actionError(need: "work" | "lead"): Promise<string | null> {
  const viewer = await getViewer();
  if (!viewer) return "niste prijavljeni";
  if (!viewer.access) return "nalog nema pristup panelu";
  const role = logistikaAccess(viewer.access);
  const allowed = need === "work" ? canWork(role) : canLead(role);
  return allowed ? null : "nemate dozvolu za ovu radnju";
}
