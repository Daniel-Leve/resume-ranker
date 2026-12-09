import { describe, expect, it } from "vitest";
import { getApplicationMetrics, getInitials, getProcessingState } from "./applicationData";

describe("application management data", () => {
  it("keeps processing states distinct and excludes archived applications from ready state", () => {
    expect(getProcessingState({ application_id: "a", job_id: "job", candidate_name: "A", status: "INDEXED", phase2_status: "INDEXED" })).toBe("INDEXED");
    expect(getProcessingState({ application_id: "b", job_id: "job", candidate_name: "B", status: "ARCHIVED", phase2_status: "INDEXED" })).toBe("ARCHIVED");
  });

  it("does not calculate processing metrics from a partial page", () => {
    expect(getApplicationMetrics([{ application_id: "a", job_id: "job", candidate_name: "A", status: "INDEXED" }], 2)).toEqual({ total: 2, ready: undefined, processing: undefined, failed: undefined });
  });

  it("creates a compact candidate avatar label", () => {
    expect(getInitials("Ada Lovelace")).toBe("AL");
  });
});
