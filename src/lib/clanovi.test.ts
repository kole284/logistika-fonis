import { describe, expect, it } from "vitest";
import { validateClan } from "./clanovi";

describe("validateClan", () => {
  it("normalizes name, email and empty fields", () => {
    const r = validateClan({ ime: " Dušan   Ivković ", email: " Dusan.Ivkovic@FONIS.rs ", telefon: "", pomocna: false });
    expect(r.ok && r.value).toEqual({ ime: "Dušan Ivković", email: "dusan.ivkovic@fonis.rs", telefon: null, pomocna: false });
  });

  it("accepts phone numbers as written in the team base", () => {
    expect(validateClan({ ime: "Sava", email: "", telefon: "+381629609150", pomocna: true }).ok).toBe(true);
    expect(validateClan({ ime: "Sava", email: "", telefon: "062/960-9150", pomocna: true }).ok).toBe(true);
  });

  it("rejects an empty name, a bad email and a bad phone", () => {
    expect(validateClan({ ime: " ", email: "", telefon: "", pomocna: false }).ok).toBe(false);
    expect(validateClan({ ime: "A", email: "nije-mejl", telefon: "", pomocna: false }).ok).toBe(false);
    expect(validateClan({ ime: "A", email: "", telefon: "abc", pomocna: false }).ok).toBe(false);
  });
});
