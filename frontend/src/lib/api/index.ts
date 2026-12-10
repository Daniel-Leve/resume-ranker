import { CONFIG } from "../config";
import { getValidToken } from "../auth/cognito";
import type {
  Job,
  PublicJob,
  Rubric,
  CandidateApplication,
  ApplicationList,
  CandidateApplicationList,
  ApplicationCreated,
  CandidateFeedback,
  ReviewQueueItem,
  CandidateReport,
  TenantMember,
  UserProfile,
  ScreeningRun,
  ScreeningStatus,
  ReconciliationResult,
} from "../../types";

export interface ApiError extends Error {
  status?: number;
  data?: unknown;
}

const TENANT_CACHE_KEY = "recruitai_tenant_id";

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {},
  portal: "recruiter" | "candidate" | "public" = "public"
): Promise<T> {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${CONFIG.API_BASE_URL}${cleanEndpoint}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  // Token attachment based on portal caller
  if (portal === "recruiter") {
    const token = await getValidToken("recruiter");
    if (token) headers["Authorization"] = `Bearer ${token}`;
  } else if (portal === "candidate") {
    const token = await getValidToken("candidate");
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return {} as T;
  }

  const text = await response.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const error = new Error(
      (typeof data === "object" && data !== null && ("error" in data || "message" in data)
        ? String((data as { error?: unknown; message?: unknown }).error ?? (data as { message?: unknown }).message)
        : `HTTP ${response.status}: ${response.statusText}`)
    ) as ApiError;
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data as T;
}

// ---------------- Helper: Recruiter Tenant Resolution ----------------

export async function getRecruiterTenantId(): Promise<string> {
  const cached = localStorage.getItem(TENANT_CACHE_KEY);
  if (cached) return cached;

  try {
    const profile = await apiFetch<UserProfile>("/me", {}, "recruiter");
    if (profile.tenants && profile.tenants.length > 0) {
      const tid = profile.tenants[0].tenant_id;
      localStorage.setItem(TENANT_CACHE_KEY, tid);
      return tid;
    }
  } catch (err) {
    console.warn("Failed to fetch /me for tenant:", err);
  }

  throw new Error("No recruiter tenant membership is available. Complete explicit organization onboarding or ask an administrator for access.");
}

// ---------------- Public Marketplace APIs ----------------

export const marketplaceApi = {
  getPublicJobs: (query = "", page: { limit?: number; skip?: number } = {}) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (page.limit !== undefined) params.set("limit", String(page.limit));
    if (page.skip !== undefined) params.set("skip", String(page.skip));
    const suffix = params.size ? `?${params.toString()}` : "";
    return apiFetch<{ jobs: PublicJob[]; total: number; limit: number; skip: number }>(`/jobs${suffix}`, {}, "public");
  },

  getPublicJob: (jobId: string) => {
    return apiFetch<PublicJob>(`/jobs/${jobId}`, {}, "public");
  },

  submitApplication: (
    jobId: string,
    payload: { candidate_name: string; email?: string }
  ) => {
    return apiFetch<ApplicationCreated>(`/candidate/jobs/${jobId}/applications`, {
      method: "POST",
      body: JSON.stringify(payload),
    }, "candidate");
  },

  uploadPdfToS3: async (uploadUrl: string, file: File) => {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": "application/pdf" },
    });
    if (!res.ok) throw new Error(`S3 Upload failed with status ${res.status}`);
  },
};

// ---------------- Candidate Portal APIs ----------------

