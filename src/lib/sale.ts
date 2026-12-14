import { belgradeToIso } from "@/lib/agenda";
import type { Validated } from "@/lib/aktivnosti";

/** The floor grid every room is drawn on (matches migration 003). */
export const GRID_W = 48;
export const GRID_H = 30;

export const ZGRADE = ["nova", "stara"] as const;
export type Zgrada = (typeof ZGRADE)[number];
export const ZGRADA_LABELS: Record<Zgrada, string> = { nova: "Nova zgrada", stara: "Stara zgrada" };
export const isZgrada = (v: unknown): v is Zgrada => v === "nova" || v === "stara";

/**
 * Floors per building, in the order of the boards in the hall (matches
 * migration 005). Nova: garages P2 and P1 under the ground floor. Stara: the
 * levels between floors (nivo 1–3) are stored as 11–13.
 */
export const SPRATOVI: Record<Zgrada, readonly number[]> = {
  nova: [-2, -1, 0, 1, 2, 3, 4],
  stara: [-1, 0, 11, 12, 13, 1, 2, 3],
};

export function spratLabel(zgrada: Zgrada, sprat: number): string {
  if (sprat === 0) return "Prizemlje";
  if (zgrada === "nova" && sprat < 0) return `P${-sprat}`;
  if (zgrada === "stara" && sprat === -1) return "Nivo -1";
  if (zgrada === "stara" && sprat > 10) return `Nivo ${sprat - 10}`;
  return `${sprat}. sprat`;
}

/** Sort key of a floor: building first, then the board's order. */
function floorOrder(f: { zgrada: Zgrada; sprat: number }): number {
  const i = SPRATOVI[f.zgrada].indexOf(f.sprat);
  return ZGRADE.indexOf(f.zgrada) * 100 + (i === -1 ? 99 : i);
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A room at FON. The room and its place on the map are shared by all
 * projects; namena, period and napomena belong to the project being viewed.
 */
export interface Sala {
  id: string;
  naziv: string;
  namena: string | null;
  zgrada: Zgrada;
  sprat: number;
  kapacitet: number | null;
  /** ISO timestamps: when logistika has the room. */
  koristiSeOd: string | null;
  koristiSeDo: string | null;
  napomena: string | null;
  mapa: Rect | null;
  /** Member holding the key, null: at the porter's desk. Keys are shared by all projects. */
  kljucKod: string | null;
  /** Their name, also when they are on another project's team. */
  kljucIme: string | null;
}

/** A rectangle from two grid cells (any corner order), clamped to the grid. */
export function rectFromCells(a: { x: number; y: number }, b: { x: number; y: number }): Rect {
  const clampX = (v: number) => Math.min(Math.max(Math.floor(v), 0), GRID_W - 1);
  const clampY = (v: number) => Math.min(Math.max(Math.floor(v), 0), GRID_H - 1);
  const x1 = clampX(Math.min(a.x, b.x));
  const x2 = clampX(Math.max(a.x, b.x));
  const y1 = clampY(Math.min(a.y, b.y));
  const y2 = clampY(Math.max(a.y, b.y));
  return { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Rooms on the same floor whose drawn rectangle overlaps `rect`. */
export function overlappingRooms(sale: Sala[], rect: Rect, floor: { zgrada: Zgrada; sprat: number }, exceptId?: string): Sala[] {
  return sale.filter(
    (s) =>
      s.id !== exceptId &&
      s.mapa !== null &&
      s.zgrada === floor.zgrada &&
      s.sprat === floor.sprat &&
      rectsOverlap(s.mapa, rect),
  );
}

/** Floors that have at least one room, in building then floor order. */
export function floorsInUse(sale: Pick<Sala, "zgrada" | "sprat">[]): { zgrada: Zgrada; sprat: number }[] {
  const seen = new Map<string, { zgrada: Zgrada; sprat: number }>();
  for (const s of sale) seen.set(`${s.zgrada}:${s.sprat}`, { zgrada: s.zgrada, sprat: s.sprat });
  return [...seen.values()].sort((a, b) => floorOrder(a) - floorOrder(b));
}

export interface SalaInput {
  naziv: string;
  namena: string;
  zgrada: Zgrada;
  sprat: number;
  kapacitet: string;
  napomena: string;
  /** "YYYY-MM-DDTHH:mm" in Belgrade (datetime-local), or empty. */
  od: string;
  do: string;
}

const LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;
function localToIso(value: string): string | null | undefined {
  if (!value) return null;
  const m = LOCAL.exec(value);
  return m ? belgradeToIso(m[1], m[2]) : undefined;
}

export function validateSala(input: SalaInput): Validated<{
  naziv: string;
  namena: string | null;
  zgrada: Zgrada;
  sprat: number;
  kapacitet: number | null;
  napomena: string | null;
  koristi_se_od: string | null;
  koristi_se_do: string | null;
}> {
  const naziv = input.naziv.trim().replace(/\s+/g, " ");
  if (!naziv) return { ok: false, error: "Unesi naziv sale" };
  if (naziv.length > 80) return { ok: false, error: "Naziv je duži od 80 karaktera" };
  const namena = input.namena.trim();
  if (namena.length > 200) return { ok: false, error: "Namena je duža od 200 karaktera" };
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };
  if (!isZgrada(input.zgrada)) return { ok: false, error: "Nepoznata zgrada" };
  if (!SPRATOVI[input.zgrada].includes(input.sprat)) return { ok: false, error: "Ta zgrada nema taj sprat" };
  const kap = input.kapacitet.trim();
  const kapacitet = kap ? Number(kap) : null;
  if (kapacitet !== null && (!Number.isInteger(kapacitet) || kapacitet < 1 || kapacitet > 2000)) {
    return { ok: false, error: "Kapacitet mora biti ceo broj od 1 do 2000" };
  }
  const od = localToIso(input.od);
  const doIso = localToIso(input.do);
  if (od === undefined || doIso === undefined) return { ok: false, error: "Vreme korišćenja nije ispravno" };
  if (od && doIso && doIso <= od) return { ok: false, error: "Kraj korišćenja mora biti posle početka" };
  return {
    ok: true,
    value: {
      naziv,
      namena: namena || null,
      zgrada: input.zgrada,
      sprat: input.sprat,
      kapacitet,
      napomena: napomena || null,
      koristi_se_od: od,
      koristi_se_do: doIso,
    },
  };
}

export function isRect(r: unknown): r is Rect {
  if (!r || typeof r !== "object") return false;
  const { x, y, w, h } = r as Record<string, unknown>;
  return (
    [x, y, w, h].every((v) => Number.isInteger(v)) &&
    (x as number) >= 0 &&
    (y as number) >= 0 &&
    (w as number) >= 1 &&
    (h as number) >= 1 &&
    (x as number) + (w as number) <= GRID_W &&
    (y as number) + (h as number) <= GRID_H
  );
}

type Floor = { zgrada: Zgrada; sprat: number };

/** Tabs for the map: floors with rooms, plus the one being looked at. */
export function floorTabs(sale: Pick<Sala, "zgrada" | "sprat">[], current: Floor): Floor[] {
  return floorsInUse([...sale, current]);
}
