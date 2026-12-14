import type { Validated } from "@/lib/aktivnosti";

/** A product the project keeps in stock (juices, water, cups...). */
export interface Proizvod {
  id: string;
  naziv: string;
  /** Pieces in one pack (24 for juices). */
  pakovanje: number;
  stanje: number;
  idealno: number;
  /** max(idealno − stanje, 0), computed by the database. */
  poruciti: number;
  napomena: string | null;
  /** How much of the stock is at each location. */
  raspodela: { lokacijaId: string; kolicina: number }[];
}

/** Where stock is kept: AMF 4, pomoćna prostorija 1... Optionally a room from the map. */
export interface Lokacija {
  id: string;
  naziv: string;
  salaId: string | null;
}

export const MAX_KOLICINA = 1_000_000;

/**
 * A quantity as people count stock: "151", "4×24 + 55", "4x24+55", or packs of
 * this product: "4p + 55", "4 pak". Returns null when it isn't a whole
 * number from 0 to MAX_KOLICINA.
 */
export function parseKolicina(text: string, pakovanje: number): number | null {
  const s = text.toLowerCase().replace(/\s+/g, "");
  if (!s) return null;
  let total = 0;
  for (const term of s.split("+")) {
    let m: RegExpExecArray | null;
    if ((m = /^(\d{1,7})$/.exec(term))) total += Number(m[1]);
    else if ((m = /^(\d{1,7})[x×*](\d{1,7})$/.exec(term))) total += Number(m[1]) * Number(m[2]);
    else if ((m = /^(\d{1,7})(?:p|pak|pakovanj[ea]?|paketa?)$/.exec(term))) total += Number(m[1]) * pakovanje;
    else return null;
  }
  return Number.isSafeInteger(total) && total <= MAX_KOLICINA ? total : null;
}

/** "4 × 24 + 15" for 111 in packs of 24; just the number when packs are 1 or none are full. */
export function formatPaketi(kolicina: number, pakovanje: number): string {
  if (pakovanje <= 1 || kolicina < pakovanje) return String(kolicina);
  const paketa = Math.floor(kolicina / pakovanje);
  const ostatak = kolicina % pakovanje;
  return `${paketa} × ${pakovanje}${ostatak ? ` + ${ostatak}` : ""}`;
}

export function raspodeljeno(p: Pick<Proizvod, "raspodela">): number {
  return p.raspodela.reduce((sum, r) => sum + r.kolicina, 0);
}

/** Stock not placed at any location yet. */
export function slobodno(p: Pick<Proizvod, "stanje" | "raspodela">): number {
  return p.stanje - raspodeljeno(p);
}

/** The most stock that may go to one location: what's free plus what's there now. */
export function maxNaLokaciji(p: Pick<Proizvod, "stanje" | "raspodela">, lokacijaId: string): number {
  const tu = p.raspodela.find((r) => r.lokacijaId === lokacijaId)?.kolicina ?? 0;
  return slobodno(p) + tu;
}

export interface ProizvodInput {
  naziv: string;
  pakovanje: string;
  stanje: string;
  idealno: string;
  napomena: string;
}

const cleanNaziv = (s: string) => s.trim().replace(/\s+/g, " ");

function wholeNumber(text: string, min: number, max: number): number | null {
  const t = text.trim();
  if (!/^\d{1,7}$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

/** Same limits as the `proizvod` table. Stanje and idealno accept "4×24 + 55". */
export function validateProizvod(input: ProizvodInput): Validated<{
  naziv: string;
  pakovanje: number;
  stanje: number;
  idealno: number;
  napomena: string | null;
}> {
  const naziv = cleanNaziv(input.naziv);
  if (!naziv) return { ok: false, error: "Unesi naziv proizvoda" };
  if (naziv.length > 120) return { ok: false, error: "Naziv je duži od 120 karaktera" };
  const pakovanje = input.pakovanje.trim() ? wholeNumber(input.pakovanje, 1, 10_000) : 1;
  if (pakovanje === null) return { ok: false, error: "Pakovanje mora biti ceo broj od 1 do 10000" };
  const stanje = input.stanje.trim() ? parseKolicina(input.stanje, pakovanje) : 0;
  if (stanje === null) return { ok: false, error: "Stanje nije ispravno (npr. 151 ili 6×24 + 7)" };
  const idealno = input.idealno.trim() ? parseKolicina(input.idealno, pakovanje) : 0;
  if (idealno === null) return { ok: false, error: "Idealno nije ispravno (npr. 255 ili 10×24 + 15)" };
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };
  return { ok: true, value: { naziv, pakovanje, stanje, idealno, napomena: napomena || null } };
}

export function validateLokacija(input: { naziv: string; salaId: string }): Validated<{ naziv: string; sala_id: string | null }> {
  const naziv = cleanNaziv(input.naziv);
  if (!naziv) return { ok: false, error: "Unesi naziv lokacije" };
  if (naziv.length > 80) return { ok: false, error: "Naziv je duži od 80 karaktera" };
  return { ok: true, value: { naziv, sala_id: input.salaId || null } };
}
