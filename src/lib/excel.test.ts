import { describe, expect, it } from "vitest";
import {
  brojLjudi,
  date,
  datumDana,
  nadjiClana,
  nadjiSale,
  norm,
  statusIzTeksta,
  time,
  uvozAgenda,
  uvozAktivnosti,
  uvozClanovi,
  uvozMasterplan,
  uvozSmene,
  uvozZalihe,
  type Cell,
} from "./excel";
import { izvozMasterplan, izvozSmene, izvozZalihe } from "./izvoz";
import { validateKorak, type Korak, type Smena } from "./masterplan";
import { validateProizvod } from "./zalihe";

// Excel times come as dates on 1899-12-30 (UTC), dates at midnight UTC.
const t = (hm: string) => new Date(`1899-12-30T${hm}:00Z`);
const d = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const sheet = (rows: Cell[][]) => ({ name: "Lист1", rows });

describe("ćelije", () => {
  it("normalizes names", () => {
    expect(norm("  Đorđe  ŠEVIĆ ")).toBe("djordje sevic");
  });
  it("reads times and dates in any form", () => {
    expect(time(t("07:45"))).toBe("07:45");
    expect(time("7.30")).toBe("07:30");
    expect(time("9h")).toBe("09:00");
    expect(time(0.5)).toBe("12:00");
    expect(time("Kraj dana")).toBe("");
    expect(date(d("2026-10-01"))).toBe("2026-10-01");
    expect(date("1.10.2026.")).toBe("2026-10-01");
    expect(date("12.12./13.12.")).toBe("");
  });
  it("needed people and statuses", () => {
    expect(brojLjudi("3-4 osobe")).toBe("4");
    expect(brojLjudi("svi slobodni")).toBe("");
    expect(brojLjudi(2)).toBe("2");
    expect(statusIzTeksta("POTVRDJENO")).toBe("odobreno");
    expect(statusIzTeksta("DODELJENO")).toBe("dodeljeno");
    expect(statusIzTeksta("CEKA SE")).toBe("ceka_se");
  });
  it("weekdays from the first day (Saturday 19.12.2026.)", () => {
    expect(datumDana("Subota", "2026-12-19")).toBe("2026-12-19");
    expect(datumDana(" Subota/Nedelja", "2026-12-19")).toBe("2026-12-19");
    expect(datumDana("Nedelja", "2026-12-19")).toBe("2026-12-20");
    expect(datumDana("19.12.2026.", "2026-12-01")).toBe("2026-12-19");
    expect(datumDana("", "2026-12-19")).toBe("");
  });
});

describe("imena", () => {
  const sale = ["Amfiteatar 4", "Sala 08", "Sala 09", "Sala 40", "Sala 50", "Čitaonica 1"].map((naziv, i) => ({ id: `s${i}`, naziv }));
  it("matches rooms the way people write them", () => {
    expect(nadjiSale("AMF 4", sale)).toEqual({ ids: ["s0"], nepoznate: [] });
    expect(nadjiSale("sala 8,9", sale)).toEqual({ ids: ["s1", "s2"], nepoznate: [] });
    expect(nadjiSale("40,50,60", sale)).toEqual({ ids: ["s3", "s4"], nepoznate: ["60"] });
    expect(nadjiSale("stara citaonica", sale)).toEqual({ ids: [], nepoznate: ["stara citaonica"] });
    expect(nadjiSale("", sale)).toEqual({ ids: [], nepoznate: [] });
  });
  const clanovi = [
    { id: "a", ime: "Ana Vesnić", email: "ana.vesnic@fonis.rs" },
    { id: "b", ime: "Dušan Ivković", email: null },
    { id: "c", ime: "Ana Radoš", email: null },
  ];
  it("finds members by full name, surname or email, not when ambiguous", () => {
    expect(nadjiClana("Vesnic", clanovi)).toBe("a");
    expect(nadjiClana("Ivković", clanovi)).toBe("b");
    expect(nadjiClana("dusan ivkovic", clanovi)).toBe("b");
    expect(nadjiClana("ana.vesnic@fonis.rs", clanovi)).toBe("a");
    expect(nadjiClana("Ana", clanovi)).toBeNull();
    expect(nadjiClana("Ja", clanovi)).toBeNull();
  });
});

