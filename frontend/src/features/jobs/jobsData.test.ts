import { describe, expect, it } from "vitest";
import { filterAndSortJobs, getJobMetrics } from "./jobsData";

const jobs = [
  { job_id: "1", title: "Zeta", description: "", status: "OPEN" as const, created_at: "2026-01-02T00:00:00Z", application_count: 3 },
  { job_id: "2", title: "Alpha", description: "", status: "CLOSED" as const, created_at: "2026-01-01T00:00:00Z", application_count: 2 },
  { job_id: "3", title: "Beta", description: "", status: "ARCHIVED" as const, created_at: "2025-12-01T00:00:00Z", application_count: 1 },
];

describe("job openings data", () => {
  it("returns actual persisted summary metrics", () => {
    expect(getJobMetrics(jobs)).toEqual({ total: 3, open: 1, closed: 1, applicationTotal: 6 });
  });

  it("filters job titles and sorts the loaded organization list", () => {
    expect(filterAndSortJobs(jobs, "a", "ALL", "TITLE_ASC").map((job) => job.title)).toEqual(["Alpha", "Beta", "Zeta"]);
    expect(filterAndSortJobs(jobs, "", "OPEN", "NEWEST").map((job) => job.job_id)).toEqual(["1"]);
  });
});
