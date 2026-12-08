import { describe, expect, it } from "vitest";
import { presentStatus } from "./status";

describe("presentStatus", () => {
  it("keeps lifecycle states distinct", () => {
    expect(presentStatus("INDEXED")).toEqual({ label: "Ready for screening", tone: "success" });
    expect(presentStatus("NOT_STARTED")).toEqual({ label: "Not started", tone: "neutral" });
    expect(presentStatus("FAILED")).toEqual({ label: "Failed", tone: "danger" });
  });
  it("does not invent a status when no backend value exists", () => {
    expect(presentStatus(undefined)).toEqual({ label: "Not provided", tone: "neutral" });
  });
});
