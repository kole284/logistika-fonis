import "server-only";

import { isStatus, isTim, type Aktivnost, type Clan } from "@/lib/aktivnosti";
import { createClient } from "@/lib/supabase/server";

interface AktivnostRow {
  id: string;
  naziv: string;
  opis: string | null;
  rok: string | null;
  status: string;
  ceo_tim: boolean;
  saradnja: string[];
  napomena: string | null;
  aktivnost_zaduzeni: { clan_id: string }[];
}

/** The project's activities with who is assigned. RLS: any FONIS member reads. */
export async function fetchAktivnosti(projekat: string): Promise<Aktivnost[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("aktivnost")
    .select("id, naziv, opis, rok, status, ceo_tim, saradnja, napomena, aktivnost_zaduzeni(clan_id)")
    .eq("projekat", projekat)
    .order("rok", { ascending: true, nullsFirst: false });
  if (error) throw new Error(`Greška pri učitavanju aktivnosti: ${error.message}`);

  return (data as AktivnostRow[]).map((row) => ({
    id: row.id,
    naziv: row.naziv,
    opis: row.opis,
    rok: row.rok,
    status: isStatus(row.status) ? row.status : "ceka_se",
    ceoTim: row.ceo_tim,
    saradnja: row.saradnja.filter(isTim),
    napomena: row.napomena,
    zaduzeni: row.aktivnost_zaduzeni.map((z) => z.clan_id),
  }));
}

/** The project's logistika team, alphabetically. */
export async function fetchClanovi(projekat: string): Promise<Clan[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clan")
    .select("id, ime, email, telefon, pomocna")
    .eq("projekat", projekat)
    .order("ime", { ascending: true });
  if (error) throw new Error(`Greška pri učitavanju članova: ${error.message}`);
  return data as Clan[];
}
