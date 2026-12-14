import { describe, expect, it } from "vitest";
import { formatPaketi, maxNaLokaciji, parseKolicina, slobodno, validateProizvod } from "./zalihe";

describe("parseKolicina", () => {
  it("reads counts the way people write them", () => {
    expect(parseKolicina("151", 24)).toBe(151);
    expect(parseKolicina("4×24 + 55", 24)).toBe(151);
    expect(parseKolicina("4x24+55", 1)).toBe(151);
    expect(parseKolicina("4p + 15", 24)).toBe(111);
    expect(parseKolicina("4 pak", 24)).toBe(96);
    expect(parseKolicina("0", 24)).toBe(0);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "-5", "4,5", "abc", "4×", "+", "1e3", "99999999"]) expect(parseKolicina(bad, 24)).toBeNull();
    expect(parseKolicina("1000×1001", 1)).toBeNull();
  });
});

describe("formatPaketi", () => {
  it("shows packs and the rest", () => {
    expect(formatPaketi(111, 24)).toBe("4 × 24 + 15");
    expect(formatPaketi(96, 24)).toBe("4 × 24");
    expect(formatPaketi(20, 24)).toBe("20");
    expect(formatPaketi(20, 1)).toBe("20");
  });
});

describe("raspodela", () => {
  const p = { stanje: 111, raspodela: [{ lokacijaId: "a", kolicina: 96 }] };
  it("free stock and the most one location can take", () => {
    expect(slobodno(p)).toBe(15);
    expect(maxNaLokaciji(p, "a")).toBe(111);
    expect(maxNaLokaciji(p, "b")).toBe(15);
  });
});

describe("validation", () => {
  it("product amounts may be written in packs", () => {
    const v = validateProizvod({ naziv: " Pepsi  max ", pakovanje: "24", stanje: "4×24 + 15", idealno: "10p + 15", napomena: "" });
    expect(v).toEqual({ ok: true, value: { naziv: "Pepsi max", pakovanje: 24, stanje: 111, idealno: 255, napomena: null } });
    expect(validateProizvod({ naziv: "X", pakovanje: "0", stanje: "", idealno: "", napomena: "" }).ok).toBe(false);
    expect(validateProizvod({ naziv: "", pakovanje: "1", stanje: "", idealno: "", napomena: "" }).ok).toBe(false);
  });
});
