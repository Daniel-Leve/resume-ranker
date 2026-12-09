import { describe, expect, it } from "vitest";
import { getApplicationDistribution, getTenantApplicationTotal } from "./dashboardData";

describe("recruiter dashboard data", () => {
  it("puts every application into one mutually exclusive lifecycle bucket", () => {
    const distribution = getApplicationDistribution([
      { application_id: "a", job_id: "job", candidate_name: "A", status: "x", decision: "SHORTLISTED", review_status: "NEEDS_REVIEW" },
      { application_id: "b", job_id: "job", candidate_name: "B", status: "x", decision: "REJECTED" },
      { application_id: "c", job_id: "job", candidate_name: "C", status: "x", review_status: "NEEDS_REVIEW", phase4_status: "COMPLETED" },
      { application_id: "d", job_id: "job", candidate_name: "D", status: "x", phase4_status: "RUNNING" },
      { application_id: "e", job_id: "job", candidate_name: "E", status: "x", phase4_status: "COMPLETED" },
    ]);

    expect(distribution).toEqual({
      shortlisted: 1,
      rejected: 1,
      needsReview: 1,
      assessmentPending: 1,
      awaitingDecision: 1,
    });
  });

  it("does not turn an incomplete application counter into an organisation total", () => {
    expect(getTenantApplicationTotal([
      { job_id: "a", title: "A", description: "", status: "OPEN", application_count: 3 },
      { job_id: "b", title: "B", description: "", status: "OPEN" },
    ])).toBeUndefined();
  });
});
