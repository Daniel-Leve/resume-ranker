import { describe, expect, it } from "vitest";
import { getAssessedApplicationCount, getIndexingSummary, getRecommendationDistribution } from "./jobWorkspaceData";

describe("job workspace data", () => {
  it("does not present an assessment count from a partial application page", () => {
    expect(getAssessedApplicationCount([{ application_id: "a", job_id: "job", candidate_name: "A", status: "x", phase4_status: "COMPLETED" }], 2)).toBeUndefined();
  });

  it("keeps latest-run AI recommendation categories distinct", () => {
    expect(getRecommendationDistribution([
      { candidate_id: "a", recommendation: "RECOMMENDED_SHORTLIST" },
      { candidate_id: "b", recommendation: "RECOMMENDED_REJECT" },
      { candidate_id: "c", recommendation: "NEEDS_REVIEW" },
      { candidate_id: "d" },
    ])).toEqual({ shortlist: 1, rejection: 1, needsReview: 1, pending: 1 });
  });

  it("only marks resume indexing complete when all applications are indexed", () => {
    expect(getIndexingSummary([{ application_id: "a", job_id: "job", candidate_name: "A", status: "x", phase2_status: "INDEXED" }, { application_id: "b", job_id: "job", candidate_name: "B", status: "x", phase2_status: "INDEXING" }], 2)).toEqual({ status: "RUNNING", detail: "1 of 2 indexed" });
  });
});
