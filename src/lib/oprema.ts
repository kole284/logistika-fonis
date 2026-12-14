import type { Validated } from "@/lib/aktivnosti";
import { parseKolicina } from "@/lib/zalihe";

export const VRSTE = ["produzni", "kuvalo", "ostalo"] as const;
export type Vrsta = (typeof VRSTE)[number];
export const VRSTA_LABELS: Record<Vrsta, string> = { produzni: "Produžni", kuvalo: "Kuvala", ostalo: "Ostalo" };
export const isVrsta = (v: unknown): v is Vrsta => typeof v === "string" && (VRSTE as readonly string[]).includes(v);

/** Equipment members bring from home: extension cords, kettles... */
export interface Oprema {
  id: string;
  vrsta: Vrsta;
  oznaka: string | null;
  vlasnik: string;
  email: string | null;
  salaId: string | null;
  doneto: boolean;
  vraceno: boolean;
  napomena: string | null;
}

export interface OpremaInput {
  vrsta: Vrsta;
  oznaka: string;
  vlasnik: string;
  email: string;
  salaId: string;
  napomena: string;
}

export function validateOprema(input: OpremaInput): Validated<{
  vrsta: Vrsta;
  oznaka: string | null;
  vlasnik: string;
  email: string | null;
  sala_id: string | null;
  napomena: string | null;
}> {
  if (!isVrsta(input.vrsta)) return { ok: false, error: "Izaberi vrstu" };
  const vlasnik = input.vlasnik.trim().replace(/\s+/g, " ");
  if (!vlasnik) return { ok: false, error: "Unesi čije je" };
  if (vlasnik.length > 120) return { ok: false, error: "Ime je duže od 120 karaktera" };
  const oznaka = input.oznaka.trim();
  if (oznaka.length > 120) return { ok: false, error: "Oznaka je duža od 120 karaktera" };
  const email = input.email.trim().toLowerCase();
  if (email && (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return { ok: false, error: "Mejl nije ispravan" };
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };
  return {
    ok: true,
    value: { vrsta: input.vrsta, oznaka: oznaka || null, vlasnik, email: email || null, sala_id: input.salaId || null, napomena: napomena || null },
  };
}

/** What is still out there: brought and not returned, per kind. */
export function nijeVraceno(list: Oprema[]): number {
  return list.filter((o) => o.doneto && !o.vraceno).length;
}

/** A package from a partner (with CR). */
export interface Paket {
  id: string;
  partner: string;
  sadrzaj: string;
  /** YYYY-MM-DD. */
  ocekujeSe: string | null;
  primaId: string | null;
  status: "najavljen" | "primljen";
  primljenAt: string | null;
  proizvodId: string | null;
  kolicina: number | null;
  napomena: string | null;
}

export interface PaketInput {
  partner: string;
  sadrzaj: string;
  ocekujeSe: string;
  primaId: string;
  proizvodId: string;
  kolicina: string;
  napomena: string;
}

export function validatePaket(input: PaketInput, pakovanje = 1): Validated<{
  partner: string;
  sadrzaj: string;
  ocekuje_se: string | null;
  prima_id: string | null;
  proizvod_id: string | null;
  kolicina: number | null;
  napomena: string | null;
}> {
  const partner = input.partner.trim().replace(/\s+/g, " ");
  if (!partner) return { ok: false, error: "Unesi partnera" };
  if (partner.length > 120) return { ok: false, error: "Partner: najviše 120 karaktera" };
  const sadrzaj = input.sadrzaj.trim();
  if (!sadrzaj) return { ok: false, error: "Unesi šta stiže" };
  if (sadrzaj.length > 500) return { ok: false, error: "Sadržaj: najviše 500 karaktera" };
  if (input.ocekujeSe && !/^\d{4}-\d{2}-\d{2}$/.test(input.ocekujeSe)) return { ok: false, error: "Datum nije ispravan" };
  let kolicina: number | null = null;
  if (input.kolicina.trim()) {
    kolicina = parseKolicina(input.kolicina, pakovanje);
    if (kolicina === null || kolicina < 1) return { ok: false, error: "Količina nije ispravna (npr. 6×24)" };
  }
  if (kolicina !== null && !input.proizvodId) return { ok: false, error: "Izaberi proizvod za koji je količina" };
  const napomena = input.napomena.trim();
  if (napomena.length > 2000) return { ok: false, error: "Napomena je duža od 2000 karaktera" };
  return {
    ok: true,
    value: {
      partner,
      sadrzaj,
      ocekuje_se: input.ocekujeSe || null,
      prima_id: input.primaId || null,
      proizvod_id: input.proizvodId || null,
      kolicina,
      napomena: napomena || null,
    },
  };
}
