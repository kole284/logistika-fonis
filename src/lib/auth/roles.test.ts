import { describe, expect, it } from "vitest";
import { accessFrom, canLead, canWork, logistikaAccess } from "./roles";

const member = { email: "pera@fonis.rs", platform_role: "viewer" };

describe("accessFrom", () => {
  it("returns null for non-members", () => {
    expect(accessFrom(null, "lead")).toBeNull();
    expect(accessFrom({ email: "x@fonis.rs", platform_role: "boss" }, null)).toBeNull();
  });

  it("ignores an unknown logistika role", () => {
    expect(accessFrom(member, "admin")?.logistika).toBeNull();
    expect(accessFrom(member, "member")?.logistika).toBe("member");
  });
});

describe("logistikaAccess", () => {
  it("super admin wins over the logistika role", () => {
    const access = accessFrom({ ...member, platform_role: "super" }, null)!;
    expect(logistikaAccess(access)).toBe("super");
  });

  it("no logistika role means viewer", () => {
    const role = logistikaAccess(accessFrom(member, null)!);
    expect(role).toBe("viewer");
    expect(canWork(role)).toBe(false);
  });

  it("member works, only lead leads", () => {
    expect(canWork("member")).toBe(true);
    expect(canLead("member")).toBe(false);
    expect(canLead("lead")).toBe(true);
  });
});
