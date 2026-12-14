import type { Validated } from "@/lib/aktivnosti";

/** An application for "pomoćna logistika", instead of the Google form. */
export const PRIJAVA_STATUSI = ["nova", "prihvacena", "odbijena"] as const;
export type PrijavaStatus = (typeof PRIJAVA_STATUSI)[number];
export const PRIJAVA_LABELS: Record<PrijavaStatus, string> = { nova: "Čeka", prihvacena: "Prihvaćena", odbijena: "Odbijena" };
export const isPrijavaStatus = (v: unknown): v is PrijavaStatus =>
  typeof v === "string" && (PRIJAVA_STATUSI as readonly string[]).includes(v);

export interface Prijava {
  id: string;
  email: string;
  ime: string;
  telefon: string | null;
  napomena: string | null;
  status: PrijavaStatus;
  /** Shifts the person can work. */
  smene: string[];
}

export interface PrijavaInput {
  ime: string;
  telefon: string;
  napomena: string;
  smene: string[];
}

export function validatePrijava(input: PrijavaInput): Validated<{
  ime: string;
  telefon: string | null;
  napomena: string | null;
  smene: string[];
}> {
  const ime = input.ime.trim().replace(/\s+/g, " ");
  if (!ime) return { ok: false, error: "Unesi ime i prezime" };
  if (ime.length > 120) return { ok: false, error: "Ime je duže od 120 karaktera" };
  const telefon = input.telefon.trim();
  if (telefon && !/^\+?[0-9 /-]{6,32}$/.test(telefon)) return { ok: false, error: "Telefon nije ispravan" };
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };
  const smene = [...new Set(input.smene)];
  if (smene.length === 0) return { ok: false, error: "Izaberi bar jednu smenu" };
  return { ok: true, value: { ime, telefon: telefon || null, napomena: napomena || null, smene } };
}

/** "nikola.kostic@fonis.rs" → "Nikola Kostic", a first guess for the name field. */
export function imeIzMejla(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(" ");
}
