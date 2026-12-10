import { describe, expect, it } from "vitest";
import { formatJobDescription, previewDescription, sortMarketplaceJobs } from "./marketplaceData";

describe("marketplace data", () => {
  it("creates a safe readable markdown preview", () => expect(previewDescription("## Role\n---\n- **Build** [tools](https://example.com)")).toBe("Role Build tools"));
  it("sorts only supplied public job records", () => {
    const jobs = [{ job_id: "two", title: "Zebra", description: "", status: "OPEN" as const, tenant_name: "Org", created_at: "2026-02-01" }, { job_id: "one", title: "Alpha", description: "", status: "OPEN" as const, tenant_name: "Org", created_at: "2026-01-01" }];
    expect(sortMarketplaceJobs(jobs, "TITLE").map((job) => job.job_id)).toEqual(["one", "two"]);
  });
  it("preserves legacy description wording while separating inline sections and bullets", () => {
    expect(formatJobDescription("Build cloud systems. Responsibilities: • Design services • Support operations")).toBe("Build cloud systems.\n\n## Responsibilities:\n\n- Design services\n- Support operations");
  });
});
