import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiFetch } from "./index";

describe("API Client & Portal Authentication Header Injection", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("attaches recruiter token when calling with portal: 'recruiter'", async () => {
    localStorage.setItem("recruitai_recruiter_id_token", "recruiter-token-xyz");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true }),
    } as Response);

    await apiFetch("/jobs", {}, "recruiter");

    expect(fetchSpy).toHaveBeenCalled();
    const calls = fetchSpy.mock.calls[0];
    const headers = calls[1]?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer recruiter-token-xyz");
  });

  it("attaches candidate token when calling with portal: 'candidate'", async () => {
    localStorage.setItem("recruitai_candidate_id_token", "candidate-token-abc");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true }),
    } as Response);

    await apiFetch("/candidate/applications", {}, "candidate");

    expect(fetchSpy).toHaveBeenCalled();
    const calls = fetchSpy.mock.calls[0];
    const headers = calls[1]?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer candidate-token-abc");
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
});
