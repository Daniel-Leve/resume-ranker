import { describe, expect, it } from "vitest";
import { createScreeningRows, filterScreeningRows, isConfirmable, isUnresolvedReview } from "./screeningData";

describe("screening data mapping", () => {
  const applications = [
    { application_id: "one", job_id: "job", candidate_name: "A", status: "ACTIVE", decision: "UNDECIDED", phase4_status: "COMPLETED", recommendation: "RECOMMENDED_SHORTLIST" },
    { application_id: "two", job_id: "job", candidate_name: "B", status: "ACTIVE", decision: "REJECTED", phase4_status: "COMPLETED", review_status: "NEEDS_REVIEW", recommendation: "NEEDS_REVIEW" },
    { application_id: "three", job_id: "job", candidate_name: "C", status: "ACTIVE", decision: "UNDECIDED", phase4_status: "COMPLETED", review_status: "NEEDS_REVIEW", recommendation: "NEEDS_REVIEW" },
  ];

  it("keeps actual ranks and assessment scores associated by application id", () => {
    const rows = createScreeningRows(applications, { screening_run_id: "run", job_id: "job", status: "COMPLETED", candidates: [{ candidate_id: "candidate", application_id: "one", rerank_rank: 2, rerank_score: 0.62, hr_report: { candidate_id: "candidate", application_id: "one", job_id: "job", final_score: 70 } }] });
    expect(rows[0]).toMatchObject({ application: { application_id: "one" }, rank: 2, semanticScore: 0.62, assessmentScore: 70 });
  });

  it("excludes finalized historical review recommendations from unresolved work", () => {
    const rows = createScreeningRows(applications);
    expect(isUnresolvedReview(applications[1])).toBe(false);
    expect(filterScreeningRows(rows, "NEEDS_REVIEW").map((row) => row.application.application_id)).toEqual(["three"]);
    expect(isConfirmable(rows[0])).toBe(true);
  });
});
