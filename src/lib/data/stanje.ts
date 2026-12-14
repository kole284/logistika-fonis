import "server-only";

import type { ActionResult } from "@/actions/result";
import { createClient } from "@/lib/supabase/server";
import { MAX_KOLICINA, parseKolicina } from "@/lib/zalihe";

export type PromenaStanja = "dodaj" | "oduzmi" | "postavi";

/** Changes stock by an amount ("2×24", "5p") without overwriting someone else's change made meanwhile. */
export async function promeni(projekat: string, id: string, nacin: PromenaStanja, koliko: string | number): Promise<ActionResult> {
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
  if (updated.error) return { ok: false, error: `Nije sačuvano: ${updated.error.message.includes("manje od raspoređenog") ? "Stanje ne može biti manje od onoga što je raspoređeno po lokacijama" : updated.error.message}` };
  if (updated.data.length === 0) return { ok: false, error: "Neko je u međuvremenu promenio stanje. Osveži i pokušaj ponovo." };
  return { ok: true };
}
