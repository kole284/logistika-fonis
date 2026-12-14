import "server-only";

import type { AgendaStavka } from "@/lib/agenda";
import { isZgrada, type Sala } from "@/lib/sale";
import { createClient } from "@/lib/supabase/server";

interface SalaRow {
  id: string;
  naziv: string;
  zgrada: string;
  sprat: number;
  kapacitet: number | null;
  mapa_x: number | null;
  mapa_y: number | null;
  mapa_w: number | null;
  mapa_h: number | null;
  kljuc: { clan_id: string | null; clan: { ime: string } | null } | null;
  sala_projekat: {
    namena: string | null;
    koristi_se_od: string | null;
    koristi_se_do: string | null;
    napomena: string | null;
  }[];
}

/** All FON rooms (shared), with this project's namena, period and napomena. */
export async function fetchSale(projekat: string): Promise<Sala[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sala")
    .select(
      "id, naziv, zgrada, sprat, kapacitet, mapa_x, mapa_y, mapa_w, mapa_h, kljuc(clan_id, clan(ime)), sala_projekat(namena, koristi_se_od, koristi_se_do, napomena)",
    )
    .eq("sala_projekat.projekat", projekat)
    .order("naziv", { ascending: true });
  if (error) throw new Error(`Greška pri učitavanju sala: ${error.message}`);

  return (data as unknown as SalaRow[]).map((r) => {
    const p = r.sala_projekat[0];
    return {
      id: r.id,
      naziv: r.naziv,
      namena: p?.namena ?? null,
      zgrada: isZgrada(r.zgrada) ? r.zgrada : "nova",
      sprat: r.sprat,
      kapacitet: r.kapacitet,
      koristiSeOd: p?.koristi_se_od ?? null,
      koristiSeDo: p?.koristi_se_do ?? null,
      napomena: p?.napomena ?? null,
      mapa:
        r.mapa_x !== null &&
        r.mapa_y !== null &&
        r.mapa_w !== null &&
        r.mapa_h !== null
          ? { x: r.mapa_x, y: r.mapa_y, w: r.mapa_w, h: r.mapa_h }
          : null,
      kljucKod: r.kljuc?.clan_id ?? null,
      kljucIme: r.kljuc?.clan?.ime ?? null,
    };
  });
}

interface StavkaRow {
  id: string;
  naziv: string;
  pocetak: string;
  kraj: string | null;
  napomena: string | null;
  agenda_sala: { sala_id: string }[];
}

export async function fetchAgenda(projekat: string): Promise<AgendaStavka[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agenda_stavka")
    .select("id, naziv, pocetak, kraj, napomena, agenda_sala(sala_id)")
    .eq("projekat", projekat)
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
