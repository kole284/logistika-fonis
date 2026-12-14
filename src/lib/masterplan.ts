import type { Validated } from "@/lib/aktivnosti";
import { parseRange, rangesOverlap, type Range, type RangeInput } from "@/lib/vreme";

/** One step of the day plan, like a row of the Masterplan sheet. */
export interface Korak extends Range {
  id: string;
  naziv: string;
  /** Who does it: "Logistika", "Pomoćna logistika", "HR"... */
  zaduzeni: string | null;
  /** People needed; null when not stated ("svi slobodni"). */
  brojLjudi: number | null;
  /** One per line. */
  podzadaci: string | null;
  salaId: string | null;
}

/** A shift: its head and the people on it (clan ids). */
export interface Smena extends Range {
  kraj: string;
  id: string;
  sefId: string | null;
  clanovi: string[];
  napomena: string | null;
}

/** Everyone on a shift, head included, without repeats. */
export function ljudiUSmeni(s: Pick<Smena, "sefId" | "clanovi">): string[] {
  return [...new Set([...(s.sefId ? [s.sefId] : []), ...s.clanovi])];
}

export interface Pokrivenost {
  /** People on shifts during the step. */
  ima: number;
  treba: number | null;
  /** Step needs more people than its shifts have. */
  fali: boolean;
  /** No shift during the step at all. */
  bezSmene: boolean;
}

/**
 * Coverage of a step: everyone on any shift that overlaps it counts as
 * available. "Masterplan traži 4 osobe, smena ima 2" → fali.
 */
export function pokrivenost(korak: Korak, smene: Smena[]): Pokrivenost {
  const tokom = smene.filter((s) => rangesOverlap(korak, s));
  const ljudi = new Set(tokom.flatMap(ljudiUSmeni));
  const ima = ljudi.size;
  return { ima, treba: korak.brojLjudi, fali: korak.brojLjudi !== null && ima < korak.brojLjudi, bezSmene: tokom.length === 0 };
}

/** Shift numbers as in the sheet: 1., 2., ... by start time. */
export function redniBrojevi(smene: Smena[]): Map<string, number> {
  const sorted = [...smene].sort((a, b) => Date.parse(a.pocetak) - Date.parse(b.pocetak));
  return new Map(sorted.map((s, i) => [s.id, i + 1]));
}

/** The shifts a member is on (as head or member). */
export function mojeSmene(smene: Smena[], clanId: string | null): Smena[] {
  if (!clanId) return [];
  return smene.filter((s) => ljudiUSmeni(s).includes(clanId));
}

/** Two shifts of the same person at the same time. */
export function duplaZaduzenja(smene: Smena[]): { clanId: string; a: Smena; b: Smena }[] {
  const out: { clanId: string; a: Smena; b: Smena }[] = [];
  const sorted = [...smene].sort((a, b) => Date.parse(a.pocetak) - Date.parse(b.pocetak));
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (!rangesOverlap(sorted[i], sorted[j])) continue;
      const b = new Set(ljudiUSmeni(sorted[j]));
      for (const clanId of ljudiUSmeni(sorted[i])) if (b.has(clanId)) out.push({ clanId, a: sorted[i], b: sorted[j] });
    }
  }
  return out;
}

export interface KorakInput extends RangeInput {
  naziv: string;
  zaduzeni: string;
  brojLjudi: string;
  podzadaci: string;
  salaId: string;
}

export function validateKorak(input: KorakInput): Validated<{
  pocetak: string;
  kraj: string | null;
  naziv: string;
  zaduzeni: string | null;
  broj_ljudi: number | null;
  podzadaci: string | null;
  sala_id: string | null;
}> {
  const naziv = input.naziv.trim().replace(/\s+/g, " ");
  if (!naziv) return { ok: false, error: "Unesi aktivnost" };
  if (naziv.length > 200) return { ok: false, error: "Naziv je duži od 200 karaktera" };
  const range = parseRange(input);
  if (!range.ok) return range;
  const zaduzeni = input.zaduzeni.trim();
  if (zaduzeni.length > 200) return { ok: false, error: "Zaduženi: najviše 200 karaktera" };
  const b = input.brojLjudi.trim();
  const brojLjudi = b ? Number(b) : null;
  if (brojLjudi !== null && (!Number.isInteger(brojLjudi) || brojLjudi < 1 || brojLjudi > 200)) {
    return { ok: false, error: "Broj ljudi mora biti ceo broj od 1 do 200 (prazno: svi slobodni)" };
  }
  const podzadaci = input.podzadaci
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
  if (podzadaci.length > 4000) return { ok: false, error: "Podzadaci su duži od 4000 karaktera" };
  return {
    ok: true,
    value: {
      ...range.value,
      naziv,
      zaduzeni: zaduzeni || null,
      broj_ljudi: brojLjudi,
      podzadaci: podzadaci || null,
      sala_id: input.salaId || null,
    },
  };
}

export interface SmenaInput extends RangeInput {
  sefId: string;
  clanovi: string[];
  napomena: string;
}

export function validateSmena(input: SmenaInput): Validated<{
  pocetak: string;
  kraj: string;
  sef_id: string | null;
  napomena: string | null;
  clanovi: string[];
}> {
  const range = parseRange(input, true);
  if (!range.ok) return range;
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };
  const sef = input.sefId || null;
  return {
    ok: true,
    value: {
      pocetak: range.value.pocetak,
      kraj: range.value.kraj!,
      sef_id: sef,
      napomena: napomena || null,
      clanovi: [...new Set(input.clanovi)].filter((c) => c !== sef),
    },
  };
}
