import { describe, expect, it } from "vitest";
import {
  belgradeToIso,
  dayLabel,
  groupByDay,
  isoToBelgrade,
  nowAndNext,
  outsideRoomWindow,
  roomConflicts,
  validateStavka,
  type AgendaStavka,
} from "./agenda";
import { floorsInUse, floorTabs, isRect, overlappingRooms, rectFromCells, spratLabel, validateSala, type Sala } from "./sale";

const sala = (over: Partial<Sala>): Sala => ({
  id: "s1",
  naziv: "40",
  namena: null,
  zgrada: "nova",
  sprat: 0,
  kapacitet: null,
  koristiSeOd: null,
  koristiSeDo: null,
  napomena: null,
  mapa: null,
  kljucKod: null,
  kljucIme: null,
  ...over,
});

describe("map grid", () => {
  it("rect from any two corners, clamped to the grid", () => {
    expect(rectFromCells({ x: 5, y: 4 }, { x: 2, y: 1 })).toEqual({ x: 2, y: 1, w: 4, h: 4 });
    expect(rectFromCells({ x: -3, y: 0 }, { x: 99, y: 99 })).toEqual({ x: 0, y: 0, w: 48, h: 30 });
  });

  it("finds overlapping rooms on the same floor only", () => {
    const sale = [
      sala({ id: "a", mapa: { x: 0, y: 0, w: 4, h: 4 } }),
      sala({ id: "b", mapa: { x: 0, y: 0, w: 4, h: 4 }, sprat: 1 }),
      sala({ id: "c", mapa: { x: 4, y: 0, w: 4, h: 4 } }),
    ];
    const hits = overlappingRooms(sale, { x: 3, y: 3, w: 1, h: 1 }, { zgrada: "nova", sprat: 0 });
    expect(hits.map((s) => s.id)).toEqual(["a"]);
    expect(overlappingRooms(sale, { x: 0, y: 0, w: 1, h: 1 }, { zgrada: "nova", sprat: 0 }, "a")).toEqual([]);
  });

  it("validates rects like the database", () => {
    expect(isRect({ x: 44, y: 0, w: 4, h: 1 })).toBe(true);
    expect(isRect({ x: 45, y: 0, w: 4, h: 1 })).toBe(false);
    expect(isRect({ x: 0, y: 0, w: 0, h: 1 })).toBe(false);
  });

  it("floors in building then floor order", () => {
    const f = floorsInUse([sala({ zgrada: "stara", sprat: 1 }), sala({ sprat: 2 }), sala({ sprat: 0 })]);
    expect(f).toEqual([{ zgrada: "nova", sprat: 0 }, { zgrada: "nova", sprat: 2 }, { zgrada: "stara", sprat: 1 }]);
  });

  it("stara: levels 1–3 come between the ground floor and the 1st floor, like on the board", () => {
    const f = floorsInUse([1, 12, 0, -1, 11].map((sprat) => sala({ zgrada: "stara", sprat })));
    expect(f.map((x) => x.sprat)).toEqual([-1, 0, 11, 12, 1]);
    const n = floorsInUse([2, -2, 0, -1].map((sprat) => sala({ sprat })));
    expect(n.map((x) => x.sprat)).toEqual([-2, -1, 0, 2]);
  });

  it("floor labels per building", () => {
    expect(spratLabel("nova", -2)).toBe("P2");
    expect(spratLabel("nova", 0)).toBe("Prizemlje");
    expect(spratLabel("nova", 4)).toBe("4. sprat");
    expect(spratLabel("stara", -1)).toBe("Nivo -1");
    expect(spratLabel("stara", 12)).toBe("Nivo 2");
    expect(spratLabel("stara", 3)).toBe("3. sprat");
  });

  it("floor tabs include the floor being looked at, once", () => {
    const sale = [sala({ sprat: 0 }), sala({ sprat: 0 })];
    expect(floorTabs(sale, { zgrada: "nova", sprat: 0 })).toEqual([{ zgrada: "nova", sprat: 0 }]);
    expect(floorTabs(sale, { zgrada: "stara", sprat: 2 })).toEqual([{ zgrada: "nova", sprat: 0 }, { zgrada: "stara", sprat: 2 }]);
    expect(floorTabs([], { zgrada: "nova", sprat: 0 })).toEqual([{ zgrada: "nova", sprat: 0 }]);
  });

  it("validateSala: name, capacity", () => {
    const base = { naziv: " AMF  4 ", namena: "", zgrada: "nova" as const, sprat: 0, kapacitet: "200", napomena: "", od: "", do: "" };
    expect(validateSala(base)).toMatchObject({ ok: true, value: { naziv: "AMF 4", kapacitet: 200, namena: null } });
    expect(validateSala({ ...base, kapacitet: "2,5" }).ok).toBe(false);
    expect(validateSala({ ...base, naziv: "" }).ok).toBe(false);
    expect(validateSala({ ...base, sprat: -2 }).ok).toBe(true);
    expect(validateSala({ ...base, sprat: 11 }).ok).toBe(false);
    expect(validateSala({ ...base, zgrada: "stara", sprat: 11 }).ok).toBe(true);
    expect(validateSala({ ...base, zgrada: "stara", sprat: 4 }).ok).toBe(false);
    expect(validateSala({ ...base, od: "2026-12-12T09:00", do: "2026-12-13T15:00" })).toMatchObject({
      ok: true,
      value: { koristi_se_od: "2026-12-12T08:00:00.000Z", koristi_se_do: "2026-12-13T14:00:00.000Z" },
    });
    expect(validateSala({ ...base, od: "2026-12-13T09:00", do: "2026-12-12T09:00" }).ok).toBe(false);
  });
});

