import { createClient } from "npm:@supabase/supabase-js@2";

// Google forme za panel logistike, po projektu. Kao `forms` iz HR panela, ali
// spisak je u "public-logistika".forma, a prava su prava logistike. HR-ova
// funkcija `forms` i tabela public.form se ne diraju.
//
// Poziva se sa JWT-om prijavljenog korisnika (verify_jwt ostaje uključen).
// Prava proverava baza: upiti i rpc idu kao taj korisnik (RLS, can_work).
// Servisni ključ se koristi samo za upis na spisak.
//
//   { action: "list", projekat }
//     Forme projekta, sa naslovom i linkom za popunjavanje iz Google-a.
//   { action: "create", projekat, title, description? }
//     Pravi Google formu na nalogu pozivaoca (domain-wide delegation servisnog
//     naloga FONIS-a, pa samo @fonis.rs), otvara je za odgovore i upisuje na
//     spisak. Samo logistika projekta (can_work).
//   { action: "responses", google_form_id }
//     Pitanja i svi odgovori. Logistika projekta čita kao vlasnik forme;
//     ostali kao oni sami, pa odlučuje deljenje u Google-u.
//
// Isti servisni nalog i iste delegacije kao HR (GOOGLE_SERVICE_ACCOUNT_JSON):
//   https://www.googleapis.com/auth/forms.body
//   https://www.googleapis.com/auth/forms.responses.readonly

const SCHEMA = "public-logistika";
const FORMS_BODY_SCOPE = "https://www.googleapis.com/auth/forms.body";
const FORMS_RESPONSES_SCOPE = "https://www.googleapis.com/auth/forms.responses.readonly";
const FORMS_API = "https://forms.googleapis.com/v1/forms";
const ALLOWED_DOMAIN = "@fonis.rs";
const MAX_TITLE = 300;
const MAX_DESCRIPTION = 5000;
const MAX_PAGES = 20;
const SLUG = /^[a-z0-9-]{2,40}$/;
const FORM_ID = /^[A-Za-z0-9_-]{10,200}$/;

type ServiceAccount = { client_email: string; private_key: string; private_key_id?: string; token_uri?: string };

