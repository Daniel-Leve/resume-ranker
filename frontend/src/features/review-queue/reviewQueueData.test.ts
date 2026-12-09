import { describe, expect, it } from "vitest";
import { applicationIdForReview, reviewFlagLabel } from "./reviewQueueData";

describe("review queue data", () => {
  it("uses known review-flag wording without creating new reasons", () => {
    expect(reviewFlagLabel("ambiguous_mandatory_evidence: C2 partial")).toBe("Partially supported mandatory requirement");
    expect(reviewFlagLabel("persistent_unverified_quote")).toBe("Evidence could not be verified");
  });

  it("resolves a legacy review candidate through the current screening run", () => {
    expect(applicationIdForReview({ job_id: "job", candidate_id: "candidate", status: "NEEDS_REVIEW" }, { screening_run_id: "run", job_id: "job", status: "COMPLETED", candidates: [{ candidate_id: "candidate", application_id: "app" }] })).toBe("app");
  });
});
