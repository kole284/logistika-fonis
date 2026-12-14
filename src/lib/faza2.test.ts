import { describe, expect, it } from "vitest";
import { duplaZaduzenja, ljudiUSmeni, mojeSmene, pokrivenost, redniBrojevi, validateKorak, validateSmena, type Korak, type Smena } from "./masterplan";
import { nijeVraceno, validateOprema, validatePaket, type Oprema } from "./oprema";
import { imeIzMejla, validatePrijava } from "./pomocna";
import { byDay, isNow, parseRange, rangeLabel, rangesOverlap, sadaISledece, toRangeInput } from "./vreme";

// December: Belgrade is UTC+1.
const iso = (d: string, t: string) => new Date(`2026-12-${d}T${t}:00+01:00`).toISOString();

function smena(id: string, od: string, do_: string, sefId: string | null, clanovi: string[], dan = "19"): Smena {
  return { id, pocetak: iso(dan, od), kraj: iso(dan, do_), sefId, clanovi, napomena: null };
}
function korak(id: string, od: string, do_: string | null, brojLjudi: number | null): Korak {
  return { id, pocetak: iso("19", od), kraj: do_ ? iso("19", do_) : null, naziv: id, zaduzeni: null, brojLjudi, podzadaci: null, salaId: null };
}

describe("vreme", () => {
  it("parses a range in Belgrade time", () => {
    const r = parseRange({ datum: "2026-12-19", od: "08:00", do: "10:30" });
    expect(r).toEqual({ ok: true, value: { pocetak: "2026-12-19T07:00:00.000Z", kraj: "2026-12-19T09:30:00.000Z" } });
  });
  it("an end before the start is the next day (night shift)", () => {
    const r = parseRange({ datum: "2026-12-19", od: "23:00", do: "06:00" }, true);
    expect(r.ok && r.value.kraj).toBe("2026-12-20T05:00:00.000Z");
  });
  it("requires an end for shifts, not for steps", () => {
    expect(parseRange({ datum: "2026-12-19", od: "08:00", do: "" }, true).ok).toBe(false);
    expect(parseRange({ datum: "2026-12-19", od: "08:00", do: "" })).toEqual({ ok: true, value: { pocetak: "2026-12-19T07:00:00.000Z", kraj: null } });
    expect(parseRange({ datum: "2026-12-19", od: "08:00", do: "08:00" }).ok).toBe(false);
    expect(parseRange({ datum: "", od: "08:00", do: "" }).ok).toBe(false);
  });
  it("round-trips to form fields and labels", () => {
    const r = { pocetak: iso("19", "07:45"), kraj: iso("19", "08:20") };
    expect(toRangeInput(r, "x")).toEqual({ datum: "2026-12-19", od: "07:45", do: "08:20" });
    expect(rangeLabel(r)).toBe("07:45–08:20");
    expect(rangeLabel({ pocetak: r.pocetak, kraj: null })).toBe("07:45");
  });
  it("overlap, now and a step without end lasting 30 min", () => {
    const a = { pocetak: iso("19", "08:00"), kraj: null };
    expect(rangesOverlap(a, { pocetak: iso("19", "08:20"), kraj: iso("19", "09:00") })).toBe(true);
    expect(rangesOverlap(a, { pocetak: iso("19", "08:30"), kraj: iso("19", "09:00") })).toBe(false);
    expect(isNow(a, new Date(iso("19", "08:29")))).toBe(true);
    expect(isNow(a, new Date(iso("19", "08:30")))).toBe(false);
  });
  it("groups by day and finds now and next", () => {
    const list = [korak("b", "12:00", "13:00", null), korak("a", "08:00", "09:00", null), { ...korak("c", "08:00", null, null), pocetak: iso("20", "08:00") }];
    expect(byDay(list).map((d) => [d.date, d.items.map((x) => x.id)])).toEqual([
      ["2026-12-19", ["a", "b"]],
      ["2026-12-20", ["c"]],
    ]);
    const { sada, sledece } = sadaISledece(list, new Date(iso("19", "08:30")), 1);
    expect(sada.map((x) => x.id)).toEqual(["a"]);
    expect(sledece.map((x) => x.id)).toEqual(["b"]);
  });
});

