/**
 * Who can do what in the logistika panel.
 *
 * Platform roles come from the shared `public.my_access()` (HR panel's
 * migration 014) and are only read here. The logistika role (lead, member)
 * lives in the panel's own schema (`"public-logistika".uloga`), so nothing in
 * the shared schema changes. Anyone signed in without a logistika role is a
 * viewer: sees everything, applies for helper shifts and lends equipment.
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
  logistika: LogistikaRoleName | null;
}

const isPlatformRole = (value: unknown): value is PlatformRole =>
  value === "super" || value === "hr" || value === "viewer";

export const isLogistikaRoleName = (value: unknown): value is LogistikaRoleName =>
  value === "lead" || value === "member";

/** Builds access from the `public.my_access()` reply and the logistika role; null when not a member. */
export function accessFrom(myAccess: unknown, logistikaRole: unknown): Access | null {
  if (!myAccess || typeof myAccess !== "object") return null;
  const row = myAccess as Record<string, unknown>;
  if (typeof row.email !== "string" || !isPlatformRole(row.platform_role)) return null;
  return {
    email: row.email,
    platformRole: row.platform_role,
    logistika: isLogistikaRoleName(logistikaRole) ? logistikaRole : null,
  };
}

export function logistikaAccess(access: Access): LogistikaAccess {
  if (access.platformRole === "super") return "super";
  return access.logistika ?? "viewer";
}

/** Planning work: activities, agenda, stock, shifts. */
export function canWork(role: LogistikaAccess): boolean {
  return role === "super" || role === "lead" || role === "member";
}

/** Roles in the team, approving activities, assigning helpers to shifts. */
export function canLead(role: LogistikaAccess): boolean {
  return role === "super" || role === "lead";
}
