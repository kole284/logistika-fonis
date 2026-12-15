import { describe, expect, it } from "vitest";
import { editUrl, FORM_ID, formaFromRow, mozeDaSkine, porukaGreske } from "@/lib/forme";
import { izvozOdgovori } from "@/lib/izvoz";

describe("forme", () => {
  it("maps the Edge Function row", () => {
    const f = formaFromRow({
      google_form_id: "1AbC_def-GHIjk",
      vlasnik_email: "matija@fonis.rs",
      created_at: "2026-12-15T10:00:00Z",
      title: "Majice",
      description: null,
      responder_uri: "https://docs.google.com/forms/d/e/x/viewform",
      mine: true,
    });
    expect(f).toMatchObject({ googleFormId: "1AbC_def-GHIjk", naslov: "Majice", moja: true, opis: null });
  });

  it("lets the maker (still in logistika) or the coordinator take a form off", () => {
    expect(mozeDaSkine("member", { moja: true })).toBe(true);
    expect(mozeDaSkine("member", { moja: false })).toBe(false);
    expect(mozeDaSkine("viewer", { moja: true })).toBe(false);
    expect(mozeDaSkine("lead", { moja: false })).toBe(true);
    expect(mozeDaSkine("admin", { moja: false })).toBe(true);
  });

  it("accepts only Google form IDs", () => {
    expect(FORM_ID.test("1FAIpQLSf_abc-DEF123")).toBe(true);
    expect(FORM_ID.test("../../etc")).toBe(false);
    expect(FORM_ID.test("kratko")).toBe(false);
    expect(editUrl("1FAIpQLSf_abc-DEF123")).toBe("https://docs.google.com/forms/d/1FAIpQLSf_abc-DEF123/edit");
  });

  it("reads the error the Edge Function sent", async () => {
    const err = Object.assign(new Error("Edge Function returned a non-2xx status code"), {
      context: new Response(JSON.stringify({ error: "Forme pravi logistika projekta" }), { status: 403 }),
    });
    expect(await porukaGreske(err)).toBe("Forme pravi logistika projekta");
    expect(await porukaGreske(new Error("mreža"))).toBe("mreža");
    expect(await porukaGreske(null)).toBe("prazan odgovor");
  });

  it("exports responses one row per response, in Belgrade time", () => {
    const t = izvozOdgovori({
      naslov: "Majice: veličine?",
      pitanja: [
        { id: "a", title: "Ime" },
        { id: "b", title: "Veličina" },
      ],
      odgovori: [
        { submitted: "2026-12-15T22:30:00Z", email: "x@fonis.rs", answers: { a: "Ana", b: "M" } },
        { submitted: "2026-12-16T08:00:00Z", email: null, answers: { a: "Bane" } },
      ],
    });
    expect(t.naziv).toBe("Majice  veličine");
    expect(t.kolone.map((k) => k.naslov)).toEqual(["Datum", "Vreme", "Mejl", "Ime", "Veličina"]);
    expect(t.redovi).toEqual([
      ["2026-12-15", "23:30", "x@fonis.rs", "Ana", "M"],
      ["2026-12-16", "09:00", null, "Bane", null],
    ]);
  });
});
