import { CONFIG } from "../config";
import { getRecruiterToken, getCandidateToken } from "../auth/cognito";
import type {
  Job,
  Rubric,
  CandidateApplication,
  CandidateFeedback,
  ReviewQueueItem,
  CandidateReport,
  TenantMember,
  UserProfile,
} from "../../types";

export interface ApiError extends Error {
  status?: number;
  data?: any;
}

const TENANT_CACHE_KEY = "recruitai_tenant_id";

export async function apiFetch<T = any>(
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
    const token = getRecruiterToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  } else if (portal === "candidate") {
    const token = getCandidateToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  } else {
    // If public but user has a token, attach it optionally
    const token = getCandidateToken() || getRecruiterToken();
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
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const error = new Error(
      data.error || data.message || `HTTP ${response.status}: ${response.statusText}`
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

  // Auto-provision tenant if user has none
  const newTenant = await apiFetch<{ tenant_id: string }>(
    "/tenants",
    {
      method: "POST",
      body: JSON.stringify({ name: "My Workspace" }),
    },
    "recruiter"
  );

  if (newTenant?.tenant_id) {
    localStorage.setItem(TENANT_CACHE_KEY, newTenant.tenant_id);
    return newTenant.tenant_id;
  }

  throw new Error("Unable to establish recruiter tenant organization.");
}

// ---------------- Public Marketplace APIs ----------------

export const marketplaceApi = {
  getPublicJobs: (query?: string) => {
    const qParam = query ? `?q=${encodeURIComponent(query)}` : "";
    return apiFetch<{ jobs: Job[]; total: number }>(`/jobs${qParam}`, {}, "public").then((res) => res.jobs || []);
  },

  getPublicJob: (jobId: string) => {
    return apiFetch<Job>(`/jobs/${jobId}`, {}, "public");
  },

  submitApplication: (
    jobId: string,
    payload: { candidate_name: string; email?: string }
  ) => {
    return apiFetch<{
      application_id: string;
      candidate_access_token: string;
      upload_url: string;
      s3_key: string;
    }>(`/jobs/${jobId}/applications`, {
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
  getMyApplications: () => {
    return apiFetch<{ applications: CandidateApplication[]; total: number }>(
      "/candidate/applications",
      {},
      "candidate"
    ).then((res) => res.applications || []);
  },

  getApplicationStatus: (jobId: string, applicationId: string) => {
    return apiFetch<any>(
      `/jobs/${jobId}/applications/${applicationId}/status`,
      {},
      "candidate"
    );
  },

  getApplicationFeedback: (jobId: string, applicationId: string, token?: string) => {
    const q = token ? `?token=${encodeURIComponent(token)}` : "";
    return apiFetch<CandidateFeedback>(
      `/jobs/${jobId}/applications/${applicationId}/feedback${q}`,
      {},
      "candidate"
    );
  },
};

// ---------------- Recruiter Workspace APIs ----------------

export const recruiterApi = {
  getProfile: () => apiFetch<UserProfile>("/me", {}, "recruiter"),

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

  approveRubric: (jobId: string) => {
    return apiFetch<Rubric>(`/jobs/${jobId}/rubric/approve`, { method: "POST" }, "recruiter");
  },

  // Pipeline & Screening
  getApplications: (jobId: string) => {
    return apiFetch<{ applications: any[]; total: number }>(`/jobs/${jobId}/applications`, {}, "recruiter")
      .then((res) => (res.applications || []).map((app, idx) => ({
        application_id: app.application_id || app._id,
        candidate_id: app.candidate_id || app.application_id,
        job_id: app.job_id || jobId,
        candidate_name: app.candidate_name || "Applicant",
        status: app.status || "PENDING_UPLOAD",
        decision: app.decision || "UNDECIDED",
        score: app.hr_report?.final_score ?? app.hr_report?.rerank_score ?? (app.decision === "SHORTLISTED" ? 90 : 0),
        rank: app.hr_report?.rerank_rank ?? idx + 1,
        created_at: app.created_at,
        strengths: app.hr_report?.strengths || [],
        gaps: app.hr_report?.gaps || [],
        flag_reasons: app.hr_report?.risks || [],
      })));
  },

  runScreening: (jobId: string, shortlistCount: number = 5) => {
    return apiFetch<{ screening_run_id: string; status: string }>(`/jobs/${jobId}/screening`, {
      method: "POST",
      body: JSON.stringify({ shortlist_count: shortlistCount }),
    }, "recruiter");
  },

  getScreeningStatus: (jobId: string) => {
    return apiFetch<{
      status: string;
      phase3_status?: string;
      phase4_status?: string;
      eligible_candidate_count?: number;
      final_shortlisted_candidates_count?: number;
    }>(`/jobs/${jobId}/screening-status`, {}, "recruiter");
  },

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
