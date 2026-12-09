import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiFetch, recruiterApi } from "./index";

describe("API Client & Portal Authentication Header Injection", () => {
  const validToken = () => `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`;
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("attaches recruiter token when calling with portal: 'recruiter'", async () => {
    const token = validToken();
    localStorage.setItem("recruitai_recruiter_id_token", token);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true }),
    } as Response);

    await apiFetch("/jobs", {}, "recruiter");

    expect(fetchSpy).toHaveBeenCalled();
    const calls = fetchSpy.mock.calls[0];
    const headers = calls[1]?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe(`Bearer ${token}`);
  });

  it("attaches candidate token when calling with portal: 'candidate'", async () => {
    const token = validToken();
    localStorage.setItem("recruitai_candidate_id_token", token);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true }),
    } as Response);

    await apiFetch("/candidate/applications", {}, "candidate");

    expect(fetchSpy).toHaveBeenCalled();
    const calls = fetchSpy.mock.calls[0];
    const headers = calls[1]?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe(`Bearer ${token}`);
  });

  it("does not attach a private token to a public request", async () => {
    localStorage.setItem("recruitai_candidate_id_token", validToken());
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, status: 200, text: async () => "{}" } as Response);
    await apiFetch("/jobs", {}, "public");
    const headers = fetchSpy.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBeUndefined();
  });

  it("throws ApiError with status and error message on non-2xx responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 403,
      statusText: "Forbidden",
      text: async () => JSON.stringify({ error: "Access denied" }),
    } as Response);

    await expect(apiFetch("/tenants/secret", {}, "recruiter")).rejects.toThrow("Access denied");
  });

  it("posts selected application IDs to the Phase 4 reconciliation endpoint", async () => {
    const token = validToken();
    localStorage.setItem("recruitai_recruiter_id_token", token);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        job_id: "job-1", screening_run_id: "run-1", reconciled: [], unchanged: [], failures: [],
      }),
    } as Response);

    await recruiterApi.reconcileRecommendations("job-1", "run-1", ["app-1", "app-2"]);

    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toContain("/jobs/job-1/screening-runs/run-1/reconcile");
    expect(options?.method).toBe("POST");
    expect(options?.body).toBe(JSON.stringify({ application_ids: ["app-1", "app-2"] }));
    expect((options?.headers as Record<string, string>)["Authorization"]).toBe(`Bearer ${token}`);
  });

  it("archives an application through the existing protected operation", async () => {
    const token = validToken();
    localStorage.setItem("recruitai_recruiter_id_token", token);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ application_id: "app-1", status: "ARCHIVED", message: "Application successfully archived." }),
    } as Response);

    await recruiterApi.archiveApplication("job-1", "app-1");

    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toContain("/jobs/job-1/applications/app-1");
    expect(options?.method).toBe("DELETE");
    expect((options?.headers as Record<string, string>)["Authorization"]).toBe(`Bearer ${token}`);
  });
});
