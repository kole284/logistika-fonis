/**
 * Who can do what in the logistika panel.
 *
 * Platform roles come from the shared `public.my_access()` (HR panel's
 * migration 014) and are only read here. Logistika roles (lead, member) are
 * per project and live in the panel's own schema (`"public-logistika".uloga`),
 * so nothing in the shared schema changes. Anyone signed in without a role
 * in a project is a viewer there: sees everything, changes nothing.
 */
export type PlatformRole = "super" | "hr" | "viewer";
export type LogistikaRoleName = "lead" | "member";
export type LogistikaAccess = "super" | LogistikaRoleName | "viewer";

export const ROLE_LABELS: Record<LogistikaAccess, string> = {
  super: "Super admin",
  lead: "Koordinator logistike",
  member: "Član logistike",
  viewer: "Viewer",
};

export interface Access {
  email: string;
  platformRole: PlatformRole;
  /** Logistika role per project slug; a project not listed: viewer. */
  uloge: Record<string, LogistikaRoleName>;
}

const isPlatformRole = (value: unknown): value is PlatformRole =>
  value === "super" || value === "hr" || value === "viewer";

export const isLogistikaRoleName = (value: unknown): value is LogistikaRoleName =>
  value === "lead" || value === "member";

/**
 * Builds access from the `public.my_access()` reply and `my_roles()`
 * ({ "fon-hakaton": "lead", ... }); null when not a FONIS member.
 */
export function accessFrom(myAccess: unknown, myRoles: unknown): Access | null {
  if (!myAccess || typeof myAccess !== "object") return null;
  const row = myAccess as Record<string, unknown>;
  if (typeof row.email !== "string" || !isPlatformRole(row.platform_role)) return null;
  const uloge: Record<string, LogistikaRoleName> = {};
  if (myRoles && typeof myRoles === "object" && !Array.isArray(myRoles)) {
    for (const [projekat, role] of Object.entries(myRoles)) if (isLogistikaRoleName(role)) uloge[projekat] = role;
  }
  return { email: row.email, platformRole: row.platform_role, uloge };
}

/** The user's access in one project. */
export function logistikaAccess(access: Access, projekat: string): LogistikaAccess {
  if (access.platformRole === "super") return "super";
  return access.uloge[projekat] ?? "viewer";
}

/** Planning work: activities, agenda, stock, shifts. */
export function canWork(role: LogistikaAccess): boolean {
  return role === "super" || role === "lead" || role === "member";
}

/** Roles in the team, approving activities, assigning helpers to shifts. */
export function canLead(role: LogistikaAccess): boolean {
  return role === "super" || role === "lead";
}