export const candidateApi = {
  getMyApplications: (page: { limit?: number; skip?: number } = {}) => {
    const params = new URLSearchParams();
    if (page.limit !== undefined) params.set("limit", String(page.limit));
    if (page.skip !== undefined) params.set("skip", String(page.skip));
    const suffix = params.size ? `?${params.toString()}` : "";
    return apiFetch<CandidateApplicationList>(`/candidate/applications${suffix}`, {}, "candidate");
  },

  getOwnedApplication: (applicationId: string) =>
    apiFetch<CandidateApplication>(`/candidate/applications/${applicationId}`, {}, "candidate"),

  getApplicationStatus: (_jobId: string, applicationId: string) =>
    apiFetch<CandidateApplication>(`/candidate/applications/${applicationId}`, {}, "candidate"),

  getApplicationFeedback: (_jobId: string, applicationId: string) =>
    apiFetch<CandidateFeedback>(`/candidate/applications/${applicationId}/feedback`, {}, "candidate"),
};

// ---------------- Recruiter Workspace APIs ----------------

export const recruiterApi = {
  getProfile: () => apiFetch<UserProfile>("/me", {}, "recruiter"),

  createInitialTenant: (name: string) => apiFetch<{ tenant_id: string; name: string; role: "ADMIN" }>(
    "/recruiter/onboarding/tenant", { method: "POST", body: JSON.stringify({ name }) }, "recruiter"
  ),

  getJobs: async () => {
    const tenantId = await getRecruiterTenantId();
    const res = await apiFetch<{ jobs: Job[] }>(`/tenants/${tenantId}/jobs`, {}, "recruiter");
    return res.jobs || [];
  },

  getJob: async (jobId: string) => {
    const tenantId = await getRecruiterTenantId();
    return apiFetch<Job>(`/tenants/${tenantId}/jobs/${jobId}`, {}, "recruiter");
  },

  createJob: async (payload: { title: string; description: string; shortlisted_count?: number }) => {
    const tenantId = await getRecruiterTenantId();
    return apiFetch<Job>(`/tenants/${tenantId}/jobs`, {
      method: "POST",
      body: JSON.stringify({
        title: payload.title,
        description: payload.description,
        final_shortlisted_candidates_count: payload.shortlisted_count || 5,
      }),
    }, "recruiter");
  },

  updateJob: (jobId: string, payload: Partial<{ title: string; description: string; status: string }>) => {
    return apiFetch<Job>(`/jobs/${jobId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }, "recruiter");
  },

  archiveJob: (jobId: string) => {
    return apiFetch<{ message: string }>(`/jobs/${jobId}`, {
      method: "DELETE",
    }, "recruiter");
  },

  // Rubric
  generateRubric: (jobId: string) => {
    return apiFetch<Rubric>(`/jobs/${jobId}/rubric`, { method: "POST" }, "recruiter");
  },

  getRubric: (jobId: string) => {
    return apiFetch<Rubric>(`/jobs/${jobId}/rubric`, {}, "recruiter");
  },

  approveRubric: (jobId: string, criteria?: Rubric["criteria"]) => {
    return apiFetch<Rubric>(`/jobs/${jobId}/rubric/approve`, {
      method: "POST",
      ...(criteria ? { body: JSON.stringify({ criteria }) } : {}),
    }, "recruiter");
  },

  // Pipeline & Screening
  getApplications: (jobId: string, page: { limit?: number; skip?: number; status?: string } = {}) => {
    const query = new URLSearchParams();
    if (page.limit !== undefined) query.set("limit", String(page.limit));
    if (page.skip !== undefined) query.set("skip", String(page.skip));
    if (page.status) query.set("status", page.status);
    const suffix = query.size ? `?${query}` : "";
    return apiFetch<ApplicationList>(`/jobs/${jobId}/applications${suffix}`, {}, "recruiter");
  },

  getApplication: (jobId: string, applicationId: string) =>
    apiFetch<CandidateApplication>(`/jobs/${jobId}/applications/${applicationId}`, {}, "recruiter"),

  archiveApplication: (jobId: string, applicationId: string) =>
    apiFetch<{ application_id: string; status: "ARCHIVED"; message: string }>(
      `/jobs/${jobId}/applications/${applicationId}`,
      { method: "DELETE" },
      "recruiter",
    ),

  runScreening: (jobId: string, shortlistCount: number = 5) => {
    return apiFetch<{ screening_run_id: string; status: string }>(`/jobs/${jobId}/screening`, {
      method: "POST",
      body: JSON.stringify({ shortlist_count: shortlistCount }),
    }, "recruiter");
  },

  getScreeningStatus: (jobId: string) => apiFetch<ScreeningStatus>(`/jobs/${jobId}/screening-status`, {}, "recruiter"),
  getScreeningResults: (jobId: string) => apiFetch<ScreeningRun>(`/jobs/${jobId}/screening-results`, {}, "recruiter"),
  getScreeningRun: (screeningRunId: string) => apiFetch<ScreeningRun>(`/screening-runs/${screeningRunId}`, {}, "recruiter"),
  resumePhase4: (jobId: string, screeningRunId: string) => apiFetch<{ screening_run_id: string; status: string; phase4_status: string }>(
    `/jobs/${jobId}/screening-runs/${screeningRunId}/phase4`, { method: "POST" }, "recruiter",
  ),
  confirmRecommendationBatch: (jobId: string, screeningRunId: string, applicationIds: string[]) => apiFetch<{
    requested_count: number; confirmed_count: number; already_confirmed_count: number; failed_count: number;
    confirmed: Array<{ application_id: string; decision: string; feedback_status: string }>;
    failures: Array<{ application_id: string; code: string; error: string }>;
  }>(`/jobs/${jobId}/screening-runs/${screeningRunId}/decisions/batch`, {
    method: "POST",
    body: JSON.stringify({ application_ids: applicationIds }),
  }, "recruiter"),
  reconcileRecommendations: (jobId: string, screeningRunId: string, applicationIds: string[]) => apiFetch<ReconciliationResult>(
    `/jobs/${jobId}/screening-runs/${screeningRunId}/reconcile`, {
      method: "POST",
      body: JSON.stringify({ application_ids: applicationIds }),
    }, "recruiter",
  ),

  getCandidateReport: (jobId: string, candidateId: string) => {
    return apiFetch<CandidateReport>(`/jobs/${jobId}/candidates/${candidateId}/report`, {}, "recruiter");
  },

  getResumeDownloadUrl: (jobId: string, candidateId: string) => {
    return apiFetch<{ download_url: string; expires_in_seconds: number }>(
      `/jobs/${jobId}/candidates/${candidateId}/resume-url`,
      {},
      "recruiter"
    );
  },

  // Review Queue
  getReviewQueue: (jobId: string) => {
    return apiFetch<{ items: ReviewQueueItem[]; count: number }>(`/jobs/${jobId}/review-queue`, {}, "recruiter")
      .then((res) => res.items || []);
  },

  takeReviewAction: (jobId: string, candidateId: string, action: "promote" | "confirm_reject" | "fix_rubric", notes?: string) => {
    return apiFetch(`/jobs/${jobId}/review-queue/${candidateId}/action`, {
      method: "POST",
      body: JSON.stringify({ action, notes }),
    }, "recruiter");
  },

  // Team
  getTeamMembers: async () => {
    const tenantId = await getRecruiterTenantId();
    return apiFetch<{ members: TenantMember[] }>(`/tenants/${tenantId}/members`, {}, "recruiter")
      .then((res) => res.members || []);
  },

  addTeamMember: async (userSub: string, role: "ADMIN" | "MEMBER" = "MEMBER") => {
    const tenantId = await getRecruiterTenantId();
    return apiFetch(`/tenants/${tenantId}/members`, {
      method: "POST",
      body: JSON.stringify({ user_sub: userSub, role }),
    }, "recruiter");
  },

  removeTeamMember: async (userSub: string) => {
    const tenantId = await getRecruiterTenantId();
    return apiFetch(`/tenants/${tenantId}/members/${userSub}`, {
      method: "DELETE",
    }, "recruiter");
  },
};