describe("masterplan i smene", () => {
  const smene = [smena("s2", "14:00", "20:00", "m", ["x", "y"]), smena("s1", "08:00", "14:00", "n", ["x", "n"])];

  it("counts the head once and numbers shifts by start", () => {
    expect(ljudiUSmeni(smene[1])).toEqual(["n", "x"]);
    expect([...redniBrojevi(smene)]).toEqual([
      ["s1", 1],
      ["s2", 2],
    ]);
  });
  it("coverage: masterplan asks 4, shift has 2 → fali", () => {
    expect(pokrivenost(korak("k", "09:00", "10:00", 4), smene)).toEqual({ ima: 2, treba: 4, fali: true, bezSmene: false });
    // Across the change of shifts both count.
    expect(pokrivenost(korak("k", "13:30", "14:30", 4), smene)).toEqual({ ima: 4, treba: 4, fali: false, bezSmene: false });
    expect(pokrivenost(korak("k", "21:00", "22:00", null), smene)).toEqual({ ima: 0, treba: null, fali: false, bezSmene: true });
  });
  it("my shifts and double bookings", () => {
    expect(mojeSmene(smene, "x").map((s) => s.id).sort()).toEqual(["s1", "s2"]);
    expect(mojeSmene(smene, null)).toEqual([]);
    expect(duplaZaduzenja(smene)).toEqual([]);
    const preklop = [...smene, smena("s3", "13:00", "15:00", null, ["y"])];
    expect(duplaZaduzenja(preklop).map((d) => [d.clanId, d.a.id, d.b.id])).toEqual([["y", "s3", "s2"]]);
  });
  it("validates a step", () => {
    const base = { datum: "2026-12-19", od: "07:45", do: "08:20", naziv: " Prijem  timova ", zaduzeni: "Logistika", brojLjudi: "4", podzadaci: " a \n\n b ", salaId: "" };
    expect(validateKorak(base)).toEqual({
      ok: true,
      value: { pocetak: iso("19", "07:45"), kraj: iso("19", "08:20"), naziv: "Prijem timova", zaduzeni: "Logistika", broj_ljudi: 4, podzadaci: "a\nb", sala_id: null },
    });
    expect(validateKorak({ ...base, brojLjudi: "" }).ok && validateKorak({ ...base, brojLjudi: "" })).toMatchObject({ value: { broj_ljudi: null } });
    expect(validateKorak({ ...base, brojLjudi: "0" }).ok).toBe(false);
    expect(validateKorak({ ...base, brojLjudi: "2.5" }).ok).toBe(false);
    expect(validateKorak({ ...base, naziv: "  " }).ok).toBe(false);
  });
  it("validates a shift: end required, head not also a member", () => {
    const base = { datum: "2026-12-19", od: "08:00", do: "14:00", sefId: "n", clanovi: ["x", "n", "x"], napomena: "" };
    expect(validateSmena(base)).toMatchObject({ ok: true, value: { sef_id: "n", clanovi: ["x"], napomena: null } });
    expect(validateSmena({ ...base, do: "" }).ok).toBe(false);
  });
});

describe("pomoćna logistika", () => {
  const base = { ime: " Pera  Perić ", telefon: "064 123 4567", napomena: "", smene: ["a", "a", "b"] };
  it("validates an application", () => {
    expect(validatePrijava(base)).toEqual({ ok: true, value: { ime: "Pera Perić", telefon: "064 123 4567", napomena: null, smene: ["a", "b"] } });
    expect(validatePrijava({ ...base, smene: [] }).ok).toBe(false);
    expect(validatePrijava({ ...base, telefon: "zovi me" }).ok).toBe(false);
    expect(validatePrijava({ ...base, ime: "" }).ok).toBe(false);
  });
  it("guesses a name from the email", () => {
    expect(imeIzMejla("nikola.zivojinovic@fonis.rs")).toBe("Nikola Zivojinovic");
    expect(imeIzMejla("ana@fonis.rs")).toBe("Ana");
  });
});

describe("oprema i paketi", () => {
  it("validates equipment", () => {
    const base = { vrsta: "kuvalo" as const, oznaka: "", vlasnik: " Ana ", email: "Ana@Fonis.rs", salaId: "", napomena: "" };
    expect(validateOprema(base)).toEqual({
      ok: true,
      value: { vrsta: "kuvalo", oznaka: null, vlasnik: "Ana", email: "ana@fonis.rs", sala_id: null, napomena: null },
    });
    expect(validateOprema({ ...base, email: "ana" }).ok).toBe(false);
    expect(validateOprema({ ...base, vlasnik: "" }).ok).toBe(false);
    expect(validateOprema({ ...base, vrsta: "lampa" as never }).ok).toBe(false);
  });
  it("counts what is out and not returned", () => {
    const o = (doneto: boolean, vraceno: boolean) => ({ doneto, vraceno }) as Oprema;
    expect(nijeVraceno([o(true, false), o(true, true), o(false, false)])).toBe(1);
  });
  it("validates a package, with amounts in packs", () => {
    const base = { partner: "Coca-Cola", sadrzaj: "sokovi", ocekujeSe: "2026-12-18", primaId: "", proizvodId: "p", kolicina: "6p + 3", napomena: "" };
    expect(validatePaket(base, 24)).toMatchObject({ ok: true, value: { kolicina: 147, proizvod_id: "p", prima_id: null } });
    expect(validatePaket({ ...base, proizvodId: "" }, 24).ok).toBe(false);
    expect(validatePaket({ ...base, kolicina: "" }, 24)).toMatchObject({ ok: true, value: { kolicina: null } });
    expect(validatePaket({ ...base, kolicina: "puno" }, 24).ok).toBe(false);
    expect(validatePaket({ ...base, ocekujeSe: "18.12." }, 24).ok).toBe(false);
  });
});
