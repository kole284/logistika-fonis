import type { LogistikaAccess } from "@/lib/auth/roles";
import { canLead, canWork } from "@/lib/auth/roles";

/** Statuses in order, as in the Deadline table. */
export const STATUSI = ["ceka_se", "dodeljeno", "poslato_na_proveru", "odobreno"] as const;
export type Status = (typeof STATUSI)[number];

export const STATUS_LABELS: Record<Status, string> = {
  ceka_se: "Čeka se",
  dodeljeno: "Dodeljeno",
  poslato_na_proveru: "Poslato na proveru",
  odobreno: "Odobreno",
};

/** Teams logistika works with (the "radi se sa ..." notes). */
export const TIMOVI = ["koordinator", "hr", "cr", "pr", "it", "dizajn", "community"] as const;
export type Tim = (typeof TIMOVI)[number];

export const TIM_LABELS: Record<Tim, string> = {
  koordinator: "Koordinator projekta",
  hr: "HR",
  cr: "CR",
  pr: "PR",
  it: "IT",
  dizajn: "Dizajn",
  community: "Community",
};

export const isStatus = (value: unknown): value is Status =>
  typeof value === "string" && (STATUSI as readonly string[]).includes(value);

export const isTim = (value: unknown): value is Tim =>
  typeof value === "string" && (TIMOVI as readonly string[]).includes(value);

export interface Clan {
  id: string;
  ime: string;
  email: string | null;
  telefon: string | null;
  pomocna: boolean;
}

export interface Aktivnost {
  id: string;
  naziv: string;
  opis: string | null;
  /** YYYY-MM-DD, or null when there is no deadline yet. */
  rok: string | null;
  status: Status;
  ceoTim: boolean;
  saradnja: Tim[];
  napomena: string | null;
  zaduzeni: string[];
}

/**
 * Who may move an activity from `from` to `to`. Only a coordinator (or super
 * admin) approves, and only they may take an approved activity back.
 */
export function canSetStatus(role: LogistikaAccess, from: Status, to: Status): boolean {
  if (!canWork(role)) return false;
  if (from === to) return true;
  if (to === "odobreno" || from === "odobreno") return canLead(role);
  return true;
}

/** Statuses offered in the picker for this role and current status. */
export function statusOptions(role: LogistikaAccess, current: Status): Status[] {
  return STATUSI.filter((s) => canSetStatus(role, current, s));
}

/** Today's date in Belgrade as YYYY-MM-DD (deadlines are calendar days there). */
export function todayInBelgrade(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Belgrade",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Past its deadline and not approved yet. */
export function isLate(a: Pick<Aktivnost, "rok" | "status">, today: string): boolean {
  return a.rok !== null && a.rok < today && a.status !== "odobreno";
}

/** Deadline within the next `days` days (today included), not approved. */
export function isDueSoon(a: Pick<Aktivnost, "rok" | "status">, today: string, days = 3): boolean {
  if (a.rok === null || a.status === "odobreno" || a.rok < today) return false;
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + days);
  return a.rok <= limit.toISOString().slice(0, 10);
}

/** Assigned to this member, or to the whole team. */
export function isMine(a: Pick<Aktivnost, "zaduzeni" | "ceoTim">, clanId: string | null): boolean {
  return a.ceoTim || (clanId !== null && a.zaduzeni.includes(clanId));
}

export type Filter = "sve" | "moje" | "kasni" | Status;

export function filterAktivnosti(
  list: Aktivnost[],
  filter: Filter,
  { today, clanId, query = "" }: { today: string; clanId: string | null; query?: string },
): Aktivnost[] {
  const q = query.trim().toLowerCase();
  return list.filter((a) => {
    if (q && !a.naziv.toLowerCase().includes(q)) return false;
    if (filter === "sve") return true;
    if (filter === "moje") return isMine(a, clanId);
    if (filter === "kasni") return isLate(a, today);
    return a.status === filter;
  });
}

/** Open work first by deadline (no deadline last), approved at the end. */
export function sortAktivnosti(list: Aktivnost[]): Aktivnost[] {
  return [...list].sort((a, b) => {
    const doneA = a.status === "odobreno" ? 1 : 0;
    const doneB = b.status === "odobreno" ? 1 : 0;
    if (doneA !== doneB) return doneA - doneB;
    if (a.rok !== b.rok) {
      if (a.rok === null) return 1;
      if (b.rok === null) return -1;
      return a.rok < b.rok ? -1 : 1;
    }
    return a.naziv.localeCompare(b.naziv, "sr");
  });
}

export interface AktivnostInput {
  naziv: string;
  opis: string;
  rok: string;
  status: Status;
  ceoTim: boolean;
  saradnja: Tim[];
  napomena: string;
  zaduzeni: string[];
}

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

/** Same limits as the table's CHECK constraints, so errors are readable. */
export function validateAktivnost(input: AktivnostInput): Validated<{
  naziv: string;
  opis: string | null;
  rok: string | null;
  status: Status;
  ceo_tim: boolean;
  saradnja: Tim[];
  napomena: string | null;
  zaduzeni: string[];
}> {
  const naziv = input.naziv.trim();
  if (!naziv) return { ok: false, error: "Unesi naziv aktivnosti" };
  if (naziv.length > 200) return { ok: false, error: "Naziv je duži od 200 karaktera" };
  const opis = input.opis.trim();
  if (opis.length > 5000) return { ok: false, error: "Opis je duži od 5000 karaktera" };
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };
  const rok = input.rok.trim();
  if (rok && !/^\d{4}-\d{2}-\d{2}$/.test(rok)) return { ok: false, error: "Rok nije ispravan datum" };
  if (!isStatus(input.status)) return { ok: false, error: "Nepoznat status" };
  if (!input.saradnja.every(isTim)) return { ok: false, error: "Nepoznat tim u saradnji" };

  return {
    ok: true,
    value: {
      naziv,
      opis: opis || null,
      rok: rok || null,
      status: input.status,
      ceo_tim: input.ceoTim,
      saradnja: [...new Set(input.saradnja)],
      napomena: napomena || null,
      zaduzeni: [...new Set(input.zaduzeni)],
    },
  };
}
