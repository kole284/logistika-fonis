import "server-only";

import type { AgendaStavka } from "@/lib/agenda";
import { isZgrada, type Sala } from "@/lib/sale";
import { createClient } from "@/lib/supabase/server";


interface SalaRow {
  id: string;
  naziv: string;
  namena: string | null;
  zgrada: string;
  sprat: number;
  kapacitet: number | null;
  koristi_se_od: string | null;
  koristi_se_do: string | null;
  napomena: string | null;
  mapa_x: number | null;
  mapa_y: number | null;
  mapa_w: number | null;
  mapa_h: number | null;
  kljuc: { clan_id: string | null } | null;
}

export async function fetchSale(): Promise<Sala[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sala")
    .select(
      "id, naziv, namena, zgrada, sprat, kapacitet, koristi_se_od, koristi_se_do, napomena, mapa_x, mapa_y, mapa_w, mapa_h, kljuc(clan_id)",
    )
    .order("naziv", { ascending: true });
  if (error) throw new Error(`Greška pri učitavanju sala: ${error.message}`);

  return (data as unknown as SalaRow[]).map((r) => ({
    id: r.id,
    naziv: r.naziv,
    namena: r.namena,
    zgrada: isZgrada(r.zgrada) ? r.zgrada : "nova",
    sprat: r.sprat,
    kapacitet: r.kapacitet,
    koristiSeOd: r.koristi_se_od,
    koristiSeDo: r.koristi_se_do,
    napomena: r.napomena,
    mapa:
      r.mapa_x !== null && r.mapa_y !== null && r.mapa_w !== null && r.mapa_h !== null
        ? { x: r.mapa_x, y: r.mapa_y, w: r.mapa_w, h: r.mapa_h }
        : null,
    kljucKod: r.kljuc?.clan_id ?? null,
  }));
}

interface StavkaRow {
  id: string;
  naziv: string;
  pocetak: string;
  kraj: string | null;
  napomena: string | null;
  agenda_sala: { sala_id: string }[];
}

export async function fetchAgenda(): Promise<AgendaStavka[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agenda_stavka")
    .select("id, naziv, pocetak, kraj, napomena, agenda_sala(sala_id)")
    .order("pocetak", { ascending: true });
  if (error) throw new Error(`Greška pri učitavanju agende: ${error.message}`);
  return (data as StavkaRow[]).map((r) => ({
    id: r.id,
    naziv: r.naziv,
    pocetak: r.pocetak,
    kraj: r.kraj,
    napomena: r.napomena,
    sale: r.agenda_sala.map((x) => x.sala_id),
  }));
}
