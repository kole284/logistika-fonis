"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/actions/result";
import { actionError, actionMember } from "@/lib/auth/dal";
import { promeni } from "@/lib/data/stanje";
import { validateKorak, validateSmena, type KorakInput, type SmenaInput } from "@/lib/masterplan";
import { validateOprema, validatePaket, type OpremaInput, type PaketInput } from "@/lib/oprema";
import { validatePrijava, type PrijavaInput } from "@/lib/pomocna";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validIds = (...ids: (string | null | undefined)[]) => ids.every((id) => !id || UUID.test(id));

/** Every page of the project shows parts of these (Dan-D, smene, masterplan). */
const revalidate = (projekat: string) => revalidatePath(`/${projekat}`, "layout");

async function worker(projekat: string, ...ids: (string | null | undefined)[]): Promise<string | null> {
  if (!validIds(...ids)) return "Neispravni podaci";
  const denied = await actionError("work", projekat);
  return denied ? `Nije sačuvano: ${denied}` : null;
}

function done(projekat: string, error: { message: string } | null, what = "sačuvano"): ActionResult {
  if (error) return { ok: false, error: `Nije ${what}: ${error.message}` };
  revalidate(projekat);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Masterplan
// ---------------------------------------------------------------------------

export async function saveKorak(projekat: string, id: string | null, input: KorakInput): Promise<ActionResult> {
  const denied = await worker(projekat, id, input.salaId);
  if (denied) return { ok: false, error: denied };
  const valid = validateKorak(input);
  if (!valid.ok) return valid;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("masterplan_korak").update(valid.value).eq("id", id).eq("projekat", projekat)
    : await supabase.from("masterplan_korak").insert({ ...valid.value, projekat });
  return done(projekat, error);
}

export async function deleteKorak(projekat: string, id: string): Promise<ActionResult> {
  const denied = await worker(projekat, id);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("masterplan_korak").delete().eq("id", id).eq("projekat", projekat);
  return done(projekat, error, "obrisano");
}

// ---------------------------------------------------------------------------
// Smene
// ---------------------------------------------------------------------------

async function setClanoviSmene(smenaId: string, clanovi: string[]): Promise<string | null> {
  const supabase = await createClient();
  const removed = await supabase.from("smena_clan").delete().eq("smena_id", smenaId);
  if (removed.error) return removed.error.message;
  if (clanovi.length === 0) return null;
  const added = await supabase.from("smena_clan").insert(clanovi.map((clan_id) => ({ smena_id: smenaId, clan_id })));
  return added.error?.message ?? null;
}

export async function saveSmena(projekat: string, id: string | null, input: SmenaInput): Promise<ActionResult> {
  const denied = await worker(projekat, id, input.sefId, ...input.clanovi);
  if (denied) return { ok: false, error: denied };
  const valid = validateSmena(input);
  if (!valid.ok) return valid;
  const { clanovi, ...row } = valid.value;
  const supabase = await createClient();
  let smenaId = id;
  if (id) {
    const { error } = await supabase.from("smena").update(row).eq("id", id).eq("projekat", projekat);
    if (error) return { ok: false, error: `Nije sačuvano: ${error.message}` };
  } else {
    const { data, error } = await supabase.from("smena").insert({ ...row, projekat }).select("id").single();
    if (error) return { ok: false, error: `Nije sačuvano: ${error.message}` };
    smenaId = data.id;
  }
  const cError = await setClanoviSmene(smenaId!, clanovi);
  revalidate(projekat);
  if (cError) return { ok: false, error: `Smena je sačuvana, ali ne i članovi: ${cError}` };
  return { ok: true };
}

export async function deleteSmena(projekat: string, id: string): Promise<ActionResult> {
  const denied = await worker(projekat, id);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("smena").delete().eq("id", id).eq("projekat", projekat);
  return done(projekat, error, "obrisano");
}

// ---------------------------------------------------------------------------
// Prijava pomoćne logistike
// ---------------------------------------------------------------------------

async function setSmenePrijave(prijavaId: string, smene: string[]): Promise<string | null> {
  const supabase = await createClient();
  const removed = await supabase.from("prijava_smena").delete().eq("prijava_id", prijavaId);
  if (removed.error) return removed.error.message;
  if (smene.length === 0) return null;
  const added = await supabase.from("prijava_smena").insert(smene.map((smena_id) => ({ prijava_id: prijavaId, smena_id })));
  return added.error?.message ?? null;
}

/** The signed-in member applies, or changes their application while it waits. */
export async function savePrijava(projekat: string, input: PrijavaInput): Promise<ActionResult> {
  if (!validIds(...input.smene)) return { ok: false, error: "Neispravni podaci" };
  const me = await actionMember(projekat);
  if ("error" in me) return { ok: false, error: `Prijava nije sačuvana: ${me.error}` };
  const valid = validatePrijava(input);
  if (!valid.ok) return valid;
  const { smene, ...row } = valid.value;

  const supabase = await createClient();
  const { data: postojeca } = await supabase
    .from("prijava")
    .select("id, status")
    .eq("projekat", projekat)
    .eq("email", me.email)
    .maybeSingle();
  if (postojeca && postojeca.status !== "nova") {
    return { ok: false, error: "Prijava je već obrađena. Za izmene se javi logistici." };
  }
  let prijavaId = postojeca?.id as string | undefined;
  if (prijavaId) {
    const { error } = await supabase.from("prijava").update(row).eq("id", prijavaId);
    if (error) return { ok: false, error: `Prijava nije sačuvana: ${error.message}` };
  } else {
    const { data, error } = await supabase.from("prijava").insert({ ...row, projekat, email: me.email }).select("id").single();
    if (error) return { ok: false, error: `Prijava nije sačuvana: ${error.message}` };
    prijavaId = data.id;
  }
  const sError = await setSmenePrijave(prijavaId!, smene);
  revalidate(projekat);
  if (sError) return { ok: false, error: `Prijava je sačuvana, ali ne i smene: ${sError}` };
  return { ok: true };
}

export async function withdrawPrijava(projekat: string): Promise<ActionResult> {
  const me = await actionMember(projekat);
  if ("error" in me) return { ok: false, error: me.error };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prijava")
    .delete()
    .eq("projekat", projekat)
    .eq("email", me.email)
    .eq("status", "nova")
    .select("id");
  if (error) return { ok: false, error: `Prijava nije povučena: ${error.message}` };
  if (data.length === 0) return { ok: false, error: "Obrađena prijava se ne povlači ovde. Javi se logistici." };
  revalidate(projekat);
  return { ok: true };
}

/**
 * Logistika accepts an application: the person joins pomoćna logistika
 * (or keeps their member row) and goes on the chosen shifts.
 */
export async function prihvatiPrijavu(projekat: string, id: string, smene: string[]): Promise<ActionResult> {
  const denied = await worker(projekat, id, ...smene);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from("prijava")
    .select("email, ime, telefon")
    .eq("id", id)
    .eq("projekat", projekat)
    .maybeSingle();
  if (error || !p) return { ok: false, error: error?.message ?? "Prijava ne postoji" };

  const { data: postojeci } = await supabase.from("clan").select("id").eq("projekat", projekat).eq("email", p.email).maybeSingle();
  let clanId = postojeci?.id as string | undefined;
  if (!clanId) {
    const { data, error: cError } = await supabase
      .from("clan")
      .insert({ projekat, ime: p.ime, email: p.email, telefon: p.telefon, pomocna: true })
      .select("id")
      .single();
    if (cError) return { ok: false, error: `Član nije dodat: ${cError.message}` };
    clanId = data.id;
  }
  if (smene.length > 0) {
    const { error: sError } = await supabase
      .from("smena_clan")
      .upsert(smene.map((smena_id) => ({ smena_id, clan_id: clanId })), { onConflict: "smena_id,clan_id", ignoreDuplicates: true });
    if (sError) return { ok: false, error: `Nije dodat u smene: ${sError.message}` };
  }
  const { error: uError } = await supabase.from("prijava").update({ status: "prihvacena" }).eq("id", id);
  return done(projekat, uError);
}

export async function setPrijavaStatus(projekat: string, id: string, status: "nova" | "odbijena"): Promise<ActionResult> {
  if (status !== "nova" && status !== "odbijena") return { ok: false, error: "Neispravni podaci" };
  const denied = await worker(projekat, id);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("prijava").update({ status }).eq("id", id).eq("projekat", projekat);
  return done(projekat, error);
}

// ---------------------------------------------------------------------------
// Oprema
// ---------------------------------------------------------------------------

/** Logistika saves any equipment; anyone else only their own (their email). */
export async function saveOprema(projekat: string, id: string | null, input: OpremaInput): Promise<ActionResult> {
  if (!validIds(id, input.salaId)) return { ok: false, error: "Neispravni podaci" };
  const me = await actionMember(projekat);
  if ("error" in me) return { ok: false, error: `Nije sačuvano: ${me.error}` };
  const valid = validateOprema(me.work ? input : { ...input, email: me.email });
  if (!valid.ok) return valid;
  const supabase = await createClient();
  const q = id
    ? supabase.from("oprema").update(valid.value).eq("id", id).eq("projekat", projekat)
    : supabase.from("oprema").insert({ ...valid.value, projekat });
  const { error } = await (me.work || !id ? q : q.eq("email", me.email));
  return done(projekat, error);
}

export async function setOpremaStanje(projekat: string, id: string, polje: "doneto" | "vraceno", vrednost: boolean): Promise<ActionResult> {
  if (!validIds(id) || (polje !== "doneto" && polje !== "vraceno")) return { ok: false, error: "Neispravni podaci" };
  const me = await actionMember(projekat);
  if ("error" in me) return { ok: false, error: me.error };
  const supabase = await createClient();
  let q = supabase.from("oprema").update({ [polje]: vrednost === true }).eq("id", id).eq("projekat", projekat);
  if (!me.work) q = q.eq("email", me.email);
  const { error } = await q;
  return done(projekat, error);
}

export async function deleteOprema(projekat: string, id: string): Promise<ActionResult> {
  if (!validIds(id)) return { ok: false, error: "Neispravni podaci" };
  const me = await actionMember(projekat);
  if ("error" in me) return { ok: false, error: me.error };
  const supabase = await createClient();
  let q = supabase.from("oprema").delete().eq("id", id).eq("projekat", projekat);
  if (!me.work) q = q.eq("email", me.email);
  const { error } = await q;
  return done(projekat, error, "obrisano");
}

// ---------------------------------------------------------------------------
// Paketi
// ---------------------------------------------------------------------------

export async function savePaket(projekat: string, id: string | null, input: PaketInput): Promise<ActionResult> {
  const denied = await worker(projekat, id, input.primaId, input.proizvodId);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  let pakovanje = 1;
  if (input.proizvodId) {
    const { data } = await supabase.from("proizvod").select("pakovanje").eq("id", input.proizvodId).eq("projekat", projekat).maybeSingle();
    if (!data) return { ok: false, error: "Proizvod ne postoji u ovom projektu" };
    pakovanje = data.pakovanje;
  }
  const valid = validatePaket(input, pakovanje);
  if (!valid.ok) return valid;
  const { error } = id
    ? await supabase.from("paket").update(valid.value).eq("id", id).eq("projekat", projekat)
    : await supabase.from("paket").insert({ ...valid.value, projekat });
  return done(projekat, error);
}

/** Marks a package received (or not); when it fills stock, `naStanje` adds its amount to the product. */
export async function setPaketPrimljen(projekat: string, id: string, primljen: boolean, naStanje = false): Promise<ActionResult> {
  const denied = await worker(projekat, id);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { data: before } = await supabase.from("paket").select("status").eq("id", id).eq("projekat", projekat).maybeSingle();
  if (!before) return { ok: false, error: "Paket ne postoji" };
  const { data, error } = await supabase
    .from("paket")
    .update({ status: primljen ? "primljen" : "najavljen", primljen_at: primljen ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("projekat", projekat)
    .select("proizvod_id, kolicina")
    .single();
  if (error) return { ok: false, error: `Nije sačuvano: ${error.message}` };
  let result: ActionResult = { ok: true };
  if (primljen && naStanje && before.status !== "primljen" && data.proizvod_id && data.kolicina) {
    const added = await promeni(projekat, data.proizvod_id, "dodaj", data.kolicina);
    if (!added.ok) result = { ok: false, error: `Paket je primljen, ali zalihe nisu uvećane: ${added.error}` };
  }
  revalidate(projekat);
  return result;
}

export async function deletePaket(projekat: string, id: string): Promise<ActionResult> {
  const denied = await worker(projekat, id);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("paket").delete().eq("id", id).eq("projekat", projekat);
  return done(projekat, error, "obrisano");
}
