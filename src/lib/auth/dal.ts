import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { isProjekat, type ProjekatSlug } from "@/lib/projekti";
import { LOGIN_PATH } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { accessFrom, canLead, canWork, canWorkAny, logistikaAccess, type Access, type LogistikaAccess } from "./roles";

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

  // Logistika roles in every project at once; on an error everyone is a viewer.
  const logistika = await createClient("logistika");
  const [{ data: roles, error: rolesError }, { data: isAdmin, error: adminError }] = await Promise.all([
    logistika.rpc("my_roles"),
    logistika.rpc("is_admin"),
  ]);
  if (rolesError) console.error("Greška pri učitavanju uloga logistike", rolesError.code);
  if (adminError) console.error("Greška pri proveri admina logistike", adminError.code);

  return { userId: user.id, email: user.email ?? "", access: accessFrom(myAccess, roles, isAdmin) };
});

/** For pages: signed in and a FONIS member, or off to the login page. */
export async function requireAccess(): Promise<{ userId: string; access: Access }> {
  const viewer = await getViewer();
  if (!viewer) redirect(LOGIN_PATH);
  if (!viewer.access) redirect(`${LOGIN_PATH}?error=nema_pristup`);
  return { userId: viewer.userId, access: viewer.access };
}

/** For a project's pages: the project from the URL (404 if unknown) and the role in it. */
export async function requireProjekat(slug: string): Promise<{
  userId: string;
  access: Access;
  projekat: ProjekatSlug;
  role: LogistikaAccess;
}> {
  if (!isProjekat(slug)) notFound();
  const { userId, access } = await requireAccess();
  return { userId, access, projekat: slug, role: logistikaAccess(access, slug) };
}

/**
 * For server actions, which must check on their own (a page check doesn't
 * cover them). Returns an error message, or null when allowed.
 */
export async function actionError(need: "work" | "lead", projekat: string): Promise<string | null> {
  if (!isProjekat(projekat)) return "nepoznat projekat";
  const viewer = await getViewer();
  if (!viewer) return "niste prijavljeni";
  if (!viewer.access) return "nalog nema pristup panelu";
  const role = logistikaAccess(viewer.access, projekat);
  const allowed = need === "work" ? canWork(role) : canLead(role);
  return allowed ? null : "nemate dozvolu za ovu radnju";
}

/** The caller's role in a project, for actions that also check what that role may do. */
export async function actionRole(projekat: string): Promise<LogistikaAccess | null> {
  const viewer = await getViewer();
  if (!viewer?.access || !isProjekat(projekat)) return null;
  return logistikaAccess(viewer.access, projekat);
}

/** Shared rooms and keys: anyone who works logistika on some project. */
export async function actionErrorAnyProject(): Promise<string | null> {
  const viewer = await getViewer();
  if (!viewer) return "niste prijavljeni";
  if (!viewer.access) return "nalog nema pristup panelu";
  if (canWorkAny(viewer.access)) return null;
  return "nemate dozvolu za ovu radnju";
}

/**
 * For actions any FONIS member may take for themselves (applying for
 * pomoćna logistika, their own equipment): their email and whether they
 * also work logistika on this project.
 */
export async function actionMember(projekat: string): Promise<{ email: string; work: boolean } | { error: string }> {
  if (!isProjekat(projekat)) return { error: "nepoznat projekat" };
  const viewer = await getViewer();
  if (!viewer) return { error: "niste prijavljeni" };
  if (!viewer.access) return { error: "nalog nema pristup panelu" };
  return { email: viewer.access.email.toLowerCase(), work: canWork(logistikaAccess(viewer.access, projekat)) };
}
