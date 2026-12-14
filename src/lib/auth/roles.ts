/**
 * Who can do what in the logistika panel.
 *
 * Platform roles come from the shared `public.my_access()` (HR panel's
 * migration 014) and are only read here. Logistika roles (lead, member) are
 * per project and live in the panel's own schema (`"public-logistika".uloga`),
 * so nothing in the shared schema changes. Anyone signed in without a role
 * in a project is a viewer there: sees everything, changes nothing.
 * An admin of logistika ("public-logistika".admin) has every right in every
 * project, like a platform super admin, but only in this panel.
 */
export type PlatformRole = "super" | "hr" | "viewer";
export type LogistikaRoleName = "lead" | "member";
export type LogistikaAccess = "super" | "admin" | LogistikaRoleName | "viewer";

export const ROLE_LABELS: Record<LogistikaAccess, string> = {
  super: "Super admin",
  admin: "Admin logistike",
  lead: "Koordinator logistike",
  member: "Član logistike",
  viewer: "Viewer",
};

export interface Access {
  email: string;
  platformRole: PlatformRole;
  /** Admin of logistika: every right in every project. */
  admin: boolean;
  /** Logistika role per project slug; a project not listed: viewer. */
  uloge: Record<string, LogistikaRoleName>;
}

const isPlatformRole = (value: unknown): value is PlatformRole =>
  value === "super" || value === "hr" || value === "viewer";

export const isLogistikaRoleName = (value: unknown): value is LogistikaRoleName =>
  value === "lead" || value === "member";

/**
 * Builds access from the `public.my_access()` reply, `my_roles()`
 * ({ "fon-hakaton": "lead", ... }) and `is_admin()`; null when not a FONIS member.
 */
export function accessFrom(myAccess: unknown, myRoles: unknown, isAdmin: unknown = false): Access | null {
  if (!myAccess || typeof myAccess !== "object") return null;
  const row = myAccess as Record<string, unknown>;
  if (typeof row.email !== "string" || !isPlatformRole(row.platform_role)) return null;
  const uloge: Record<string, LogistikaRoleName> = {};
  if (myRoles && typeof myRoles === "object" && !Array.isArray(myRoles)) {
    for (const [projekat, role] of Object.entries(myRoles)) if (isLogistikaRoleName(role)) uloge[projekat] = role;
  }
  return { email: row.email, platformRole: row.platform_role, admin: isAdmin === true, uloge };
}

/** The user's access in one project. */
export function logistikaAccess(access: Access, projekat: string): LogistikaAccess {
  if (access.platformRole === "super") return "super";
  if (access.admin) return "admin";
  return access.uloge[projekat] ?? "viewer";
}

/** Planning work: activities, agenda, stock, shifts. */
export function canWork(role: LogistikaAccess): boolean {
  return role === "super" || role === "admin" || role === "lead" || role === "member";
}

/** Roles in the team, approving activities, assigning helpers to shifts. */
export function canLead(role: LogistikaAccess): boolean {
  return role === "super" || role === "admin" || role === "lead";
}

/** The role to show next to the user's email: their highest one in any project. */
export function mainRole(access: Access): LogistikaAccess {
  if (access.platformRole === "super") return "super";
  if (access.admin) return "admin";
  const roles = Object.values(access.uloge);
  return roles.includes("lead") ? "lead" : roles.includes("member") ? "member" : "viewer";
}

/** Shared rooms and keys: anyone who works logistika on some project. */
export function canWorkAny(access: Access): boolean {
  return access.platformRole === "super" || access.admin || Object.keys(access.uloge).length > 0;
}
