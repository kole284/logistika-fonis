/** FONIS Google Workspace domain: the only one allowed to sign in with Google. */
export const FONIS_DOMAIN = "fonis.rs";

/** A @fonis.rs address. */
export function isFonisEmail(value: string): boolean {
  return value.length <= 254 && /^[a-z0-9._%+-]+@fonis\.rs$/.test(value);
}
