import { describe, expect, it } from "vitest";
import { candidateApplicationMilestones, candidateDashboardMetrics, filterCandidateApplications, presentCandidateApplication, shouldPollCandidateApplication } from "./candidateDashboardData";

const base = { application_id: "app-1", job_id: "job-1", candidate_name: "Candidate", status: "INDEXED", decision: "UNDECIDED" };

describe("candidate dashboard data", () => {
  it("shows only confirmed shortlist and rejection decisions as final candidate outcomes", () => {
    expect(presentCandidateApplication({ ...base, decision: "SHORTLISTED" }).label).toBe("Shortlisted");
    expect(presentCandidateApplication({ ...base, decision: "REJECTED" }).label).toBe("Not selected");
    expect(presentCandidateApplication({ ...base, recommendation: "RECOMMENDED_REJECT" }).label).not.toBe("Not selected");
  });

  it("does not create counts for a partial application page", () => {
    const applications = [{ ...base, decision: "SHORTLISTED" }, { ...base, application_id: "app-2", decision: "REJECTED" }];
    expect(candidateDashboardMetrics(applications, 5, false)).toEqual({ total: 5, inProgress: undefined, shortlisted: undefined, notSelected: undefined });
    expect(filterCandidateApplications(applications, "SHORTLISTED")).toHaveLength(1);
  });

  it("does not mark assessment complete from a final decision without a completed assessment state", () => {
    const shortlisted = { ...base, decision: "SHORTLISTED", phase1_status: "SUCCEEDED", phase4_status: "NOT_STARTED" };
    expect(candidateApplicationMilestones(shortlisted).map((item) => item.state)).toEqual(["complete", "complete", "pending", "complete"]);
    expect(shouldPollCandidateApplication({ ...base, status: "FAILED" })).toBe(false);
  });
});