const json = (body: Record<string, unknown>, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const base64url = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const utf8 = (value: string) => new TextEncoder().encode(value);

const parseServiceAccount = (raw: string): ServiceAccount | null => {
  try {
    const parsed = JSON.parse(raw) as ServiceAccount;
    return parsed.client_email && parsed.private_key ? parsed : null;
  } catch {
    return null;
  }
};

// Token za `subject` preko servisnog naloga (JWT bearer grant).
const getGoogleToken = async (account: ServiceAccount, subject: string, scope: string): Promise<string> => {
  const tokenUri = account.token_uri ?? "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT", kid: account.private_key_id };
  const claims = { iss: account.client_email, sub: subject, scope, aud: tokenUri, iat: now, exp: now + 3600 };
  const unsigned = `${base64url(utf8(JSON.stringify(header)))}.${base64url(utf8(JSON.stringify(claims)))}`;
  const pem = account.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, utf8(unsigned)));
  const response = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${base64url(signature)}`,
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.access_token !== "string") throw new Error(`token ${response.status} ${body.error ?? ""}`.trim());
  return body.access_token;
};

const google = async (token: string, url: string, init: RequestInit = {}) => {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`forms ${response.status} ${body?.error?.status ?? ""}`.trim());
  return body;
};

type Question = { id: string; title: string };

// deno-lint-ignore no-explicit-any
const questionsOf = (form: any): Question[] => {
  const questions: Question[] = [];
  for (const item of form.items ?? []) {
    const single = item.questionItem?.question?.questionId;
    if (single) questions.push({ id: single, title: item.title ?? "" });
    for (const row of item.questionGroupItem?.questions ?? []) {
      questions.push({ id: row.questionId, title: `${item.title ?? ""} — ${row.rowQuestion?.title ?? ""}` });
    }
  }
  return questions;
};

// deno-lint-ignore no-explicit-any
const answerText = (answer: any): string => {
  // deno-lint-ignore no-explicit-any
  if (answer?.textAnswers?.answers) return answer.textAnswers.answers.map((a: any) => a.value ?? "").join(", ");
  // deno-lint-ignore no-explicit-any
  if (answer?.fileUploadAnswers?.answers) return answer.fileUploadAnswers.answers.map((a: any) => a.fileName ?? a.fileId).join(", ");
  return "";
};

Deno.serve(async (req) => {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const secret = Deno.env.get("SB_SECRET") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const accountJson = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (!url || !anonKey || !secret || !accountJson) {
    console.error("Missing required configuration");
    return json({ error: "Internal server error" }, 500);
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const serviceAccount = parseServiceAccount(accountJson);
  if (!serviceAccount) {
    console.error("GOOGLE_SERVICE_ACCOUNT_JSON is not a valid service account key");
    return json({ error: "Internal server error" }, 500);
  }

  const authorization = req.headers.get("Authorization") ?? "";
  const jwt = authorization.replace(/^Bearer\s+/i, "");
  const options = { auth: { persistSession: false, autoRefreshToken: false }, db: { schema: SCHEMA } };
  // Kao prijavljeni korisnik: RLS i can_work važe za njega.
  const asUser = createClient(url, anonKey, { ...options, global: { headers: { Authorization: `Bearer ${jwt}` } } });

  const { data: userData, error: userError } = await asUser.auth.getUser(jwt);
  const userId = userData?.user?.id;
  const userEmail = userData?.user?.email?.toLowerCase();
  if (userError || !userId || !userEmail) return json({ error: "Niste prijavljeni" }, 401);

  // deno-lint-ignore no-explicit-any
  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const canWork = async (projekat: string): Promise<boolean | null> => {
    const { data, error } = await asUser.rpc("can_work", { p_projekat: projekat });
    if (error) {
      console.error("can_work failed", error.code);
      return null;
    }
    return data === true;
  };

  // ---- list ---------------------------------------------------------------------
  if (payload?.action === "list") {
    const projekat = typeof payload.projekat === "string" ? payload.projekat : "";
    if (!SLUG.test(projekat)) return json({ error: "Neispravan projekat" }, 400);
    const { data: rows, error } = await asUser
      .from("forma")
      .select("google_form_id, projekat, vlasnik_email, napravio, created_at")
      .eq("projekat", projekat)
      .order("created_at", { ascending: false });
    if (error || !rows) return json({ error: "Greška pri čitanju spiska formi" }, 500);

    const tokens = new Map<string, Promise<string>>();
    const tokenFor = (owner: string) => {
      if (!tokens.has(owner)) tokens.set(owner, getGoogleToken(serviceAccount, owner, FORMS_BODY_SCOPE));
      return tokens.get(owner)!;
    };
    const forms = await Promise.all(
      rows.map(async (row) => {
        const base = { ...row, mine: row.napravio === userId };
        try {
          const info = await google(await tokenFor(row.vlasnik_email), `${FORMS_API}/${row.google_form_id}`);
          return { ...base, title: info.info?.title ?? "(bez naslova)", description: info.info?.description ?? null, responder_uri: info.responderUri ?? null };
        } catch (error) {
          console.warn("Could not read form", row.google_form_id, String(error));
          return { ...base, title: null, description: null, responder_uri: null };
        }
      }),
    );
    return json({ forms }, 200);
  }

  // ---- create -------------------------------------------------------------------
  if (payload?.action === "create") {
    const projekat = typeof payload.projekat === "string" ? payload.projekat : "";
    const title = typeof payload.title === "string" ? payload.title.trim() : "";
    const description = typeof payload.description === "string" ? payload.description.trim() : "";
    if (!SLUG.test(projekat)) return json({ error: "Neispravan projekat" }, 400);
    if (title === "" || title.length > MAX_TITLE || description.length > MAX_DESCRIPTION) {
      return json({ error: `Naslov mora imati 1 do ${MAX_TITLE} karaktera` }, 400);
    }
    const allowed = await canWork(projekat);
    if (allowed === null) return json({ error: "Greška pri proveri naloga" }, 500);
    if (!allowed) return json({ error: "Forme pravi logistika projekta" }, 403);
    if (!userEmail.endsWith(ALLOWED_DOMAIN)) return json({ error: "Forme mogu da prave samo @fonis.rs nalozi" }, 403);

    let formId: string;
    let responderUri: string;
    try {
      const token = await getGoogleToken(serviceAccount, userEmail, FORMS_BODY_SCOPE);
      const created = await google(token, FORMS_API, { method: "POST", body: JSON.stringify({ info: { title, documentTitle: title } }) });
      formId = created.formId;
      responderUri = created.responderUri;
      if (description) {
        await google(token, `${FORMS_API}/${formId}:batchUpdate`, {
          method: "POST",
          body: JSON.stringify({ requests: [{ updateFormInfo: { info: { description }, updateMask: "description" } }] }),
        });
      }
      // Forme napravljene preko API-ja kreću neobjavljene; otvori je za odgovore.
      try {
        await google(token, `${FORMS_API}/${formId}:setPublishSettings`, {
          method: "POST",
          body: JSON.stringify({ publishSettings: { publishState: { isPublished: true, isAcceptingResponses: true } }, updateMask: "publishState" }),
        });
      } catch (error) {
        console.warn("Could not publish the form", String(error));
      }
    } catch (error) {
      console.error("Google Forms failed for user", userId, String(error));
      return json({ error: "Google nije dozvolio pravljenje forme (proveri delegaciju u Google Admin-u)" }, 502);
    }

    // Upis na spisak: samo ovde, servisnim ključem (authenticated nema INSERT).
    const admin = createClient(url, secret, options);
    const { error: insertError } = await admin
      .from("forma")
      .insert({ google_form_id: formId, projekat, vlasnik_email: userEmail, napravio: userId });
    if (insertError) {
      console.error("Failed to list the form", insertError.code);
      return json({ error: "Forma je napravljena u Google-u, ali nije dodata na spisak" }, 500);
    }
    return json({ form: { google_form_id: formId, responder_uri: responderUri, title } }, 200);
  }

  // ---- responses ----------------------------------------------------------------
  if (payload?.action === "responses") {
    const googleFormId = typeof payload.google_form_id === "string" ? payload.google_form_id : "";
    if (!FORM_ID.test(googleFormId)) return json({ error: "Forma nije na spisku" }, 404);
    const { data: form, error: formError } = await asUser
      .from("forma")
      .select("google_form_id, projekat, vlasnik_email")
      .eq("google_form_id", googleFormId)
      .maybeSingle();
    if (formError) return json({ error: "Greška pri čitanju forme" }, 500);
    if (!form) return json({ error: "Forma nije na spisku" }, 404);

    const maker = await canWork(form.projekat);
    if (maker === null) return json({ error: "Greška pri proveri naloga" }, 500);
    const reader = maker ? form.vlasnik_email : userEmail;
    const needsAccess = () =>
      json({ error: "Forma ti nije podeljena. Otvori je u Google-u i zatraži pristup.", needs_access: true }, 403);
    if (!reader.endsWith(ALLOWED_DOMAIN)) return needsAccess();

    try {
      const token = await getGoogleToken(serviceAccount, reader, `${FORMS_BODY_SCOPE} ${FORMS_RESPONSES_SCOPE}`);
      const definition = await google(token, `${FORMS_API}/${form.google_form_id}`);
      const questions = questionsOf(definition);
      const responses: { id: string; submitted: string; email: string | null; answers: Record<string, string> }[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const list = await google(
          token,
          `${FORMS_API}/${form.google_form_id}/responses${pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : ""}`,
        );
        for (const response of list.responses ?? []) {
          const answers: Record<string, string> = {};
          for (const [questionId, answer] of Object.entries(response.answers ?? {})) answers[questionId] = answerText(answer);
          responses.push({
            id: response.responseId,
            submitted: response.lastSubmittedTime ?? response.createTime,
            email: response.respondentEmail ?? null,
            answers,
          });
        }
        pageToken = list.nextPageToken;
        if (!pageToken) break;
      }
      responses.sort((a, b) => a.submitted.localeCompare(b.submitted));
      return json(
        {
          title: definition.info?.title ?? "",
          description: definition.info?.description ?? null,
          responder_uri: definition.responderUri ?? null,
          projekat: form.projekat,
          questions,
          responses,
        },
        200,
      );
    } catch (error) {
      const message = String(error);
      if (!maker && /forms (403|404)/.test(message)) return needsAccess();
      console.error("Reading responses failed", form.google_form_id, message);
      return json({ error: "Google nije dozvolio čitanje odgovora (proveri delegaciju u Google Admin-u)" }, 502);
    }
  }

  return json({ error: "Nepoznata radnja" }, 400);
});
