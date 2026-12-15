"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/actions/result";
import { actionError } from "@/lib/auth/dal";
import { FORM_ID, MAX_NASLOV, MAX_OPIS, porukaGreske } from "@/lib/forme";
import { createClient } from "@/lib/supabase/server";

/**
 * Forms. Making one goes through the `logistika-forms` Edge Function (it needs
 * the Google service account); taking one off the list is a plain delete that
 * RLS allows to the maker or the coordinator. The checks here only fail early.
 */

export type NapraviFormuResult = { ok: true; googleFormId: string } | { ok: false; error: string };

export async function napraviFormu(projekat: string, naslov: string, opis: string): Promise<NapraviFormuResult> {
  const cist = naslov.trim();
  if (cist === "" || cist.length > MAX_NASLOV) return { ok: false, error: `Naslov mora imati 1 do ${MAX_NASLOV} karaktera` };
  if (opis.length > MAX_OPIS) return { ok: false, error: "Opis je predugačak" };
  const denied = await actionError("work", projekat);
  if (denied) return { ok: false, error: `Forma nije napravljena: ${denied}` };

  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ form: { google_form_id: string } }>("logistika-forms", {
    body: { action: "create", projekat, title: cist, description: opis.trim() },
  });
  if (error || !data?.form) return { ok: false, error: `Forma nije napravljena: ${await porukaGreske(error)}` };
  revalidatePath(`/${projekat}/forme`);
  return { ok: true, googleFormId: data.form.google_form_id };
}

/** Takes the form off the panel's list; it stays in Google Forms. */
export async function skiniFormu(projekat: string, googleFormId: string): Promise<ActionResult> {
  if (!FORM_ID.test(googleFormId)) return { ok: false, error: "Neispravni podaci" };
  const denied = await actionError("work", projekat);
  if (denied) return { ok: false, error: `Nije skinuto: ${denied}` };
  const supabase = await createClient();
  const { data, error } = await supabase.from("forma").delete().eq("projekat", projekat).eq("google_form_id", googleFormId).select("google_form_id");
  if (error) return { ok: false, error: `Nije skinuto: ${error.message}` };
  if (!data?.length) return { ok: false, error: "Nije skinuto: formu skida onaj ko ju je napravio ili koordinator" };
  revalidatePath(`/${projekat}/forme`);
  return { ok: true };
}
