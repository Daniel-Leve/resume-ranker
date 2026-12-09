import { describe, expect, it } from "vitest";
import { criteriaForReport, selectCandidateReport } from "./deepDiveData";

describe("deep dive data", () => {
  const application = { application_id: "app-1", job_id: "job-1", candidate_id: "candidate-1", candidate_name: "Taylor", status: "ACTIVE" };

  it("does not attach a report from another application", () => {
    expect(selectCandidateReport(application, undefined, { application_id: "other", candidate_id: "candidate-2", job_id: "job-1" })).toBeUndefined();
  });

  it("preserves actual criterion status and evidence", () => {
    expect(criteriaForReport({ candidate_id: "candidate-1", job_id: "job-1", criteria_evaluations: [{ criterion_id: "C1", title: "Cloud", status: "met", evidence_quote: "AWS experience", reasoning: "Directly stated" }] })).toEqual([{ id: "C1", requirement: "Cloud", status: "met", quote: "AWS experience", explanation: "Directly stated" }]);
  });
});
