import { describe, expect, it } from "vitest";
import { activeJobCount, administratorCount, abbreviatedIdentifier } from "./teamSettingsData";

describe("team settings data", () => {
  it("counts only active/open jobs", () => expect(activeJobCount([{ job_id: "one", title: "Open", description: "", status: "OPEN" }, { job_id: "two", title: "Archived", description: "", status: "ARCHIVED" }])).toBe(1));
  it("counts administrators and retains identifiers as secondary details", () => {
    expect(administratorCount([{ user_sub: "a", tenant_id: "tenant", role: "ADMIN" }, { user_sub: "b", tenant_id: "tenant", role: "MEMBER" }])).toBe(1);
    expect(abbreviatedIdentifier("12345678-1234-1234-1234-123456789abc")).toBe("12345678…789abc");
  });
});
