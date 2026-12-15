import "server-only";

import { formaFromRow, FORM_ID, porukaGreske, type Forma, type FormaRow, type Odgovori } from "@/lib/forme";
import { createClient } from "@/lib/supabase/server";

const FUNKCIJA = "logistika-forms";

/** The project's forms, with title and link from Google. */
export async function fetchForme(projekat: string): Promise<Forma[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ forms: FormaRow[] }>(FUNKCIJA, { body: { action: "list", projekat } });
  if (error || !data?.forms) throw new Error(`Greška pri učitavanju formi: ${await porukaGreske(error)}`);
  return data.forms.map(formaFromRow);
}

export type OdgovoriResult = { ok: true; data: Odgovori & { projekat: string } } | { ok: false; error: string; needsAccess: boolean };

/** Questions and responses of one form; Google's sharing decides for those outside logistika. */
export async function fetchOdgovori(googleFormId: string): Promise<OdgovoriResult> {
  if (!FORM_ID.test(googleFormId)) return { ok: false, error: "Forma nije na spisku", needsAccess: false };
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{
    title: string;
    description: string | null;
    responder_uri: string | null;
    projekat: string;
    questions: Odgovori["pitanja"];
    responses: Odgovori["odgovori"];
  }>(FUNKCIJA, { body: { action: "responses", google_form_id: googleFormId } });
  if (error || !data) {
    const ctx = (error as { context?: unknown } | null)?.context;
    const needsAccess = ctx instanceof Response && ctx.status === 403;
    return { ok: false, error: await porukaGreske(error), needsAccess };
  }
  return {
    ok: true,
    data: {
      naslov: data.title,
      opis: data.description,
      linkZaPopunjavanje: data.responder_uri,
      projekat: data.projekat,
      pitanja: data.questions,
      odgovori: data.responses,
    },
  };
}
