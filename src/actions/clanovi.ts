"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/actions/result";
import { actionError } from "@/lib/auth/dal";
import { validateClan, type ClanInput } from "@/lib/clanovi";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidate(projekat: string) {
  revalidatePath(`/${projekat}`, "layout");
}

function readable(message: string): string {
  return message.includes("clan_projekat_email_key") ? "Član sa tim mejlom već postoji" : message;
}

export async function saveClan(projekat: string, id: string | null, input: ClanInput): Promise<ActionResult> {
  if (id !== null && !UUID.test(id)) return { ok: false, error: "Neispravan član" };
  const denied = await actionError("work", projekat);
  if (denied) return { ok: false, error: `Greška pri čuvanju: ${denied}` };

  const valid = validateClan(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("clan").update(valid.value).eq("id", id).eq("projekat", projekat)
    : await supabase.from("clan").insert({ ...valid.value, projekat });
  if (error) return { ok: false, error: `Greška pri čuvanju: ${readable(error.message)}` };
  revalidate(projekat);
  return { ok: true };
}

export async function deleteClan(projekat: string, id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Neispravan član" };
  const denied = await actionError("work", projekat);
  if (denied) return { ok: false, error: `Greška pri brisanju: ${denied}` };

  const supabase = await createClient();
  const { error } = await supabase.from("clan").delete().eq("id", id).eq("projekat", projekat);
  if (error) return { ok: false, error: `Greška pri brisanju: ${error.message}` };
  revalidate(projekat);
  return { ok: true };
}
