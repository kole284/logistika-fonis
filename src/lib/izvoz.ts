/**
 * Excel export: each module as a sheet with the same column names the
 * import reads, so an exported file can be edited and imported again.
 * Times are "HH:mm" and dates "YYYY-MM-DD" in Belgrade time.
 */
import { isoToBelgrade, type AgendaStavka } from "@/lib/agenda";
import { STATUS_LABELS, TIM_LABELS, type Aktivnost, type Clan } from "@/lib/aktivnosti";
import { redniBrojevi, type Korak, type Smena } from "@/lib/masterplan";
import { VRSTA_LABELS, type Oprema, type Paket } from "@/lib/oprema";
import { PRIJAVA_LABELS, type Prijava } from "@/lib/pomocna";
import { spratLabel, ZGRADA_LABELS, type Sala } from "@/lib/sale";
import { formatPaketi, raspodeljeno, type Lokacija, type Proizvod } from "@/lib/zalihe";

export type Vrednost = string | number | null;

export interface Tabela {
  naziv: string;
  kolone: { naslov: string; sirina: number }[];
  redovi: Vrednost[][];
}

type Naziv = { id: string; naziv: string };
type Ime = Pick<Clan, "id" | "ime">;

const kol = (...k: [string, number][]) => k.map(([naslov, sirina]) => ({ naslov, sirina }));
const dan = (iso: string | null) => (iso ? isoToBelgrade(iso).date : null);
const sat = (iso: string | null) => (iso ? isoToBelgrade(iso).time : null);
const mapa = <T extends { id: string }>(list: T[], f: (x: T) => string) => new Map(list.map((x) => [x.id, f(x)]));
const imena = (ids: string[], m: Map<string, string>) => ids.map((id) => m.get(id) ?? "?").join(", ") || null;

export function izvozAktivnosti(list: Aktivnost[], clanovi: Ime[]): Tabela {
  const ime = mapa(clanovi, (c) => c.ime);
  return {
    naziv: "Aktivnosti",
    kolone: kol(["Aktivnost", 40], ["Rok", 12], ["Status", 18], ["Zaduženi", 30], ["Saradnja", 20], ["Opis", 50], ["Napomena", 30]),
    redovi: list.map((a) => [
      a.naziv,
      a.rok,
      STATUS_LABELS[a.status],
      a.ceoTim ? "ceo tim" : imena(a.zaduzeni, ime),
      a.saradnja.map((t) => TIM_LABELS[t]).join(", ") || null,
      a.opis,
      a.napomena,
    ]),
  };
}

export function izvozClanovi(list: Clan[]): Tabela {
  return {
    naziv: "Članovi",
    kolone: kol(["Ime", 28], ["Email", 32], ["Telefon", 18], ["Pomoćna", 10]),
    redovi: list.map((c) => [c.ime, c.email, c.telefon, c.pomocna ? "da" : "ne"]),
  };
}

export function izvozSale(list: Sala[]): Tabela {
  return {
    naziv: "Sale",
    kolone: kol(["Sala", 24], ["Zgrada", 14], ["Sprat", 10], ["Kapacitet", 10], ["Namena", 30], ["Koristi se od", 18], ["Koristi se do", 18], ["Ključ kod", 24], ["Napomena", 30]),
    redovi: list.map((s) => [
      s.naziv,
      ZGRADA_LABELS[s.zgrada],
      spratLabel(s.zgrada, s.sprat),
      s.kapacitet,
      s.namena,
      s.koristiSeOd ? `${dan(s.koristiSeOd)} ${sat(s.koristiSeOd)}` : null,
      s.koristiSeDo ? `${dan(s.koristiSeDo)} ${sat(s.koristiSeDo)}` : null,
      s.kljucIme ?? "portirnica",
      s.napomena,
    ]),
  };
}

export function izvozAgenda(list: AgendaStavka[], sale: Naziv[]): Tabela {
  const sala = mapa(sale, (s) => s.naziv);
  return {
    naziv: "Agenda",
    kolone: kol(["Dan", 12], ["Pocetak", 9], ["Kraj", 9], ["Aktivnost", 36], ["Sala", 28], ["Napomena", 36]),
    redovi: [...list]
      .sort((a, b) => a.pocetak.localeCompare(b.pocetak))
      .map((s) => [dan(s.pocetak), sat(s.pocetak), sat(s.kraj), s.naziv, imena(s.sale, sala), s.napomena]),
  };
}

export function izvozMasterplan(list: Korak[], sale: Naziv[]): Tabela {
  const sala = mapa(sale, (s) => s.naziv);
  const redovi: Vrednost[][] = [];
  for (const k of [...list].sort((a, b) => a.pocetak.localeCompare(b.pocetak))) {
    redovi.push([dan(k.pocetak), sat(k.pocetak), sat(k.kraj), k.naziv, k.zaduzeni, k.brojLjudi, k.salaId ? sala.get(k.salaId) ?? null : null]);
    // Sub-tasks on their own rows without a time, as in the HZS sheet.
    for (const p of k.podzadaci?.split("\n") ?? []) redovi.push([null, null, null, p, null, null, null]);
  }
  return {
    naziv: "Masterplan",
    kolone: kol(["Dan", 12], ["Početak", 9], ["Kraj", 9], ["Aktivnost", 50], ["Zadužen/a", 20], ["Broj ljudi", 11], ["Sala", 18]),
    redovi,
  };
}

