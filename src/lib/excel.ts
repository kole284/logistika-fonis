/**
 * Excel import: a sheet read in the browser (as plain cells) becomes the same
 * inputs the forms send, so the same validation applies. Pure functions, no
 * I/O, so every format from the HZS sheets is covered by tests.
 *
 * Formats (column names are matched loosely: case, accents and extra words
 * don't matter, so "Zadužen/a", "ZADUZEN" and "zaduženi" are the same):
 * - Aktivnosti: AKTIVNOST, ROK, STATUS, NAPOMENA (Deadline.xlsx), opis
 * - Agenda: AKTIVNOST, POCETAK, KRAJ, SALA, NAPOMENA (+ DAN or DATUM)
 * - Masterplan: Početak, Kraj, Aktivnost, Zadužen/a, Broj ljudi; a row
 *   without a time is a sub-task of the row above
 * - Smene: Šef smene, Početak, Kraj, Dan, Podredjeni (names or surnames)
 * - Zalihe: proizvod, stanje ("12*3 + 2"), idealna količina (+ pakovanje)
 * - Članovi: Ime, Email, Telefon, Pomoćna
 */
import type { AktivnostInput, Clan, Status } from "@/lib/aktivnosti";
import type { StavkaInput } from "@/lib/agenda";
import type { ClanInput } from "@/lib/clanovi";
import type { KorakInput, SmenaInput } from "@/lib/masterplan";
import type { ProizvodInput } from "@/lib/zalihe";

export type Cell = string | number | boolean | Date | null;
export interface Sheet {
  name: string;
  rows: Cell[][];
}

/** One row of a sheet as it will be imported, or why it won't. */
export interface UvozRed<T> {
  /** Row number in Excel (1-based). */
  red: number;
  input: T;
  /** Short label for the preview. */
  opis: string;
  greska?: string;
}

export interface Uvoz<T> {
  redovi: UvozRed<T>[];
  /** Things imported differently than written (unknown room, person...). */
  napomene: string[];
}

/** At most this many rows per import. */
export const MAX_UVOZ = 500;

// ---------------------------------------------------------------------------
// Cells
// ---------------------------------------------------------------------------