describe("uvoz", () => {
  it("aktivnosti from Deadline.xlsx", () => {
    const u = uvozAktivnosti(
      sheet([
        ["AKTIVNOST", "ROK", "STATUS", "NAPOMENA"],
        ["AGENDA", d("2026-10-01"), "POTVRDJENO", null],
        ["OBROCI", d("2026-10-15"), "DODELJENO", "radi se sa cr-om"],
        [null, null, null, null],
        ["PAKETI", "neodredjeno", "CEKA SE", null],
      ]),
    );
    expect(u.redovi.map((r) => [r.red, r.input.naziv, r.input.rok, r.input.status, r.input.napomena])).toEqual([
      [2, "AGENDA", "2026-10-01", "odobreno", ""],
      [3, "OBROCI", "2026-10-15", "dodeljeno", "radi se sa cr-om"],
      [5, "PAKETI", "", "ceka_se", ""],
    ]);
    expect(u.napomene).toEqual(["Red 5: rok „neodredjeno“ nije datum, aktivnost ide bez roka."]);
  });

  it("agenda: rooms matched, unknown ones go to the note, after midnight is the next day", () => {
    const sale = [{ id: "amf4", naziv: "Amfiteatar 4" }];
    const u = uvozAgenda(
      sheet([
        ["AKTIVNOST", "POCETAK", "KRAJ", "SALA", "NAPOMENA"],
        ["otvaranje", t("10:00"), t("10:15"), "AMF 4", null],
        ["vecera", t("20:00"), t("22:30"), "stara citaonica", null],
        ["dorucak", t("06:00"), t("08:00"), "AMF 4", "mozda od 5:30"],
        ["kraj rada", null, t("11:00"), null, null],
      ]),
      "2026-12-19",
      sale,
    );
    expect(u.redovi.map((r) => [r.input.datum, r.input.pocetak, r.input.kraj, r.input.sale, r.input.napomena, r.greska])).toEqual([
      ["2026-12-19", "10:00", "10:15", ["amf4"], "", undefined],
      ["2026-12-19", "20:00", "22:30", [], "sala: stara citaonica", undefined],
      ["2026-12-20", "06:00", "08:00", ["amf4"], "mozda od 5:30", undefined],
      ["2026-12-19", "", "11:00", [], "", "nema vreme početka"],
    ]);
    expect(u.napomene).toHaveLength(1);
  });

  it("masterplan: rows without a time are sub-tasks; parallel steps stay on the same day", () => {
    const u = uvozMasterplan(
      sheet([
        ["Početak", "Kraj", "Aktivnost", "Zadužen/a", "Broj ljudi"],
        [t("07:00"), t("07:15"), "Dolazak logistike", null, null],
        [null, null, "Preuzeti ključeve", null, null],
        [null, null, "Uzeti mikrofon", null, null],
        [t("08:30"), t("09:15"), "Priprema AMF 4", "Logistika", "3-4 osobe"],
        [t("08:00"), t("08:30"), "Paralelno: stolovi", "Logistika", 2],
        [t("23:00"), t("01:00"), "Noćna tura", null, "svi slobodni"],
        [t("02:00"), t("03:00"), "Posle ponoći", null, null],
      ]),
      "2026-12-19",
    );
    expect(u.redovi.map((r) => [r.input.datum, r.input.od, r.input.naziv, r.input.brojLjudi, r.input.podzadaci])).toEqual([
      ["2026-12-19", "07:00", "Dolazak logistike", "", "Preuzeti ključeve\nUzeti mikrofon"],
      ["2026-12-19", "08:30", "Priprema AMF 4", "4", ""],
      ["2026-12-19", "08:00", "Paralelno: stolovi", "2", ""],
      ["2026-12-19", "23:00", "Noćna tura", "", ""],
      ["2026-12-20", "02:00", "Posle ponoći", "", ""],
    ]);
    expect(u.redovi.every((r) => validateKorak(r.input).ok)).toBe(true);
  });

  it("smene: surnames, days, night shift, 'Kraj dana', unknown people noted", () => {
    const clanovi = [
      { id: "v", ime: "Ana Vesnić", email: null },
      { id: "i", ime: "Dušan Ivković", email: null },
      { id: "s", ime: "Marko Stević", email: null },
      { id: "r", ime: "Mila Radoš", email: null },
    ];
    const u = uvozSmene(
      sheet([
        [null, "Rbr. smene", "Šef smene", "Početak", "Kraj", "Dan", "Podredjeni"],
        [null, "1.", "Vesnić", t("07:30"), t("11:00"), "Subota", "Rados/Ivkovic"],
        [null, "5.", "Radoš", t("23:00"), t("06:00"), " Subota/Nedelja", "Ja"],
        [null, "8.", "Ivković/Stević", t("16:00"), "Kraj dana", "Nedelja", "Rados"],
      ]),
      "2026-12-19",
      clanovi,
    );
    expect(u.redovi.map((r) => [r.input.datum, r.input.od, r.input.do, r.input.sefId, r.input.clanovi])).toEqual([
      ["2026-12-19", "07:30", "11:00", "v", ["r", "i"]],
      ["2026-12-19", "23:00", "06:00", "r", []],
      ["2026-12-20", "16:00", "23:59", "i", ["s", "r"]],
    ]);
    expect(u.napomene).toEqual([
      "Red 3: ne znam ko je „Ja“ (nema ga u Članovima ili ima više takvih), preskočen.",
      "Red 4: više šefova, prvi je šef, ostali su u smeni.",
    ]);
  });

  it("zalihe: header under a title row, stock as an expression, totals skipped", () => {
    const u = uvozZalihe(
      sheet([
        ["Magacin", null, null, null, null, null],
        ["proizvod", "stanje", "poruciti", "poruciti", "stanje", "idealna kolicina"],
        ["guarana obicna", "24 * 1 + 33", 0, 0, 57, 57],
        ["guarana zero", " 24 * 2 + 12*2 + 6", 0, 0, 78, 78],
        ["voda", 31, 480, 480, 31, 511],
        [null, null, null, null, null, 1907],
      ]),
    );
    expect(u.redovi.map((r) => [r.input.naziv, r.input.stanje, r.input.idealno])).toEqual([
      ["guarana obicna", "24 × 1 + 33", "57"],
      ["guarana zero", "24 × 2 + 12×2 + 6", "78"],
      ["voda", "31", "511"],
    ]);
    const v = validateProizvod(u.redovi[1].input);
    expect(v.ok && v.value.stanje).toBe(78);
  });

  it("članovi and a missing header", () => {
    const u = uvozClanovi(sheet([["Ime i prezime", "Mejl", "Telefon", "Pomoćna"], ["Pera Perić", "pera@fonis.rs", "064 111 2222", "da"], ["Mika", null, null, null]]));
    expect(u.redovi.map((r) => [r.input.ime, r.input.email, r.input.pomocna])).toEqual([
      ["Pera Perić", "pera@fonis.rs", true],
      ["Mika", "", false],
    ]);
    expect(uvozClanovi(sheet([["nešto", "drugo"]])).napomene[0]).toMatch(/zaglavlje/);
  });
});

