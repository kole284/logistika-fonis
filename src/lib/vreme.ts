import { belgradeToIso, isoToBelgrade } from "@/lib/agenda";
import type { Validated } from "@/lib/aktivnosti";

/** A time span typed in a form: a Belgrade day and "HH:mm" times. */
export interface RangeInput {
  datum: string;
  od: string;
  /** Empty: no end. Earlier than `od`: it ends the next day (night shift). */
  do: string;
}

export interface Range {
  /** ISO instants. */
  pocetak: string;
  kraj: string | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Form fields → ISO start and end. `endRequired` for shifts, which always end. */
export function parseRange(input: RangeInput, endRequired = false): Validated<Range> {
  if (!DATE.test(input.datum)) return { ok: false, error: "Izaberi datum" };
  if (!TIME.test(input.od)) return { ok: false, error: "Unesi vreme početka" };
  if (!input.do) {
    return endRequired ? { ok: false, error: "Unesi vreme kraja" } : { ok: true, value: { pocetak: belgradeToIso(input.datum, input.od), kraj: null } };
  }
  if (!TIME.test(input.do)) return { ok: false, error: "Vreme kraja nije ispravno" };
  if (input.do === input.od) return { ok: false, error: "Kraj mora biti posle početka" };
  const endDate = input.do < input.od ? nextDay(input.datum) : input.datum;
  return { ok: true, value: { pocetak: belgradeToIso(input.datum, input.od), kraj: belgradeToIso(endDate, input.do) } };
}

/** ISO start and end → form fields. */
export function toRangeInput(r: Range | null, datum: string): RangeInput {
  if (!r) return { datum, od: "", do: "" };
  const start = isoToBelgrade(r.pocetak);
  return { datum: start.date, od: start.time, do: r.kraj ? isoToBelgrade(r.kraj).time : "" };
}

export const hm = (iso: string) => isoToBelgrade(iso).time;

/** "07:45–08:20", or just the start. */
export function rangeLabel(r: Range): string {
  return r.kraj ? `${hm(r.pocetak)}–${hm(r.kraj)}` : hm(r.pocetak);
}

/** End used for overlaps: without one, a step takes 30 minutes. */
export function endMs(r: Range): number {
  return r.kraj ? Date.parse(r.kraj) : Date.parse(r.pocetak) + 30 * 60_000;
}

export function rangesOverlap(a: Range, b: Range): boolean {
  return Date.parse(a.pocetak) < endMs(b) && Date.parse(b.pocetak) < endMs(a);
}

export function isNow(r: Range, now: Date): boolean {
  const t = now.getTime();
  return Date.parse(r.pocetak) <= t && t < endMs(r);
}

/** Sorted by start, grouped by Belgrade day. */
export function byDay<T extends Range>(list: T[]): { date: string; items: T[] }[] {
  const days = new Map<string, T[]>();
  for (const x of [...list].sort((a, b) => Date.parse(a.pocetak) - Date.parse(b.pocetak))) {
    const { date } = isoToBelgrade(x.pocetak);
    days.set(date, [...(days.get(date) ?? []), x]);
  }
  return [...days].map(([date, items]) => ({ date, items }));
}

/** What is on now, and the next few that start later. */
export function sadaISledece<T extends Range>(list: T[], now: Date, koliko = 3): { sada: T[]; sledece: T[] } {
  const t = now.getTime();
  const sorted = [...list].sort((a, b) => Date.parse(a.pocetak) - Date.parse(b.pocetak));
  return {
    sada: sorted.filter((x) => isNow(x, now)),
    sledece: sorted.filter((x) => Date.parse(x.pocetak) > t).slice(0, koliko),
  };
}