/** Lowercase, no accents (đ → dj), single spaces: for matching names. */
export function norm(s: string): string {
  return s.toLowerCase().replace(/đ/g, "dj").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

export function text(c: Cell | undefined): string {
  if (c === null || c === undefined) return "";
  if (c instanceof Date) return c.toISOString();
  return String(c).replace(/\s+/g, " ").trim();
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "HH:mm" from a time cell (Excel time, "7:30", "07.30h"), or "". */
export function time(c: Cell | undefined): string {
  if (c instanceof Date) return `${pad(c.getUTCHours())}:${pad(c.getUTCMinutes())}`;
  if (typeof c === "number" && c >= 0 && c < 1) {
    const min = Math.round(c * 24 * 60);
    return `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
  }
  const m = /^(\d{1,2})[:.](\d{2})/.exec(text(c));
  if (m && Number(m[1]) < 24 && Number(m[2]) < 60) return `${pad(Number(m[1]))}:${m[2]}`;
  const h = /^(\d{1,2})\s*h?$/i.exec(text(c));
  if (h && Number(h[1]) < 24) return `${pad(Number(h[1]))}:00`;
  return "";
}

/** "YYYY-MM-DD" from a date cell ("1.10.2026.", "2026-10-01", Excel date), or "". */
export function date(c: Cell | undefined): string {
  if (c instanceof Date && c.getUTCFullYear() > 1900) return c.toISOString().slice(0, 10);
  const t = text(c);
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(t);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return "";
}

export function addDays(datum: string, n: number): string {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

/** Column index per key: the first row (of the first 15) where every required header is found. */
export function header<K extends string>(
  rows: Cell[][],
  columns: Record<K, string[]>,
  required: NoInfer<K>[],
): { row: number; col: Partial<Record<K, number>> } | null {
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const cells = Array.from(rows[r], (c) => norm(text(c ?? null)));
    const col: Partial<Record<K, number>> = {};
    for (const key of Object.keys(columns) as K[]) {
      const i = cells.findIndex((c) => c !== "" && columns[key].some((name) => c === name || c.startsWith(name)));
      if (i >= 0) col[key] = i;
    }
    if (required.every((k) => col[k] !== undefined)) return { row: r, col };
  }
  return null;
}

function missing(names: string): Uvoz<never> {
  return {
    redovi: [],
    napomene: [`Nisam našao zaglavlje: treba red sa kolonama ${names}.`],
  };
}

const get = <K extends string>(row: Cell[], col: Partial<Record<K, number>>, k: K): Cell | undefined =>
  col[k] === undefined ? undefined : row[col[k]!];

const empty = (row: Cell[]) => row.every((c) => text(c) === "");

/** Rows after the header, with their Excel row numbers. */
function body(rows: Cell[][], headerRow: number): { red: number; row: Cell[] }[] {
  return rows
    .map((row, i) => ({ red: i + 1, row }))
    .slice(headerRow + 1)
    .filter((x) => !empty(x.row))
    .slice(0, MAX_UVOZ);
}

// ---------------------------------------------------------------------------
// People and rooms by name
// ---------------------------------------------------------------------------

/** A member by full name, surname or email; null when unknown or ambiguous. */
export function nadjiClana(ime: string, clanovi: Pick<Clan, "id" | "ime" | "email">[]): string | null {
  const n = norm(ime);
  if (!n) return null;
  const pun = clanovi.filter((c) => norm(c.ime) === n || (c.email && norm(c.email) === n));
  if (pun.length === 1) return pun[0].id;
  const parts = (s: string) => norm(s).split(" ");
  const poDelu = clanovi.filter((c) => {
    const p = parts(c.ime);
    return p.includes(n) || p.at(-1) === n || (c.email ? norm(c.email.split("@")[0]).split(".").includes(n) : false);
  });
  return poDelu.length === 1 ? poDelu[0].id : null;
}

/** Room ids from "AMF 4", "sala 8,9", "40,50,60"; names it couldn't match. */
export function nadjiSale(opis: string, sale: { id: string; naziv: string }[]): { ids: string[]; nepoznate: string[] } {
  const ids: string[] = [];
  const nepoznate: string[] = [];
  // "Sala 08" → "sala 8", "Amfiteatar 4" → "amf 4": the short forms people write.
  const key = (s: string) =>
    norm(s)
      .replace(/\b0+(\d)/g, "$1")
      .replace(/^(amfiteatar|amfiteater)\b/, "amf")
      .replace(/^(sala|ucionica)\s+(?=\d)/, "");
  const byNaziv = new Map(sale.map((s) => [key(s.naziv), s.id]));
  let prefix = "";
  for (const raw of opis.split(/[,;/+]|\s+i\s+/)) {
    let t = key(raw);
    if (!t) continue;
    const m = /^(amf)\s*\d/.exec(t);
    if (m) prefix = m[1];
    else if (/^\d+$/.test(t) && prefix) t = `${prefix} ${t}`;
    const id = byNaziv.get(t);
    if (id) {
      if (!ids.includes(id)) ids.push(id);
    } else nepoznate.push(raw.trim());
  }
  return { ids, nepoznate };
}

// ---------------------------------------------------------------------------
// Aktivnosti (Deadline)
// ---------------------------------------------------------------------------

const STATUS_IZ_TEKSTA: [RegExp, Status][] = [
  [/^(potvrdjeno|odobreno|zavrseno|gotovo|uradjeno)/, "odobreno"],
  [/^(poslato|na proveri|provera)/, "poslato_na_proveru"],
  [/^(dodeljeno|u toku|radi se)/, "dodeljeno"],
];

export function statusIzTeksta(s: string): Status {
  const n = norm(s);
  return STATUS_IZ_TEKSTA.find(([re]) => re.test(n))?.[1] ?? "ceka_se";
}

export function uvozAktivnosti(sheet: Sheet): Uvoz<AktivnostInput> {
  const h = header(
    sheet.rows,
    {
      naziv: ["aktivnost", "naziv"],
      rok: ["rok"],
      status: ["status"],
      opis: ["opis"],
      napomena: ["napomena", "napomene"],
    },
    ["naziv"],
  );
  if (!h) return missing("AKTIVNOST (i po želji ROK, STATUS, NAPOMENA)");
  const napomene: string[] = [];
  const redovi = body(sheet.rows, h.row).map(({ red, row }) => {
    const rokCell = get(row, h.col, "rok");
    const rok = date(rokCell ?? null);
    if (text(rokCell ?? null) && !rok) napomene.push(`Red ${red}: rok „${text(rokCell ?? null)}“ nije datum, aktivnost ide bez roka.`);
    const input: AktivnostInput = {
      naziv: text(get(row, h.col, "naziv")),
      opis: text(get(row, h.col, "opis")),
      rok,
      status: statusIzTeksta(text(get(row, h.col, "status"))),
      ceoTim: false,
      saradnja: [],
      napomena: text(get(row, h.col, "napomena")),
      zaduzeni: [],
    };
    return {
      red,
      input,
      opis: input.naziv,
      greska: input.naziv ? undefined : "nema naziv",
    };
  });
  return { redovi, napomene };
}

// ---------------------------------------------------------------------------
// Agenda and masterplan: times without a date
// ---------------------------------------------------------------------------

const DANI: Record<string, number> = {
  nedelja: 0,
  ponedeljak: 1,
  utorak: 2,
  sreda: 3,
  cetvrtak: 4,
  petak: 5,
  subota: 6,
};

/** The date of "Subota" on or after the first day; "" when not a weekday. */
export function datumDana(dan: string, prviDan: string): string {
  const d = date(dan);
  if (d) return d;
  const n = norm(dan).split(/[/,\s-]+/)[0];
  if (!(n in DANI)) return "";
  const first = new Date(`${prviDan}T00:00:00Z`).getUTCDay();
  return addDays(prviDan, (DANI[n] - first + 7) % 7);
}

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/**
 * Days for rows given only times: starts on the first day and moves to the
 * next one when a start is much earlier than the one before (past midnight).
 */
function dayWalker(prviDan: string) {
  let dan = prviDan;
  let last = "";
  return (od: string, eksplicitno = "") => {
    if (eksplicitno) {
      dan = eksplicitno;
      last = od;
      return dan;
    }
    // Parallel steps go back an hour or two; only a big jump back (23:00 → 06:00) is a new day.
    if (last && minutes(last) - minutes(od) > 6 * 60) dan = addDays(dan, 1);
    last = od;
    return dan;
  };
}

export function uvozAgenda(sheet: Sheet, prviDan: string, sale: { id: string; naziv: string }[]): Uvoz<StavkaInput> {
  const h = header(
    sheet.rows,
    {
      naziv: ["aktivnost", "naziv", "stavka"],
      od: ["pocetak", "od"],
      do: ["kraj", "do"],
      sala: ["sala", "sale", "prostorija"],
      napomena: ["napomena"],
      dan: ["dan", "datum"],
    },
    ["naziv", "od"],
  );
  if (!h) return missing("AKTIVNOST i POCETAK (i po želji KRAJ, SALA, NAPOMENA, DAN)");
  const napomene: string[] = [];
  const dan = dayWalker(prviDan);
  const redovi = body(sheet.rows, h.row).map(({ red, row }) => {
    const od = time(get(row, h.col, "od"));
    const salaText = text(get(row, h.col, "sala"));
    const { ids, nepoznate } = nadjiSale(salaText, sale);
    let napomena = text(get(row, h.col, "napomena"));
    if (nepoznate.length) {
      napomene.push(`Red ${red}: nema sale „${nepoznate.join(", ")}“ na mapi; upisano u napomenu.`);
      napomena = [napomena, `sala: ${nepoznate.join(", ")}`].filter(Boolean).join(" · ");
    }
    const input: StavkaInput = {
      naziv: text(get(row, h.col, "naziv")),
      datum: od ? dan(od, datumDana(text(get(row, h.col, "dan")), prviDan)) : prviDan,
      pocetak: od,
      kraj: time(get(row, h.col, "do")),
      napomena,
      sale: ids,
    };
    const greska = !input.naziv ? "nema naziv" : !od ? "nema vreme početka" : undefined;
    return { red, input, opis: `${input.datum} ${od} ${input.naziv}`, greska };
  });
  return { redovi, napomene };
}

/** "3-4 osobe" → "4", "2" → "2", "svi slobodni" → "" (needed people). */
export function brojLjudi(c: Cell | undefined): string {
  if (typeof c === "number") return String(Math.round(c));
  const nums = text(c ?? null).match(/\d+/g);
  return nums ? String(Math.max(...nums.map(Number))) : "";
}

export function uvozMasterplan(sheet: Sheet, prviDan: string, sale: { id: string; naziv: string }[] = []): Uvoz<KorakInput> {
  const h = header(
    sheet.rows,
    {
      od: ["pocetak", "od"],
      do: ["kraj", "do"],
      naziv: ["aktivnost", "naziv"],
      zaduzeni: ["zaduzen", "zaduzeni", "ko"],
      ljudi: ["broj ljudi", "ljudi"],
      dan: ["dan", "datum"],
      sala: ["sala"],
    },
    ["od", "naziv"],
  );
  if (!h) return missing("Početak i Aktivnost (i po želji Kraj, Zadužen/a, Broj ljudi)");
  const dan = dayWalker(prviDan);
  const redovi: UvozRed<KorakInput>[] = [];
  const napomene: string[] = [];
  for (const { red, row } of body(sheet.rows, h.row)) {
    const od = time(get(row, h.col, "od"));
    const naziv = text(get(row, h.col, "naziv"));
    if (!od) {
      const prev = redovi.at(-1);
      if (prev && naziv) prev.input.podzadaci = [prev.input.podzadaci, naziv].filter(Boolean).join("\n");
      else if (naziv) napomene.push(`Red ${red}: „${naziv}“ nema vreme ni korak iznad sebe, preskočeno.`);
      continue;
    }
    const input: KorakInput = {
      datum: dan(od, datumDana(text(get(row, h.col, "dan")), prviDan)),
      od,
      do: time(get(row, h.col, "do")),
      naziv,
      zaduzeni: text(get(row, h.col, "zaduzeni")),
      brojLjudi: brojLjudi(get(row, h.col, "ljudi")),
      podzadaci: "",
      salaId: nadjiSale(text(get(row, h.col, "sala")), sale).ids[0] ?? "",
    };
    redovi.push({
      red,
      input,
      opis: `${input.datum} ${od} ${naziv}`,
      greska: naziv ? undefined : "nema aktivnost",
    });
  }
  return { redovi, napomene };
}

// ---------------------------------------------------------------------------
// Smene
// ---------------------------------------------------------------------------

export function uvozSmene(sheet: Sheet, prviDan: string, clanovi: Pick<Clan, "id" | "ime" | "email">[]): Uvoz<SmenaInput> {
  const h = header(
    sheet.rows,
    {
      sef: ["sef"],
      od: ["pocetak", "od"],
      do: ["kraj", "do"],
      dan: ["dan", "datum"],
      clanovi: ["podredjeni", "clanovi", "ljudi", "pomocna"],
      napomena: ["napomena"],
    },
    ["od", "do"],
  );
  if (!h) return missing("Početak i Kraj (i po želji Šef smene, Dan, Podredjeni)");
  const napomene: string[] = [];
  const dan = dayWalker(prviDan);
  const ljudi = (s: string, red: number) =>
    s
      .split(/[/,;+]|\s+i\s+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .flatMap((ime) => {
        const id = nadjiClana(ime, clanovi);
        if (!id) napomene.push(`Red ${red}: ne znam ko je „${ime}“ (nema ga u Članovima ili ima više takvih), preskočen.`);
        return id ? [id] : [];
      });
  const redovi = body(sheet.rows, h.row).map(({ red, row }) => {
    const od = time(get(row, h.col, "od"));
    const doText = text(get(row, h.col, "do"));
    const doT = time(get(row, h.col, "do")) || (/kraj/i.test(doText) ? "23:59" : "");
    const sefovi = ljudi(text(get(row, h.col, "sef")), red);
    if (sefovi.length > 1) napomene.push(`Red ${red}: više šefova, prvi je šef, ostali su u smeni.`);
    const input: SmenaInput = {
      datum: od ? dan(od, datumDana(text(get(row, h.col, "dan")), prviDan)) : prviDan,
      od,
      do: doT,
      sefId: sefovi[0] ?? "",
      clanovi: [...sefovi.slice(1), ...ljudi(text(get(row, h.col, "clanovi")), red)],
      napomena: text(get(row, h.col, "napomena")),
    };
    const greska = !od ? "nema početak" : !doT ? "nema kraj" : undefined;
    return { red, input, opis: `${input.datum} ${od}–${doT}`, greska };
  });
  return { redovi, napomene };
}

// ---------------------------------------------------------------------------
// Zalihe, članovi
// ---------------------------------------------------------------------------

export function uvozZalihe(sheet: Sheet): Uvoz<ProizvodInput> {
  const h = header(
    sheet.rows,
    {
      naziv: ["proizvod", "naziv"],
      stanje: ["stanje", "ima"],
      idealno: ["idealn"],
      pakovanje: ["pakovanje", "u pakovanju"],
      napomena: ["napomena"],
    },
    ["naziv", "stanje"],
  );
  if (!h) return missing("proizvod i stanje (i po želji idealna količina, pakovanje)");
  // Rows without a product name are totals or notes.
  const redovi = body(sheet.rows, h.row)
    .filter(({ row }) => text(get(row, h.col, "naziv")) !== "")
    .map(({ red, row }) => {
      const num = (k: "stanje" | "idealno" | "pakovanje") => {
        const c = get(row, h.col, k);
        return typeof c === "number" ? String(Math.round(c)) : text(c ?? null).replace(/\*/g, "×");
      };
      const input: ProizvodInput = {
        naziv: text(get(row, h.col, "naziv")),
        stanje: num("stanje"),
        idealno: num("idealno"),
        pakovanje: num("pakovanje"),
        napomena: text(get(row, h.col, "napomena")),
      };
      return {
        red,
        input,
        opis: `${input.naziv}: ${input.stanje || 0}`,
        greska: input.naziv ? undefined : "nema naziv",
      };
    });
  return { redovi, napomene: [] };
}

export function uvozClanovi(sheet: Sheet): Uvoz<ClanInput> {
  const h = header(
    sheet.rows,
    {
      ime: ["ime", "ime i prezime", "clan"],
      email: ["email", "mejl", "e-mail", "mail"],
      telefon: ["telefon", "broj telefona", "tel"],
      pomocna: ["pomocna"],
    },
    ["ime"],
  );
  if (!h) return missing("Ime (i po želji Email, Telefon, Pomoćna)");
  const redovi = body(sheet.rows, h.row).map(({ red, row }) => {
    const p = norm(text(get(row, h.col, "pomocna")));
    const input: ClanInput = {
      ime: text(get(row, h.col, "ime")),
      email: text(get(row, h.col, "email")),
      telefon: text(get(row, h.col, "telefon")),
      pomocna: ["da", "x", "true", "1", "pomocna", "yes"].includes(p),
    };
    return {
      red,
      input,
      opis: input.ime,
      greska: input.ime ? undefined : "nema ime",
    };
  });
  return { redovi, napomene: [] };
}
