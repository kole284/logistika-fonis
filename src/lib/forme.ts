/**
 * Google forms per project. The database lists only which Google form belongs
 * to which project and whose it is; title, link and responses come live from
 * Google through the `logistika-forms` Edge Function.
 */
import { canLead, canWork, type LogistikaAccess } from "@/lib/auth/roles";

export interface Forma {
  googleFormId: string;
  vlasnikEmail: string;
  /** null when Google couldn't be read (deleted form, missing delegation). */
  naslov: string | null;
  opis: string | null;
  linkZaPopunjavanje: string | null;
  createdAt: string;
  /** Made by the signed-in user. */
  moja: boolean;
}

export interface FormaRow {
  google_form_id: string;
  vlasnik_email: string;
  created_at: string;
  title: string | null;
  description: string | null;
  responder_uri: string | null;
  mine: boolean;
}

export const formaFromRow = (r: FormaRow): Forma => ({
  googleFormId: r.google_form_id,
  vlasnikEmail: r.vlasnik_email,
  naslov: r.title,
  opis: r.description,
  linkZaPopunjavanje: r.responder_uri,
  createdAt: r.created_at,
  moja: r.mine,
});

export interface Odgovori {
  naslov: string;
  opis: string | null;
  linkZaPopunjavanje: string | null;
  pitanja: { id: string; title: string }[];
  odgovori: { id: string; submitted: string; email: string | null; answers: Record<string, string> }[];
}

/** Who may take a form off the list: its maker (still in logistika) or the coordinator. */
export const mozeDaSkine = (role: LogistikaAccess, forma: Pick<Forma, "moja">) => canLead(role) || (forma.moja && canWork(role));

export const FORM_ID = /^[A-Za-z0-9_-]{10,200}$/;
export const MAX_NASLOV = 300;
export const MAX_OPIS = 5000;

/** Google's own editor; it can't be embedded, so it opens in a window. */
export const editUrl = (id: string) => `https://docs.google.com/forms/d/${encodeURIComponent(id)}/edit`;

/** Opens Google's editor in a window; false when the browser blocked it. */
export function openEditor(id: string): boolean {
  return window.open(editUrl(id), `forma-${id}`, "popup,width=1200,height=860") !== null;
}

/** Error message from a failed Edge Function call (its JSON `error`, when there is one). */
export async function porukaGreske(error: unknown): Promise<string> {
  const ctx = (error as { context?: unknown } | null)?.context;
  if (ctx instanceof Response) {
    const body = (await ctx.json().catch(() => null)) as { error?: unknown } | null;
    if (typeof body?.error === "string") return body.error;
  }
  return error instanceof Error ? error.message : "prazan odgovor";
}