export function izvozSmene(list: Smena[], clanovi: (Ime & { telefon?: string | null })[]): Tabela {
  const ime = mapa(clanovi, (c) => c.ime);
  const rb = redniBrojevi(list);
  return {
    naziv: "Smene",
    kolone: kol(["Rbr. smene", 10], ["Dan", 12], ["Početak", 9], ["Kraj", 9], ["Šef smene", 24], ["Podredjeni", 50], ["Napomena", 30]),
    redovi: [...list]
      .sort((a, b) => a.pocetak.localeCompare(b.pocetak))
      .map((s) => [rb.get(s.id) ?? null, dan(s.pocetak), sat(s.pocetak), sat(s.kraj), s.sefId ? ime.get(s.sefId) ?? null : null, imena(s.clanovi, ime), s.napomena]),
  };
}

export function izvozZalihe(proizvodi: Proizvod[], lokacije: Lokacija[]): Tabela[] {
  const stanje: Tabela = {
    naziv: "Zalihe",
    kolone: kol(["Proizvod", 30], ["Pakovanje", 10], ["Stanje", 10], ["Stanje (pakovanja)", 18], ["Idealna količina", 16], ["Poručiti", 10], ["Raspoređeno", 12], ["Napomena", 30]),
    redovi: proizvodi.map((p) => [p.naziv, p.pakovanje, p.stanje, formatPaketi(p.stanje, p.pakovanje), p.idealno, p.poruciti, raspodeljeno(p), p.napomena]),
  };
  const raspodela: Tabela = {
    naziv: "Raspodela",
    kolone: kol(["Lokacija", 28], ["Proizvod", 30], ["Količina", 10], ["Količina (pakovanja)", 20]),
    redovi: lokacije.flatMap((l) =>
      proizvodi.flatMap((p) => {
        const k = p.raspodela.find((r) => r.lokacijaId === l.id)?.kolicina ?? 0;
        return k > 0 ? [[l.naziv, p.naziv, k, formatPaketi(k, p.pakovanje)]] : [];
      }),
    ),
  };
  return [stanje, raspodela];
}

export function izvozPrijave(list: Prijava[], smene: Smena[]): Tabela {
  const rb = redniBrojevi(smene);
  return {
    naziv: "Prijave",
    kolone: kol(["Ime", 28], ["Email", 32], ["Telefon", 18], ["Status", 12], ["Smene", 20], ["Napomena", 40]),
    redovi: list.map((p) => [p.ime, p.email, p.telefon, PRIJAVA_LABELS[p.status], p.smene.map((s) => rb.get(s)).filter(Boolean).join(", ") || null, p.napomena]),
  };
}

export function izvozOprema(list: Oprema[], sale: Naziv[]): Tabela {
  const sala = mapa(sale, (s) => s.naziv);
  return {
    naziv: "Oprema",
    kolone: kol(["Vrsta", 12], ["Čije je", 26], ["Oznaka", 24], ["Email", 30], ["Gde je", 18], ["Doneto", 8], ["Vraćeno", 8], ["Napomena", 30]),
    redovi: list.map((o) => [VRSTA_LABELS[o.vrsta], o.vlasnik, o.oznaka, o.email, o.salaId ? sala.get(o.salaId) ?? null : null, o.doneto ? "da" : "ne", o.vraceno ? "da" : "ne", o.napomena]),
  };
}

export function izvozPaketi(list: Paket[], clanovi: Ime[], proizvodi: Pick<Proizvod, "id" | "naziv" | "pakovanje">[]): Tabela {
  const ime = mapa(clanovi, (c) => c.ime);
  const pr = new Map(proizvodi.map((p) => [p.id, p]));
  return {
    naziv: "Paketi",
    kolone: kol(["Partner", 24], ["Šta stiže", 36], ["Stiže", 12], ["Prima", 24], ["Status", 12], ["Primljeno", 18], ["Proizvod", 24], ["Količina", 14], ["Napomena", 30]),
    redovi: list.map((p) => {
      const proizvod = p.proizvodId ? pr.get(p.proizvodId) : undefined;
      return [
        p.partner,
        p.sadrzaj,
        p.ocekujeSe,
        p.primaId ? ime.get(p.primaId) ?? null : null,
        p.status === "primljen" ? "primljen" : "najavljen",
        p.primljenAt ? `${dan(p.primljenAt)} ${sat(p.primljenAt)}` : null,
        proizvod?.naziv ?? null,
        p.kolicina && proizvod ? formatPaketi(p.kolicina, proizvod.pakovanje) : p.kolicina,
        p.napomena,
      ];
    }),
  };
}

/** Responses of a Google form: one row per response, one column per question. */
export function izvozOdgovori(d: {
  naslov: string;
  pitanja: { id: string; title: string }[];
  odgovori: { submitted: string; email: string | null; answers: Record<string, string> }[];
}): Tabela {
  const saMejlom = d.odgovori.some((o) => o.email);
  return {
    naziv: d.naslov.replace(/[\\/?*[\]:]/g, " ").trim() || "Odgovori",
    kolone: [
      { naslov: "Datum", sirina: 12 },
      { naslov: "Vreme", sirina: 8 },
      ...(saMejlom ? [{ naslov: "Mejl", sirina: 28 }] : []),
      ...d.pitanja.map((p) => ({ naslov: p.title, sirina: Math.min(40, Math.max(14, p.title.length)) })),
    ],
    redovi: d.odgovori.map((o) => [
      dan(o.submitted),
      sat(o.submitted),
      ...(saMejlom ? [o.email] : []),
      ...d.pitanja.map((p) => o.answers[p.id] || null),
    ]),
  };
}
