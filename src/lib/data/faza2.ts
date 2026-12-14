import "server-only";

import type { Korak, Smena } from "@/lib/masterplan";
import { isVrsta, type Oprema, type Paket } from "@/lib/oprema";
import { isPrijavaStatus, type Prijava } from "@/lib/pomocna";
import { createClient } from "@/lib/supabase/server";

/** A room to pick in a form: shared by all projects. */
export interface SalaNaziv {
  id: string;
  naziv: string;
}

function fail(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`Greška pri učitavanju (${what}): ${error.message}`);
}

export async function fetchSaleNazivi(): Promise<SalaNaziv[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sala").select("id, naziv").order("naziv");
  fail("sale", error);
  return data as SalaNaziv[];
}

export async function fetchMasterplan(projekat: string): Promise<Korak[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("masterplan_korak")
    .select("id, pocetak, kraj, naziv, zaduzeni, broj_ljudi, podzadaci, sala_id")
    .eq("projekat", projekat)
    .order("pocetak");
  fail("masterplan", error);
  return (data ?? []).map((r) => ({
    id: r.id,
    pocetak: r.pocetak,
    kraj: r.kraj,
    naziv: r.naziv,
    zaduzeni: r.zaduzeni,
    brojLjudi: r.broj_ljudi,
    podzadaci: r.podzadaci,
    salaId: r.sala_id,
  }));
}

export async function fetchSmene(projekat: string): Promise<Smena[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("smena")
    .select("id, pocetak, kraj, sef_id, napomena, smena_clan(clan_id)")
    .eq("projekat", projekat)
    .order("pocetak");
  fail("smene", error);
  return (data ?? []).map((r) => ({
    id: r.id,
    pocetak: r.pocetak,
    kraj: r.kraj,
    sefId: r.sef_id,
    napomena: r.napomena,
    clanovi: (r.smena_clan as { clan_id: string }[]).map((x) => x.clan_id),
  }));
}

/** Applications: RLS returns everyone's to logistika, only one's own to others. */
export async function fetchPrijave(projekat: string): Promise<Prijava[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prijava")
    .select("id, email, ime, telefon, napomena, status, prijava_smena(smena_id)")
    .eq("projekat", projekat)
    .order("created_at");
  fail("prijave", error);
  return (data ?? []).map((r) => ({
    id: r.id,
    email: r.email,
    ime: r.ime,
    telefon: r.telefon,
    napomena: r.napomena,
    status: isPrijavaStatus(r.status) ? r.status : "nova",
    smene: (r.prijava_smena as { smena_id: string }[]).map((x) => x.smena_id),
  }));
}

export async function fetchOprema(projekat: string): Promise<Oprema[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("oprema")
    .select("id, vrsta, oznaka, vlasnik, email, sala_id, doneto, vraceno, napomena")
    .eq("projekat", projekat)
    .order("vlasnik");
  fail("oprema", error);
  return (data ?? []).map((r) => ({
    id: r.id,
    vrsta: isVrsta(r.vrsta) ? r.vrsta : "ostalo",
    oznaka: r.oznaka,
    vlasnik: r.vlasnik,
    email: r.email,
    salaId: r.sala_id,
    doneto: r.doneto,
    vraceno: r.vraceno,
    napomena: r.napomena,
  }));
}

export async function fetchPaketi(projekat: string): Promise<Paket[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("paket")
    .select("id, partner, sadrzaj, ocekuje_se, prima_id, status, primljen_at, proizvod_id, kolicina, napomena")
    .eq("projekat", projekat)
    .order("ocekuje_se", { ascending: true, nullsFirst: false });
  fail("paketi", error);
  return (data ?? []).map((r) => ({
    id: r.id,
    partner: r.partner,
    sadrzaj: r.sadrzaj,
    ocekujeSe: r.ocekuje_se,
    primaId: r.prima_id,
    status: r.status === "primljen" ? "primljen" : "najavljen",
    primljenAt: r.primljen_at,
    proizvodId: r.proizvod_id,
    kolicina: r.kolicina,
    napomena: r.napomena,
  }));
}
