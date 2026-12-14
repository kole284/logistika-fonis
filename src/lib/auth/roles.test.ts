import { describe, expect, it } from "vitest";
import { accessFrom, canLead, canWork, canWorkAny, logistikaAccess, mainRole } from "./roles";

const member = { email: "pera@fonis.rs", platform_role: "viewer" };

describe("accessFrom", () => {
  it("returns null for non-members", () => {
    expect(accessFrom(null, {})).toBeNull();
    expect(accessFrom({ email: "x@fonis.rs", platform_role: "boss" }, {})).toBeNull();
  });

  it("keeps only known roles per project", () => {
    const access = accessFrom(member, { "fon-hakaton": "lead", hzs: "admin", s2s: "member" })!;
    expect(access.uloge).toEqual({ "fon-hakaton": "lead", s2s: "member" });
    expect(accessFrom(member, null)!.uloge).toEqual({});
    expect(accessFrom(member, ["lead"])!.uloge).toEqual({});
  });
});

describe("logistikaAccess", () => {
  it("super admin wins in every project", () => {
    const access = accessFrom({ ...member, platform_role: "super" }, {})!;
    expect(logistikaAccess(access, "hzs")).toBe("super");
  });

  it("admin of logistika leads every project, without a platform role", () => {
    const access = accessFrom(member, {}, true)!;
    expect(access.admin).toBe(true);
    for (const p of ["fon-hakaton", "hzs", "s2s"]) expect(canLead(logistikaAccess(access, p))).toBe(true);
    expect(mainRole(access)).toBe("admin");
    expect(canWorkAny(access)).toBe(true);
    expect(accessFrom(member, {}, "true")!.admin).toBe(false);
  });

  it("main role is the highest one", () => {
    expect(mainRole(accessFrom(member, { hzs: "member", s2s: "lead" })!)).toBe("lead");
    expect(mainRole(accessFrom(member, {})!)).toBe("viewer");
    expect(canWorkAny(accessFrom(member, {})!)).toBe(false);
  });

  it("a role counts only in its own project", () => {
    const access = accessFrom(member, { "fon-hakaton": "lead" })!;
    expect(logistikaAccess(access, "fon-hakaton")).toBe("lead");
    expect(logistikaAccess(access, "hzs")).toBe("viewer");
    expect(canWork(logistikaAccess(access, "hzs"))).toBe(false);
  });

  it("member works, only lead leads", () => {
    expect(canWork("member")).toBe(true);
    expect(canLead("member")).toBe(false);
    expect(canLead("lead")).toBe(true);
  });
});
