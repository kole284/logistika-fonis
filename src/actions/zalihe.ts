"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/actions/result";
import { actionError } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { MAX_KOLICINA, parseKolicina, validateLokacija, validateProizvod, type ProizvodInput } from "@/lib/zalihe";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const revalidate = (projekat: string) => revalidatePath(`/${projekat}/zalihe`);

/** Database messages people can act on. */
function readable(message: string): string {
  if (message.includes("proizvod_projekat_naziv_key")) return "Proizvod sa tim nazivom već postoji";
  if (message.includes("lokacija_projekat_naziv_key")) return "Lokacija sa tim nazivom već postoji";
  if (message.includes("prelazi stanje")) return "Na lokacijama bi bilo više nego što ima na stanju";
  if (message.includes("manje od raspoređenog")) return "Stanje ne može biti manje od onoga što je raspoređeno po lokacijama";
  return message;
}

async function guard(projekat: string, ...ids: (string | null)[]): Promise<string | null> {
  if (!ids.every((id) => id === null || UUID.test(id))) return "Neispravni podaci";
  const denied = await actionError("work", projekat);
  return denied ? `Nije sačuvano: ${denied}` : null;
}

// ---------------------------------------------------------------------------
// Proizvodi
// ---------------------------------------------------------------------------

export async function saveProizvod(projekat: string, id: string | null, input: ProizvodInput): Promise<ActionResult> {
  const denied = await guard(projekat, id);
  if (denied) return { ok: false, error: denied };
  const valid = validateProizvod(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("proizvod").update(valid.value).eq("id", id).eq("projekat", projekat)
    : await supabase.from("proizvod").insert({ ...valid.value, projekat });
  if (error) return { ok: false, error: `Nije sačuvano: ${readable(error.message)}` };
  revalidate(projekat);
  return { ok: true };
}

export async function deleteProizvod(projekat: string, id: string): Promise<ActionResult> {
  const denied = await guard(projekat, id);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("proizvod").delete().eq("id", id).eq("projekat", projekat);
  if (error) return { ok: false, error: `Nije obrisano: ${error.message}` };
  revalidate(projekat);
  return { ok: true };
}

export type PromenaStanja = "dodaj" | "oduzmi" | "postavi";

/** Changes stock by an amount ("2×24", "5p") without overwriting someone else's change made meanwhile. */
async function promeni(projekat: string, id: string, nacin: PromenaStanja, koliko: string | number): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("proizvod")
    .select("stanje, pakovanje")
    .eq("id", id)
    .eq("projekat", projekat)
    .maybeSingle();
  if (error) return { ok: false, error: `Nije sačuvano: ${error.message}` };
  if (!data) return { ok: false, error: "Proizvod ne postoji" };

  const n = typeof koliko === "number" ? koliko : parseKolicina(koliko, data.pakovanje);
  if (n === null) return { ok: false, error: "Količina nije ispravna (npr. 24, 2×24 ili 2p)" };
  const novo = nacin === "postavi" ? n : nacin === "dodaj" ? data.stanje + n : data.stanje - n;
  if (novo < 0) return { ok: false, error: `Na stanju je samo ${data.stanje}` };
  if (novo > MAX_KOLICINA) return { ok: false, error: "Stanje je preveliko" };

  const updated = await supabase
    .from("proizvod")
    .update({ stanje: novo })
    .eq("id", id)
    .eq("projekat", projekat)
    .eq("stanje", data.stanje)
    .select("id");
  if (updated.error) return { ok: false, error: `Nije sačuvano: ${readable(updated.error.message)}` };
  if (updated.data.length === 0) return { ok: false, error: "Neko je u međuvremenu promenio stanje. Osveži i pokušaj ponovo." };
  return { ok: true };
}

export async function promeniStanje(projekat: string, id: string, nacin: PromenaStanja, koliko: string): Promise<ActionResult> {
  if (!["dodaj", "oduzmi", "postavi"].includes(nacin)) return { ok: false, error: "Neispravni podaci" };
  const denied = await guard(projekat, id);
  if (denied) return { ok: false, error: denied };
  const result = await promeni(projekat, id, nacin, koliko);
  revalidate(projekat);
  return result;
}

// ---------------------------------------------------------------------------
// Lokacije i raspodela
// ---------------------------------------------------------------------------

export async function saveLokacija(projekat: string, id: string | null, input: { naziv: string; salaId: string }): Promise<ActionResult> {
  const denied = await guard(projekat, id, input.salaId || null);
  if (denied) return { ok: false, error: denied };
  const valid = validateLokacija(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("lokacija").update(valid.value).eq("id", id).eq("projekat", projekat)
    : await supabase.from("lokacija").insert({ ...valid.value, projekat });
  if (error) return { ok: false, error: `Nije sačuvano: ${readable(error.message)}` };
  revalidate(projekat);
  return { ok: true };
}

export async function deleteLokacija(projekat: string, id: string): Promise<ActionResult> {
  const denied = await guard(projekat, id);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("lokacija").delete().eq("id", id).eq("projekat", projekat);
  if (error) return { ok: false, error: `Nije obrisano: ${error.message}` };
  revalidate(projekat);
  return { ok: true };
}

/** How much of a product is at a location; "0" or empty takes it off. */
export async function setRaspodela(projekat: string, proizvodId: string, lokacijaId: string, koliko: string): Promise<ActionResult> {
  const denied = await guard(projekat, proizvodId, lokacijaId);
  if (denied) return { ok: false, error: denied };

  const supabase = await createClient();
  const { data: p } = await supabase
    .from("proizvod")
    .select("pakovanje")
    .eq("id", proizvodId)
    .eq("projekat", projekat)
    .maybeSingle();
  if (!p) return { ok: false, error: "Proizvod ne postoji" };
  const kolicina = koliko.trim() ? parseKolicina(koliko, p.pakovanje) : 0;
  if (kolicina === null) return { ok: false, error: "Količina nije ispravna (npr. 48 ili 2×24)" };

  const { error } =
    kolicina === 0
      ? await supabase.from("raspodela").delete().eq("proizvod_id", proizvodId).eq("lokacija_id", lokacijaId)
      : await supabase
          .from("raspodela")
          .upsert({ proizvod_id: proizvodId, lokacija_id: lokacijaId, kolicina }, { onConflict: "proizvod_id,lokacija_id" });
  if (error) return { ok: false, error: `Nije sačuvano: ${readable(error.message)}` };
  revalidate(projekat);
  return { ok: true };
}
