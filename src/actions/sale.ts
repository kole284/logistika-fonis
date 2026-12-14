"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/actions/result";
import { validateStavka, type StavkaInput } from "@/lib/agenda";
import { actionError } from "@/lib/auth/dal";
import { isRect, validateSala, type Rect, type SalaInput } from "@/lib/sale";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Rooms are shared, so every project's pages change.
function revalidate() {
  revalidatePath("/", "layout");
}

function readable(message: string): string {
  if (message.includes("sala_naziv_key")) return "Sala sa tim nazivom već postoji";
  return message;
}

async function guard(projekat: string, verb: string): Promise<string | null> {
  const denied = await actionError("work", projekat);
  return denied ? `Greška pri ${verb}: ${denied}` : null;
}

/**
 * Add or edit a room. The room itself (name, floor, capacity) is shared;
 * namena, period and napomena are saved for this project only. Returns the
 * room's id, so the UI can go on to draw it.
 */
export async function saveSala(
  projekat: string,
  id: string | null,
  input: SalaInput,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (id !== null && !UUID.test(id)) return { ok: false, error: "Neispravna sala" };
  const denied = await guard(projekat, "čuvanju");
  if (denied) return { ok: false, error: denied };
  const valid = validateSala(input);
  if (!valid.ok) return valid;
  const { namena, koristi_se_od, koristi_se_do, napomena, ...sala } = valid.value;

  const supabase = await createClient();
  const result = id
    ? await supabase.from("sala").update(sala).eq("id", id).select("id").single()
    : await supabase.from("sala").insert(sala).select("id").single();
  if (result.error) return { ok: false, error: `Greška pri čuvanju: ${readable(result.error.message)}` };
  const salaId: string = result.data.id;

  const usage = { namena, koristi_se_od, koristi_se_do, napomena };
  const { error } = Object.values(usage).every((v) => v === null)
    ? await supabase.from("sala_projekat").delete().eq("sala_id", salaId).eq("projekat", projekat)
    : await supabase
        .from("sala_projekat")
        .upsert({ sala_id: salaId, projekat, ...usage }, { onConflict: "sala_id,projekat" });
  revalidate();
  if (error) return { ok: false, error: `Sala je sačuvana, ali ne i namena i period: ${error.message}` };
  return { ok: true, id: salaId };
}

/** Where the room is drawn on its floor; null removes it from the map. */
export async function setMapa(projekat: string, id: string, rect: Rect | null): Promise<ActionResult> {
  if (!UUID.test(id) || (rect !== null && !isRect(rect))) return { ok: false, error: "Neispravni podaci" };
  const denied = await guard(projekat, "čuvanju");
  if (denied) return { ok: false, error: denied };

  const supabase = await createClient();
  const { error } = await supabase
    .from("sala")
    .update(
      rect
        ? { mapa_x: rect.x, mapa_y: rect.y, mapa_w: rect.w, mapa_h: rect.h }
        : { mapa_x: null, mapa_y: null, mapa_w: null, mapa_h: null },
    )
    .eq("id", id);
  if (error) return { ok: false, error: `Greška pri čuvanju: ${error.message}` };
  revalidate();
  return { ok: true };
}

/** Who holds the room's key; null: back at the porter's desk. */
export async function setKljuc(projekat: string, salaId: string, clanId: string | null): Promise<ActionResult> {
  if (!UUID.test(salaId) || (clanId !== null && !UUID.test(clanId))) return { ok: false, error: "Neispravni podaci" };
  const denied = await guard(projekat, "čuvanju");
  if (denied) return { ok: false, error: denied };

  const supabase = await createClient();
  const { error } = clanId
    ? await supabase
        .from("kljuc")
        .upsert({ sala_id: salaId, clan_id: clanId, preuzet_at: new Date().toISOString() }, { onConflict: "sala_id" })
    : await supabase.from("kljuc").delete().eq("sala_id", salaId);
  if (error) return { ok: false, error: `Greška pri čuvanju: ${error.message}` };
  revalidate();
  return { ok: true };
}

export async function deleteSala(projekat: string, id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Neispravna sala" };
  const denied = await guard(projekat, "brisanju");
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("sala").delete().eq("id", id);
  if (error) return { ok: false, error: `Greška pri brisanju: ${error.message}` };
  revalidate();
  return { ok: true };
}

async function setStavkaSale(id: string, sale: string[]): Promise<string | null> {
  if (!sale.every((s) => UUID.test(s))) return "neispravna sala";
  const supabase = await createClient();
  const removed = await supabase.from("agenda_sala").delete().eq("stavka_id", id);
  if (removed.error) return removed.error.message;
  if (sale.length === 0) return null;
  const added = await supabase.from("agenda_sala").insert(sale.map((sala_id) => ({ stavka_id: id, sala_id })));
  return added.error?.message ?? null;
}

export async function saveStavka(projekat: string, id: string | null, input: StavkaInput): Promise<ActionResult> {
  if (id !== null && !UUID.test(id)) return { ok: false, error: "Neispravna stavka" };
  const denied = await guard(projekat, "čuvanju");
  if (denied) return { ok: false, error: denied };
  const valid = validateStavka(input);
  if (!valid.ok) return valid;
  const { sale, ...row } = valid.value;

  const supabase = await createClient();
  const result = id
    ? await supabase.from("agenda_stavka").update(row).eq("id", id).eq("projekat", projekat).select("id").single()
    : await supabase.from("agenda_stavka").insert({ ...row, projekat }).select("id").single();
  if (result.error) return { ok: false, error: `Greška pri čuvanju: ${result.error.message}` };

  const salaError = await setStavkaSale(result.data.id, sale);
  revalidate();
  if (salaError) return { ok: false, error: `Stavka je sačuvana, ali ne i sale: ${salaError}` };
  return { ok: true };
}

export async function deleteStavka(projekat: string, id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Neispravna stavka" };
  const denied = await guard(projekat, "brisanju");
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("agenda_stavka").delete().eq("id", id).eq("projekat", projekat);
  if (error) return { ok: false, error: `Greška pri brisanju: ${error.message}` };
  revalidate();
  return { ok: true };
}
