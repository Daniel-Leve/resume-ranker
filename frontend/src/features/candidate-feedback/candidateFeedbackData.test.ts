import { describe, expect, it } from "vitest";
import { extractCandidateFeedback, feedbackAvailability } from "./candidateFeedbackData";

const application = { application_id: "app", job_id: "job", candidate_name: "Candidate", status: "INDEXED", decision: "REJECTED" };

describe("candidate feedback data", () => {
  it("uses only persisted candidate feedback content when organising sections", () => {
    const result = extractCandidateFeedback({ application_id: "app", job_id: "job", decision: "REJECTED", feedback_markdown: "## Strengths\n- AWS projects\n## Areas for Enhancement\n- Linux evidence\n## Recommendation\n- Add outcomes" });
    expect(result.strengths).toEqual(["AWS projects"]);
    expect(result.gaps).toEqual(["Linux evidence"]);
    expect(result.recommendations).toEqual(["Add outcomes"]);
  });

  it("does not treat recommendations or a shortlist without a report as rejection feedback", () => {
    expect(feedbackAvailability({ ...application, decision: "SHORTLISTED" }, undefined)).toBe("SHORTLISTED");
    expect(feedbackAvailability({ ...application, decision: "UNDECIDED" }, undefined, 409)).toBe("DECISION_PENDING");
    expect(feedbackAvailability(application, undefined, 404)).toBe("UNAVAILABLE");
  });
});
