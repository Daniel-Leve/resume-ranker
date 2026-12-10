import { describe, expect, it } from "vitest";
import { safeInternalDestination } from "./authRedirects";

describe("safe authentication redirects", () => {
  it("preserves an internal apply route and rejects external redirects", () => {
    expect(safeInternalDestination({ pathname: "/jobs/a/apply", search: "?source=job" }, "/candidate/dashboard")).toBe("/jobs/a/apply?source=job");
    expect(safeInternalDestination({ pathname: "//example.com" }, "/candidate/dashboard")).toBe("/candidate/dashboard");
  });
});