describe("izvoz se vraća uvozom", () => {
  const iso = (dan: string, hm: string) => new Date(`${dan}T${hm}:00+01:00`).toISOString();
  it("masterplan round trip", () => {
    const koraci: Korak[] = [
      { id: "1", pocetak: iso("2026-12-19", "07:00"), kraj: iso("2026-12-19", "07:15"), naziv: "Dolazak", zaduzeni: "Logistika", brojLjudi: 3, podzadaci: "ključevi\nmikrofon", salaId: "s12" },
      { id: "2", pocetak: iso("2026-12-20", "02:00"), kraj: null, naziv: "Noć", zaduzeni: null, brojLjudi: null, podzadaci: null, salaId: null },
    ];
    const sale = [{ id: "s12", naziv: "Sala 12" }];
    const tab = izvozMasterplan(koraci, sale);
    const u = uvozMasterplan(sheet([tab.kolone.map((k) => k.naslov), ...tab.redovi]), "2026-01-01", sale);
    expect(u.redovi[0].input.salaId).toBe("s12");
    expect(u.redovi.map((r) => [r.input.datum, r.input.od, r.input.do, r.input.naziv, r.input.brojLjudi, r.input.podzadaci])).toEqual([
      ["2026-12-19", "07:00", "07:15", "Dolazak", "3", "ključevi\nmikrofon"],
      ["2026-12-20", "02:00", "", "Noć", "", ""],
    ]);
  });
  it("smene round trip by names", () => {
    const clanovi = [
      { id: "a", ime: "Ana Vesnić", email: null },
      { id: "b", ime: "Dušan Ivković", email: null },
    ];
    const smene: Smena[] = [{ id: "x", pocetak: iso("2026-12-19", "23:00"), kraj: iso("2026-12-20", "06:00"), sefId: "a", clanovi: ["b"], napomena: null }];
    const tab = izvozSmene(smene, clanovi);
    const u = uvozSmene(sheet([tab.kolone.map((k) => k.naslov), ...tab.redovi]), "2026-01-01", clanovi);
    expect(u.redovi.map((r) => [r.input.datum, r.input.od, r.input.do, r.input.sefId, r.input.clanovi])).toEqual([["2026-12-19", "23:00", "06:00", "a", ["b"]]]);
  });
  it("zalihe export has a stock sheet and a distribution sheet", () => {
    const [stanje, raspodela] = izvozZalihe(
      [{ id: "p", naziv: "Pepsi", pakovanje: 24, stanje: 111, idealno: 255, poruciti: 144, napomena: null, raspodela: [{ lokacijaId: "l", kolicina: 96 }] }],
      [{ id: "l", naziv: "Pomoćna 1", salaId: null }],
    );
    expect(stanje.redovi).toEqual([["Pepsi", 24, 111, "4 × 24 + 15", 255, 144, 96, null]]);
    expect(raspodela.redovi).toEqual([["Pomoćna 1", "Pepsi", 96, "4 × 24"]]);
    const u = uvozZalihe(sheet([stanje.kolone.map((k) => k.naslov), ...stanje.redovi]));
    expect(u.redovi[0].input).toMatchObject({ naziv: "Pepsi", pakovanje: "24", stanje: "111", idealno: "255" });
  });
});
