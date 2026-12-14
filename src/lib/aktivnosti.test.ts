import { describe, expect, it } from "vitest";
import {
  canSetStatus,
  filterAktivnosti,
  isDueSoon,
  isLate,
  isMine,
  sortAktivnosti,
  statusOptions,
  todayInBelgrade,
  validateAktivnost,
  type Aktivnost,
} from "./aktivnosti";

const base: Aktivnost = {
  id: "1",
  naziv: "Agenda",
  opis: null,
  rok: "2026-12-01",
  status: "ceka_se",
  ceoTim: false,
  saradnja: [],
  napomena: null,
  zaduzeni: [],
};
const a = (over: Partial<Aktivnost>): Aktivnost => ({ ...base, ...over });

describe("status rules", () => {
  it("member moves work forward but never approves", () => {
    expect(canSetStatus("member", "dodeljeno", "poslato_na_proveru")).toBe(true);
    expect(canSetStatus("member", "poslato_na_proveru", "odobreno")).toBe(false);
    expect(canSetStatus("member", "odobreno", "dodeljeno")).toBe(false);
  });

  it("lead and super approve and take approval back", () => {
    expect(canSetStatus("lead", "poslato_na_proveru", "odobreno")).toBe(true);
    expect(canSetStatus("super", "odobreno", "dodeljeno")).toBe(true);
  });

  it("viewer changes nothing", () => {
    expect(canSetStatus("viewer", "ceka_se", "dodeljeno")).toBe(false);
    expect(statusOptions("viewer", "ceka_se")).toEqual([]);
  });

  it("member's picker on an approved activity holds only that status", () => {
    expect(statusOptions("member", "odobreno")).toEqual(["odobreno"]);
    expect(statusOptions("member", "ceka_se")).not.toContain("odobreno");
  });
});

describe("deadlines", () => {
  it("today in Belgrade, not UTC", () => {
    // 23:30 UTC on 13.12. is already 14.12. in Belgrade (UTC+1).
    expect(todayInBelgrade(new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-14");
  });

  it("late only when past the deadline and not approved", () => {
    expect(isLate(a({ rok: "2026-12-01" }), "2026-12-02")).toBe(true);
    expect(isLate(a({ rok: "2026-12-02" }), "2026-12-02")).toBe(false);
    expect(isLate(a({ rok: "2026-12-01", status: "odobreno" }), "2026-12-02")).toBe(false);
    expect(isLate(a({ rok: null }), "2026-12-02")).toBe(false);
  });

  it("due soon within three days, across a month end", () => {
    expect(isDueSoon(a({ rok: "2027-01-02" }), "2026-12-30")).toBe(true);
    expect(isDueSoon(a({ rok: "2027-01-03" }), "2026-12-30")).toBe(false);
    expect(isDueSoon(a({ rok: "2026-12-29" }), "2026-12-30")).toBe(false);
  });
});

describe("filters and order", () => {
  const list = [
    a({ id: "1", naziv: "Masterplan", rok: "2026-11-08", status: "dodeljeno", zaduzeni: ["c1"] }),
    a({ id: "2", naziv: "Agenda", rok: "2026-10-01", status: "odobreno" }),
    a({ id: "3", naziv: "Smene", rok: null, ceoTim: true }),
    a({ id: "4", naziv: "Forma za kuvala", rok: "2026-12-03" }),
  ];
  const ctx = { today: "2026-12-02", clanId: "c1" };

  it("moje: assigned to me or to the whole team", () => {
    expect(filterAktivnosti(list, "moje", ctx).map((x) => x.id)).toEqual(["1", "3"]);
    expect(isMine(list[0], null)).toBe(false);
  });

  it("kasni and status filters, search by name", () => {
    expect(filterAktivnosti(list, "kasni", ctx).map((x) => x.id)).toEqual(["1"]);
    expect(filterAktivnosti(list, "odobreno", ctx).map((x) => x.id)).toEqual(["2"]);
    expect(filterAktivnosti(list, "sve", { ...ctx, query: "FORMA" }).map((x) => x.id)).toEqual(["4"]);
  });

  it("open by deadline, no deadline after, approved last", () => {
    expect(sortAktivnosti(list).map((x) => x.id)).toEqual(["1", "4", "3", "2"]);
  });
});

describe("validateAktivnost", () => {
  const input = {
    naziv: "  Spisak sala ",
    opis: "",
    rok: "2026-10-01",
    status: "ceka_se" as const,
    ceoTim: false,
    saradnja: ["hr" as const, "hr" as const],
    napomena: " ",
    zaduzeni: ["c1", "c1"],
  };

  it("trims, empties to null and removes duplicates", () => {
    const result = validateAktivnost(input);
    expect(result.ok && result.value).toMatchObject({
      naziv: "Spisak sala",
      opis: null,
      napomena: null,
      saradnja: ["hr"],
      zaduzeni: ["c1"],
    });
  });

  it("rejects an empty name and a broken date", () => {
    expect(validateAktivnost({ ...input, naziv: "  " }).ok).toBe(false);
    expect(validateAktivnost({ ...input, rok: "1.10." }).ok).toBe(false);
  });
});
