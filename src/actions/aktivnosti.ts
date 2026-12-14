"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/actions/result";
import {
  canSetStatus,
  isStatus,
  validateAktivnost,
  type AktivnostInput,
  type Status,
} from "@/lib/aktivnosti";
import { actionError, getViewer } from "@/lib/auth/dal";
import { logistikaAccess, type LogistikaAccess } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

const PATH = "/aktivnosti";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The caller's logistika role, or an error when they may not work here. */
async function workerRole(): Promise<{ role: LogistikaAccess } | { error: string }> {
  const denied = await actionError("work");
  if (denied) return { error: denied };
  const viewer = await getViewer();
  return { role: logistikaAccess(viewer!.access!) };
}

async function currentStatus(id: string): Promise<Status | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("aktivnost").select("status").eq("id", id).maybeSingle();
  return data && isStatus(data.status) ? data.status : null;
}

async function setZaduzeni(id: string, zaduzeni: string[]): Promise<string | null> {
  if (!zaduzeni.every((z) => UUID.test(z))) return "neispravan član";
  const supabase = await createClient();
  const removed = await supabase.from("aktivnost_zaduzeni").delete().eq("aktivnost_id", id);
  if (removed.error) return removed.error.message;
  if (zaduzeni.length === 0) return null;
  const added = await supabase
    .from("aktivnost_zaduzeni")
    .insert(zaduzeni.map((clan_id) => ({ aktivnost_id: id, clan_id })));
  return added.error?.message ?? null;
}

export async function createAktivnost(input: AktivnostInput): Promise<ActionResult> {
  const who = await workerRole();
  if ("error" in who) return { ok: false, error: `Greška pri čuvanju: ${who.error}` };

  const valid = validateAktivnost(input);
  if (!valid.ok) return { ok: false, error: valid.error };
  const { zaduzeni, ...row } = valid.value;
  if (!canSetStatus(who.role, "ceka_se", row.status)) {
    return { ok: false, error: "Samo koordinator može da odobri aktivnost" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("aktivnost").insert(row).select("id").single();
  if (error) return { ok: false, error: `Greška pri čuvanju: ${error.message}` };

  const zError = await setZaduzeni(data.id, zaduzeni);
  revalidatePath(PATH);
  if (zError) return { ok: false, error: `Aktivnost je sačuvana, ali ne i zaduženi: ${zError}` };
  return { ok: true };
}

export async function updateAktivnost(id: string, input: AktivnostInput): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Neispravna aktivnost" };
  const who = await workerRole();
  if ("error" in who) return { ok: false, error: `Greška pri čuvanju: ${who.error}` };

  const valid = validateAktivnost(input);
  if (!valid.ok) return { ok: false, error: valid.error };
  const { zaduzeni, ...row } = valid.value;

  const from = await currentStatus(id);
  if (!from) return { ok: false, error: "Aktivnost ne postoji" };
  if (!canSetStatus(who.role, from, row.status)) {
    return { ok: false, error: "Samo koordinator može da odobri aktivnost ili da vrati odobrenu" };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("aktivnost").update(row).eq("id", id);
  if (error) return { ok: false, error: `Greška pri čuvanju: ${error.message}` };

  const zError = await setZaduzeni(id, zaduzeni);
  revalidatePath(PATH);
  if (zError) return { ok: false, error: `Izmene su sačuvane, ali ne i zaduženi: ${zError}` };
  return { ok: true };
}

export async function setStatus(id: string, status: Status): Promise<ActionResult> {
  if (!UUID.test(id) || !isStatus(status)) return { ok: false, error: "Neispravni podaci" };
  const who = await workerRole();
  if ("error" in who) return { ok: false, error: `Greška pri čuvanju: ${who.error}` };

  const from = await currentStatus(id);
  if (!from) return { ok: false, error: "Aktivnost ne postoji" };
  if (!canSetStatus(who.role, from, status)) {
    return { ok: false, error: "Samo koordinator može da odobri aktivnost ili da vrati odobrenu" };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("aktivnost").update({ status }).eq("id", id);
  if (error) return { ok: false, error: `Greška pri čuvanju: ${error.message}` };
  revalidatePath(PATH);
  return { ok: true };
}

export async function deleteAktivnost(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Neispravna aktivnost" };
  const who = await workerRole();
  if ("error" in who) return { ok: false, error: `Greška pri brisanju: ${who.error}` };

  const supabase = await createClient();
  const { error } = await supabase.from("aktivnost").delete().eq("id", id);
  if (error) return { ok: false, error: `Greška pri brisanju: ${error.message}` };
  revalidatePath(PATH);
  return { ok: true };
}
