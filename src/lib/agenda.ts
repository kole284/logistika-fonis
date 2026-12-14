import type { Validated } from "@/lib/aktivnosti";
import type { Sala } from "@/lib/sale";

const TZ = "Europe/Belgrade";

export interface AgendaStavka {
  id: string;
  naziv: string;
  /** ISO timestamp. */
  pocetak: string;
  kraj: string | null;
  napomena: string | null;
  sale: string[];
}

/** Minutes east of UTC that Belgrade is at this instant (60 in winter, 120 in summer). */
function belgradeOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** "2026-12-12" + "10:00" in Belgrade → ISO instant. */
export function belgradeToIso(date: string, time: string): string {
  const guess = new Date(`${date}T${time}:00Z`);
  const offset = belgradeOffsetMinutes(new Date(guess.getTime() - 60 * 60000));
  const result = new Date(guess.getTime() - offset * 60000);
  // Around a DST switch the first guess can be off by an hour: correct once.
  const check = belgradeOffsetMinutes(result);
  return new Date(guess.getTime() - check * 60000).toISOString();
}

/** ISO instant → { date: "2026-12-12", time: "10:00" } in Belgrade. */
export function isoToBelgrade(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return { date, time };
}

const DANI = ["nedelja", "ponedeljak", "utorak", "sreda", "četvrtak", "petak", "subota"];

/** "subota, 12.12." */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = DANI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${d}.${m}.`;
}

/** End used for overlaps: without one, an item takes 30 minutes. */
export function effectiveEnd(s: Pick<AgendaStavka, "pocetak" | "kraj">): number {
  return s.kraj ? Date.parse(s.kraj) : Date.parse(s.pocetak) + 30 * 60000;
}

export interface Conflict {
  salaId: string;
  a: string;
  b: string;
}

/**
 * Pairs of items that use the same room at overlapping times. Meals and
 * consultations that share a room on purpose still show, as a warning.
 */
export function roomConflicts(stavke: AgendaStavka[]): Conflict[] {
  const out: Conflict[] = [];
  const sorted = [...stavke].sort((x, y) => Date.parse(x.pocetak) - Date.parse(y.pocetak));
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (Date.parse(b.pocetak) >= effectiveEnd(a)) continue;
      for (const salaId of a.sale) if (b.sale.includes(salaId)) out.push({ salaId, a: a.id, b: b.id });
    }
  }
  return out;
}

/** Items whose time falls outside when logistika has the room. */
export function outsideRoomWindow(s: AgendaStavka, sale: Map<string, Sala>): Sala[] {
  const start = Date.parse(s.pocetak);
  const end = effectiveEnd(s);
  return s.sale
    .map((id) => sale.get(id))
    .filter((sala): sala is Sala => !!sala)
    .filter(
      (sala) =>
        (sala.koristiSeOd !== null && start < Date.parse(sala.koristiSeOd)) ||
        (sala.koristiSeDo !== null && end > Date.parse(sala.koristiSeDo)),
    );
}

/** Items grouped by Belgrade day, each day sorted by start. */
export function groupByDay(stavke: AgendaStavka[]): { date: string; stavke: AgendaStavka[] }[] {
  const days = new Map<string, AgendaStavka[]>();
  for (const s of [...stavke].sort((x, y) => Date.parse(x.pocetak) - Date.parse(y.pocetak))) {
    const { date } = isoToBelgrade(s.pocetak);
    days.set(date, [...(days.get(date) ?? []), s]);
  }
  return [...days].map(([date, list]) => ({ date, stavke: list }));
}

/** Happening now, or the next one to start. */
export function nowAndNext(stavke: AgendaStavka[], now: Date): { now: AgendaStavka[]; next: AgendaStavka | null } {
  const t = now.getTime();
  const sorted = [...stavke].sort((x, y) => Date.parse(x.pocetak) - Date.parse(y.pocetak));
  return {
    now: sorted.filter((s) => Date.parse(s.pocetak) <= t && t < effectiveEnd(s)),
    next: sorted.find((s) => Date.parse(s.pocetak) > t) ?? null,
  };
}

export interface StavkaInput {
  naziv: string;
  datum: string;
  pocetak: string;
  /** Empty: no end. Earlier than the start: it ends the next day (night shift). */
  kraj: string;
  napomena: string;
  sale: string[];
}

export function validateStavka(input: StavkaInput): Validated<{
  naziv: string;
  pocetak: string;
  kraj: string | null;
  napomena: string | null;
  sale: string[];
}> {
  const naziv = input.naziv.trim();
  if (!naziv) return { ok: false, error: "Unesi naziv" };
  if (naziv.length > 200) return { ok: false, error: "Naziv je duži od 200 karaktera" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.datum)) return { ok: false, error: "Izaberi datum" };
  if (!/^\d{2}:\d{2}$/.test(input.pocetak)) return { ok: false, error: "Unesi vreme početka" };
  if (input.kraj && !/^\d{2}:\d{2}$/.test(input.kraj)) return { ok: false, error: "Vreme kraja nije ispravno" };
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };

  const pocetak = belgradeToIso(input.datum, input.pocetak);
  let kraj: string | null = null;
  if (input.kraj) {
    if (input.kraj === input.pocetak) return { ok: false, error: "Kraj mora biti posle početka" };
    let endDate = input.datum;
    if (input.kraj < input.pocetak) {
      const next = new Date(`${input.datum}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      endDate = next.toISOString().slice(0, 10);
    }
    kraj = belgradeToIso(endDate, input.kraj);
  }
  return { ok: true, value: { naziv, pocetak, kraj, napomena: napomena || null, sale: [...new Set(input.sale)] } };
}
