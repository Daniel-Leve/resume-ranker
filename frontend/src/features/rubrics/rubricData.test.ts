import { describe, expect, it } from "vitest";
import { validateDraftCriteria, weightSummary } from "./rubricData";

describe("rubric studio data", () => {
  const criteria = [
    { id: "c1", description: "Cloud experience", type: "must", weight: 0.7, how_to_verify: "Check cloud deployment evidence." },
    { id: "c2", description: "Automation", type: "nice", weight: 0.3, how_to_verify: "Check CI/CD evidence." },
  ];

  it("reports real must-have and preferred weight distributions", () => {
    expect(weightSummary(criteria)).toEqual({ total: 1, must: 0.7, preferred: 0.3 });
  });

  it("keeps approval validation aligned to the existing payload constraints", () => {
    expect(validateDraftCriteria(criteria)).toBeUndefined();
    expect(validateDraftCriteria([{ ...criteria[0], weight: 1.2 }])).toContain("between 0% and 100%");
  });
});
