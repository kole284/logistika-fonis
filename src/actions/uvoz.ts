"use server";

import { revalidatePath } from "next/cache";
import { validateStavka, type StavkaInput } from "@/lib/agenda";
import { canSetStatus, validateAktivnost, type AktivnostInput } from "@/lib/aktivnosti";
import { actionError, actionRole } from "@/lib/auth/dal";
import { validateClan, type ClanInput } from "@/lib/clanovi";
import { MAX_UVOZ, norm } from "@/lib/excel";
import { validateKorak, validateSmena, type KorakInput, type SmenaInput } from "@/lib/masterplan";
import { createClient } from "@/lib/supabase/server";
import { validateProizvod, type ProizvodInput } from "@/lib/zalihe";

/**
 * Excel import: many rows at once, through the same validation as the forms.
 * Rows already in the panel (same name and start, same product or email) are
 * skipped or updated, so importing the same file twice adds nothing twice.
 * Not one transaction: on an error, rows before it stay imported.
 */
export type UvozResult = { ok: true; dodato: number; izmenjeno: number; preskoceno: number; upozorenje?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function guard(projekat: string, inputs: unknown): Promise<string | null> {
  if (!Array.isArray(inputs) || inputs.length < 1) return "Nema redova za uvoz";
  if (inputs.length > MAX_UVOZ) return `Najviše ${MAX_UVOZ} redova odjednom`;
  const denied = await actionError("work", projekat);
  return denied ? `Uvoz nije uspeo: ${denied}` : null;
}

/** Validates every row; the first bad one stops the import before anything is written. */
function validateAll<I, V>(inputs: I[], validate: (i: I) => { ok: true; value: V } | { ok: false; error: string }): { ok: true; values: V[] } | { ok: false; error: string } {
  const values: V[] = [];
  for (const [i, input] of inputs.entries()) {
    const v = validate(input);
    if (!v.ok) return { ok: false, error: `Red ${i + 1} u pregledu: ${v.error}` };
    values.push(v.value);
  }
  return { ok: true, values };
}

const done = (projekat: string, r: { dodato: number; izmenjeno?: number; preskoceno: number; upozorenje?: string }): UvozResult => {
  revalidatePath(`/${projekat}`, "layout");
  return { ok: true, izmenjeno: 0, ...r };
};

const fail = (error: { message: string }): UvozResult => ({ ok: false, error: `Uvoz nije uspeo: ${error.message}` });

export async function uvozAktivnosti(projekat: string, inputs: AktivnostInput[]): Promise<UvozResult> {
  const denied = await guard(projekat, inputs);
  if (denied) return { ok: false, error: denied };
  const role = (await actionRole(projekat))!;
  // No assignees from a sheet: names there aren't member ids.
  const valid = validateAll(inputs, (i) => validateAktivnost({ ...i, zaduzeni: [], saradnja: [], ceoTim: false }));
  if (!valid.ok) return valid;
  let snizeno = 0;
  const rows = valid.values.map((v) => {
    const { zaduzeni, ...row } = v;
    void zaduzeni;
    if (!canSetStatus(role, "ceka_se", row.status)) {
      snizeno++;
      return { ...row, status: "poslato_na_proveru" as const };
    }
    return row;
  });

  const supabase = await createClient();
  const { data: postojece, error: rErr } = await supabase.from("aktivnost").select("naziv").eq("projekat", projekat);
  if (rErr) return fail(rErr);
  const ima = new Set(postojece.map((a) => norm(a.naziv)));
  const nove = rows.filter((r) => !ima.has(norm(r.naziv)) && (ima.add(norm(r.naziv)), true));
  if (nove.length) {
    const { error } = await supabase.from("aktivnost").insert(nove.map((r) => ({ ...r, projekat })));
    if (error) return fail(error);
  }
  return done(projekat, {
    dodato: nove.length,
    preskoceno: rows.length - nove.length,
    upozorenje: snizeno ? `${snizeno} odobrenih je uvezeno kao „poslato na proveru“: odobrava koordinator.` : undefined,
  });
}

export async function uvozAgenda(projekat: string, inputs: StavkaInput[]): Promise<UvozResult> {
  const denied = await guard(projekat, inputs);
  if (denied) return { ok: false, error: denied };
  if (!inputs.every((i) => i.sale.every((s) => UUID.test(s)))) return { ok: false, error: "Neispravna sala" };
  const valid = validateAll(inputs, validateStavka);
  if (!valid.ok) return valid;

  const supabase = await createClient();
  const { data: postojece, error: rErr } = await supabase.from("agenda_stavka").select("naziv, pocetak").eq("projekat", projekat);
  if (rErr) return fail(rErr);
  const key = (r: { naziv: string; pocetak: string }) => `${norm(r.naziv)}|${Date.parse(r.pocetak)}`;
  const ima = new Set(postojece.map(key));
  let dodato = 0;
  for (const { sale, ...row } of valid.values) {
    if (ima.has(key(row))) continue;
    ima.add(key(row));
    const { data, error } = await supabase.from("agenda_stavka").insert({ ...row, projekat }).select("id").single();
    if (error) return fail(error);
    if (sale.length) {
      const s = await supabase.from("agenda_sala").insert(sale.map((sala_id) => ({ stavka_id: data.id, sala_id })));
      if (s.error) return fail(s.error);
    }
    dodato++;
  }
  return done(projekat, { dodato, preskoceno: valid.values.length - dodato });
}

export async function uvozMasterplan(projekat: string, inputs: KorakInput[]): Promise<UvozResult> {
  const denied = await guard(projekat, inputs);
  if (denied) return { ok: false, error: denied };
  if (!inputs.every((i) => !i.salaId || UUID.test(i.salaId))) return { ok: false, error: "Neispravna sala" };
  const valid = validateAll(inputs, validateKorak);
  if (!valid.ok) return valid;

  const supabase = await createClient();
  const { data: postojece, error: rErr } = await supabase.from("masterplan_korak").select("naziv, pocetak").eq("projekat", projekat);
  if (rErr) return fail(rErr);
  const key = (r: { naziv: string; pocetak: string }) => `${norm(r.naziv)}|${Date.parse(r.pocetak)}`;
  const ima = new Set(postojece.map(key));
  const nove = valid.values.filter((r) => !ima.has(key(r)) && (ima.add(key(r)), true));
  if (nove.length) {
    const { error } = await supabase.from("masterplan_korak").insert(nove.map((r) => ({ ...r, projekat })));
    if (error) return fail(error);
  }
  return done(projekat, { dodato: nove.length, preskoceno: valid.values.length - nove.length });
}

export async function uvozSmene(projekat: string, inputs: SmenaInput[]): Promise<UvozResult> {
  const denied = await guard(projekat, inputs);
  if (denied) return { ok: false, error: denied };
  if (!inputs.every((i) => (!i.sefId || UUID.test(i.sefId)) && i.clanovi.every((c) => UUID.test(c)))) return { ok: false, error: "Neispravan član" };
  const valid = validateAll(inputs, validateSmena);
  if (!valid.ok) return valid;

  const supabase = await createClient();
  const { data: postojece, error: rErr } = await supabase.from("smena").select("pocetak, kraj").eq("projekat", projekat);
  if (rErr) return fail(rErr);
  const key = (r: { pocetak: string; kraj: string }) => `${Date.parse(r.pocetak)}|${Date.parse(r.kraj)}`;
  const ima = new Set(postojece.map(key));
  let dodato = 0;
  for (const { clanovi, ...row } of valid.values) {
    if (ima.has(key(row))) continue;
    ima.add(key(row));
    const { data, error } = await supabase.from("smena").insert({ ...row, projekat }).select("id").single();
    if (error) return fail(error);
    if (clanovi.length) {
      const c = await supabase.from("smena_clan").insert(clanovi.map((clan_id) => ({ smena_id: data.id, clan_id })));
      if (c.error) return fail(c.error);
    }
    dodato++;
  }
  return done(projekat, { dodato, preskoceno: valid.values.length - dodato });
}

/** Products by name: new ones are added, existing ones get the sheet's stock and ideal amount. */
export async function uvozZalihe(projekat: string, inputs: ProizvodInput[]): Promise<UvozResult> {
  const denied = await guard(projekat, inputs);
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { data: postojeci, error: rErr } = await supabase.from("proizvod").select("id, naziv, pakovanje").eq("projekat", projekat);
  if (rErr) return fail(rErr);
  const byNaziv = new Map(postojeci.map((p) => [norm(p.naziv), p]));
  // An existing product keeps its pack size unless the sheet gives one.
  const valid = validateAll(inputs, (i) => {
    const p = byNaziv.get(norm(i.naziv));
    return validateProizvod(p && !i.pakovanje.trim() ? { ...i, pakovanje: String(p.pakovanje) } : i);
  });
  if (!valid.ok) return valid;

  let dodato = 0;
  let izmenjeno = 0;
  for (const row of valid.values) {
    const p = byNaziv.get(norm(row.naziv));
    if (p) {
      const { error } = await supabase
        .from("proizvod")
        .update({ stanje: row.stanje, idealno: row.idealno, pakovanje: row.pakovanje, ...(row.napomena ? { napomena: row.napomena } : {}) })
        .eq("id", p.id)
        .eq("projekat", projekat);
      if (error) return fail({ message: `${row.naziv}: ${error.message.includes("manje od raspoređenog") ? "stanje je manje od raspoređenog po lokacijama" : error.message}` });
      izmenjeno++;
    } else {
      const { data, error } = await supabase.from("proizvod").insert({ ...row, projekat }).select("id, naziv, pakovanje").single();
      if (error) return fail(error);
      byNaziv.set(norm(row.naziv), data);
      dodato++;
    }
  }
  return done(projekat, { dodato, izmenjeno, preskoceno: 0 });
}

/** Members by email (or name, without one): new ones are added, existing ones updated. */
export async function uvozClanovi(projekat: string, inputs: ClanInput[]): Promise<UvozResult> {
  const denied = await guard(projekat, inputs);
  if (denied) return { ok: false, error: denied };
  const valid = validateAll(inputs, validateClan);
  if (!valid.ok) return valid;
  const supabase = await createClient();
  const { data: postojeci, error: rErr } = await supabase.from("clan").select("id, ime, email").eq("projekat", projekat);
  if (rErr) return fail(rErr);
  let dodato = 0;
  let izmenjeno = 0;
  for (const row of valid.values) {
    const p = postojeci.find((c) => (row.email ? c.email === row.email : !c.email && norm(c.ime) === norm(row.ime)));
    if (p) {
      const { error } = await supabase.from("clan").update(row).eq("id", p.id).eq("projekat", projekat);
      if (error) return fail(error);
      izmenjeno++;
    } else {
      const { data, error } = await supabase.from("clan").insert({ ...row, projekat }).select("id, ime, email").single();
      if (error) return fail(error);
      postojeci.push(data);
      dodato++;
    }
  }
  return done(projekat, { dodato, izmenjeno, preskoceno: 0 });
}
