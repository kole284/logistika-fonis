import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Lokacija, Proizvod } from "@/lib/zalihe";

interface ProizvodRow {
  id: string;
  naziv: string;
  pakovanje: number;
  stanje: number;
  idealno: number;
  poruciti: number;
  napomena: string | null;
  raspodela: { lokacija_id: string; kolicina: number }[];
}

/** A room from the shared map, to link a location to. */
export interface SalaIzbor {
  id: string;
  naziv: string;
}

/** The project's stock, locations and the rooms a location may be in. RLS: any FONIS member reads. */
export async function fetchZalihe(projekat: string): Promise<{
  proizvodi: Proizvod[];
  lokacije: Lokacija[];
  sale: SalaIzbor[];
}> {
  const supabase = await createClient();
  const [p, l, s] = await Promise.all([
    supabase
      .from("proizvod")
      .select("id, naziv, pakovanje, stanje, idealno, poruciti, napomena, raspodela(lokacija_id, kolicina)")
      .eq("projekat", projekat)
      .order("naziv"),
    supabase.from("lokacija").select("id, naziv, sala_id").eq("projekat", projekat).order("naziv"),
    supabase.from("sala").select("id, naziv").order("naziv"),
  ]);
  const error = p.error ?? l.error ?? s.error;
  if (error) throw new Error(`Greška pri učitavanju zaliha: ${error.message}`);

  return {
    proizvodi: (p.data as ProizvodRow[]).map((r) => ({
      id: r.id,
      naziv: r.naziv,
      pakovanje: r.pakovanje,
      stanje: r.stanje,
      idealno: r.idealno,
      poruciti: r.poruciti,
      napomena: r.napomena,
      raspodela: r.raspodela.map((x) => ({ lokacijaId: x.lokacija_id, kolicina: x.kolicina })),
    })),
    lokacije: (l.data as { id: string; naziv: string; sala_id: string | null }[]).map((r) => ({
      id: r.id,
      naziv: r.naziv,
      salaId: r.sala_id,
    })),
    sale: s.data as SalaIzbor[],
  };
}