describe("Belgrade time", () => {
  it("winter is UTC+1, summer UTC+2", () => {
    expect(belgradeToIso("2026-12-12", "10:00")).toBe("2026-12-12T09:00:00.000Z");
    expect(belgradeToIso("2026-07-01", "10:00")).toBe("2026-07-01T08:00:00.000Z");
  });

  it("round trip and day labels", () => {
    expect(isoToBelgrade("2026-12-12T23:30:00.000Z")).toEqual({ date: "2026-12-13", time: "00:30" });
    expect(dayLabel("2026-12-12")).toBe("subota, 12.12.");
  });
});

const st = (id: string, from: string, to: string | null, sale: string[]): AgendaStavka => ({
  id,
  naziv: id,
  pocetak: belgradeToIso("2026-12-12", from),
  kraj: to ? belgradeToIso("2026-12-12", to) : null,
  napomena: null,
  sale,
});

describe("agenda", () => {
  it("conflicts: same room, overlapping time", () => {
    const list = [
      st("otvaranje", "10:00", "10:15", ["amf4"]),
      st("brifing", "10:15", "10:45", ["amf4"]),
      st("rucak", "13:00", "15:20", ["citaonica"]),
      st("konsultacije", "13:00", "15:00", ["citaonica", "s8"]),
    ];
    expect(roomConflicts(list)).toEqual([{ salaId: "citaonica", a: "rucak", b: "konsultacije" }]);
  });

  it("an item without an end blocks 30 minutes", () => {
    expect(roomConflicts([st("pocetak", "11:00", null, ["40"]), st("x", "11:20", "12:00", ["40"])])).toHaveLength(1);
    expect(roomConflicts([st("pocetak", "11:00", null, ["40"]), st("x", "11:30", "12:00", ["40"])])).toHaveLength(0);
  });

  it("warns when an item is outside the room's window", () => {
    const sale = new Map([["40", sala({ id: "40", koristiSeOd: belgradeToIso("2026-12-12", "09:00") })]]);
    expect(outsideRoomWindow(st("rano", "08:00", "08:30", ["40"]), sale)).toHaveLength(1);
    expect(outsideRoomWindow(st("ok", "09:00", "10:00", ["40"]), sale)).toHaveLength(0);
  });

  it("groups by Belgrade day and finds now and next", () => {
    const night = { ...st("dorucak", "06:00", "08:00", []), pocetak: belgradeToIso("2026-12-13", "06:00"), kraj: belgradeToIso("2026-12-13", "08:00") };
    const list = [st("otvaranje", "10:00", "10:15", []), night];
    expect(groupByDay(list).map((d) => d.date)).toEqual(["2026-12-12", "2026-12-13"]);
    const at = new Date(belgradeToIso("2026-12-12", "10:05"));
    expect(nowAndNext(list, at)).toEqual({ now: [list[0]], next: night });
  });

  it("an end before the start means the next day", () => {
    const r = validateStavka({ naziv: "Smena 5", datum: "2026-12-12", pocetak: "23:00", kraj: "06:00", napomena: "", sale: [] });
    expect(r.ok && r.value.kraj).toBe("2026-12-13T05:00:00.000Z");
    expect(validateStavka({ naziv: "x", datum: "2026-12-12", pocetak: "10:00", kraj: "10:00", napomena: "", sale: [] }).ok).toBe(false);
  });
});
