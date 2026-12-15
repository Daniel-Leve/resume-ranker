# API Contract & Frontend Integration Guide

## 1. Overview & Architecture

The AI Resume Screening SaaS backend provides a multi-tenant REST API designed for two distinct user workflows:

1. **Recruiter Workspace (Protected):** Requires an Amazon Cognito JWT (`Authorization: Bearer <token>`). Every request strictly verifies tenant membership and role permissions (`ADMIN` vs `MEMBER`) against trusted MongoDB records.
2. **Candidate Application Portal:** Marketplace browsing, job detail, application creation, upload and legacy status tracking are public. Candidate-owned listing is Cognito-protected, but remains **pending F1.2**: the public application-creation route cannot receive API Gateway verified claims, so it cannot yet reliably establish `candidate_user_sub`. Candidate-facing responses never include recruiter reports, screening scores, rubric weights, tenant IDs or recruiter notes.

---

## 2. Authentication & Authorization Model

### Headers
- **Protected routes:** `Authorization: Bearer <id_token_or_access_token>`
- **Content type:** `Content-Type: application/json`

### Roles & Access Matrix

| Role | Permissions |
|---|---|
| **ADMIN** | Full administrative control within the tenant: create jobs, update jobs, trigger screening runs, invite/manage tenant members. |
| **MEMBER** | Read-only access within the tenant: list jobs, view job details, list applications, view application details, view screening results. |
| **Public** | Candidate actions: view public job posting, submit application & get presigned upload URL, check own application status. |

---

## 3. Endpoints Inventory

### Recruiter Workspace (Protected)

| Method | Path | Required Role | Description |
|---|---|---|---|
| `GET` | `/me` | Any Authenticated | Returns caller identity (`user_sub`, `email`) and tenant memberships with roles. |
| `POST` | `/tenants` | Any Authenticated | Creates a new tenant organization and assigns caller as `ADMIN`. |
| `POST` | `/tenants/{tenant_id}/jobs` | `ADMIN` | Creates a new job posting under the tenant. |
| `GET` | `/tenants/{tenant_id}/jobs` | `MEMBER` | Lists all jobs for the tenant. |
| `GET` | `/tenants/{tenant_id}/jobs/{job_id}` | `MEMBER` | Recruiter detail view of a job including application counts. |
| `PATCH` | `/jobs/{job_id}` | `ADMIN` | Updates job `title`, `description`, or `status` (`OPEN` / `CLOSED` / `ARCHIVED`). |
| `DELETE` | `/jobs/{job_id}` | `ADMIN` | Safely archives a job (`status: "ARCHIVED"`), preventing new applications while preserving audit history. |
| `GET` | `/jobs/{job_id}/applications` | `MEMBER` | Lists applications for a job with pagination (`limit`, `skip`, `status`). |
| `GET` | `/jobs/{job_id}/applications/{application_id}` | `MEMBER` | Recruiter detail view of applicant and resume version history. |
| `DELETE` | `/jobs/{job_id}/applications/{application_id}` | `MEMBER` | Safely archives an application (`status: "ARCHIVED"`). |
| `POST` | `/jobs/{job_id}/screening` | `ADMIN` | Triggers Phase 2+3+4 screening for all indexed applications. |
| `POST` | `/jobs/{job_id}/screening-runs/{screening_run_id}/phase4` | `ADMIN` | Starts or resumes bounded Phase 4 assessment for a completed Phase 3 run. Reuses indexed content and never repeats Voyage retrieval or reranking. Requires an approved rubric. |
| `POST` | `/jobs/{job_id}/screening-runs/{screening_run_id}/decisions/batch` | `ADMIN` | Explicitly confirms up to 50 persisted clear recommendations. The server validates assessment, resume, rubric, tenant, and run provenance and returns per-application partial failures. |
| `POST` | `/jobs/{job_id}/screening-runs/{screening_run_id}/reconcile` | `ADMIN` | Explicit recovery action for selected `NEEDS_REVIEW` applications. It uses only their verified review-queue evaluation, rechecks run/rubric/resume provenance, never calls AI services, and never overwrites a final recruiter decision. |
| `GET` | `/jobs/{job_id}/screening-results` | `MEMBER` | Gets latest screening results with rankings and Phase 4 explanations. Completed Phase 4 candidates may include a rubric-derived score, recommendation, deterministic reconciliation reason, and recruiter-only HR report. A recommendation remains distinct from a final recruiter decision. |
| `GET` | `/screening-runs/{screening_run_id}` | `MEMBER` | Gets specific screening run by ID with tenant isolation verification. |
| `GET` | `/jobs/{job_id}/candidates/{candidate_id}/resume-url` | `MEMBER` | Returns a 900-second presigned PDF GET URL for an application in the owning tenant. Prefer `application_id`; ambiguous legacy candidate IDs return `409`. |
| `GET` | `/jobs/{job_id}/candidates/{candidate_id}/report` | `MEMBER` | Returns a recruiter-only report for one unambiguous application in the owning tenant. Report retrieval is authorized before either MongoDB or legacy local-file access; local reports require matching job, candidate, and application provenance. |
| `GET` | `/jobs/{job_id}/review-queue` | `MEMBER` | Lists tenant-scoped human-review records. If authoritative queue storage is unavailable, returns `503 REVIEW_QUEUE_UNAVAILABLE`; it never substitutes an unscoped local queue. |
| `POST` | `/jobs/{job_id}/review-queue/{candidate_id}/action` | Action-specific | `promote` and `confirm_reject` require `ADMIN` because they persist final decisions (and may publish feedback). `fix_rubric` remains a MEMBER-only non-decision follow-up. All actions require owning-tenant membership and fail closed with `503 REVIEW_QUEUE_UNAVAILABLE` when authoritative storage is unavailable. |
| `GET` | `/tenants/{tenant_id}/members` | `MEMBER` | Lists all team members belonging to the tenant. |
| `POST` | `/tenants/{tenant_id}/members` | `ADMIN` | Adds or updates a team member (`user_sub`, `role: "ADMIN" | "MEMBER"`). |
| `DELETE` | `/tenants/{tenant_id}/members/{user_sub}` | `ADMIN` | Revokes organization membership for a user (with sole admin protection). |

### Candidate Application Portal

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/jobs?q=&limit=&skip=` | Public | Bounded marketplace page of allowlisted `OPEN` job fields only. `limit` is 1–50; invalid pagination returns `400`. |
| `GET` | `/jobs/{job_id}` | Public | Public job description for candidate application portal. Strips tenant data. |
| `POST` | `/jobs/{job_id}/applications` | Public | Submits application and returns S3 presigned PUT URL for resume PDF. |
| `GET` | `/jobs/{job_id}/applications/{application_id}/status` | Legacy application token | Legacy status check using `X-Application-Token`; knowing an ID is not sufficient. New authenticated applications use `/candidate/applications/{application_id}`. |
| `POST` | `/candidate/jobs/{job_id}/applications` | Candidate Cognito JWT | Creates an application owned by the verified `sub`; the caller cannot supply ownership. |
| `GET` | `/candidate/applications/{application_id}` | Candidate Cognito JWT | Candidate-safe status only when `candidate_user_sub` matches the verified `sub`. |
| `GET` | `/candidate/applications/{application_id}/feedback` | Candidate Cognito JWT | Candidate-safe feedback only when ownership matches; preserves 409 while decision is pending. |
| `POST` | `/recruiter/onboarding/tenant` | Cognito JWT | Explicitly opts into recruiter onboarding and creates the caller's first tenant/Admin membership. |
| `GET` | `/jobs/{job_id}/applications/{application_id}/feedback` | Application access token or owning recruiter | Candidate-safe feedback after a final decision. It is not a candidate-Cognito route yet. |
| `GET` | `/candidate/applications` | Cognito JWT | Subject-scoped candidate summaries. **Mapped but pending F1.2 ownership completion; do not present as a completed workflow.** |

### Error contract

Handler errors use `{"error":"…","code":"OPTIONAL_CODE"}`. API Gateway authorizer/routing failures may instead use `{"message":"Unauthorized"}` or `{"message":"Missing Authentication Token"}`. Clients must use HTTP status before attempting to interpret error fields; an empty array in a successful `200` is distinct from an error.

| Status | Meaning in this API |
|---|---|
| `400` | Missing/invalid request data or invalid pagination. |
| `401` | Missing/invalid application credential or handler authentication context. API Gateway may reject earlier. |
| `403` | Verified identity lacks tenant membership/role, or candidate access token is invalid. |
| `404` | Routed resource, job, application, run, report, or resume is absent. |
| `409` | Job lifecycle conflict, duplicate/active screening conflict, pending decision, or ambiguous legacy candidate ID. |
| `429` | Not emitted by the handler today; may be returned by API Gateway/WAF if configured in future. |
| `5xx` | Handler/infrastructure failure. Handler returns `{"error":"Internal server error."}` for uncaught exceptions. |

---

### Resource Lifecycle & Deletion Policy

1. **Jobs (Archival over Hard Deletion):**
   - Hard deleting a job drops relational integrity with candidate resumes stored in S3, MongoDB vector chunks, and historical screening runs.
   - Therefore, `DELETE /jobs/{job_id}` performs a **soft-delete / archival**: it transitions the job status to `ARCHIVED`.
   - Archived jobs are no longer displayed on public job boards and cannot receive new applications, but remain accessible to recruiters for compliance.
2. **Applications (Archival):**
   - Recruiters can archive withdrawn or disqualified candidates via `DELETE /jobs/{job_id}/applications/{application_id}`.
   - The application status transitions to `ARCHIVED`, excluding it from subsequent screening runs while preserving audit logs.
3. **Tenant Memberships (Revocation):**
   - Admins can revoke access via `DELETE /tenants/{tenant_id}/members/{user_sub}`.
   - **Sole Administrator Protection:** If the target user is the only `ADMIN` in the tenant, the backend rejects revocation with HTTP `400 Bad Request` (`LAST_ADMIN_PROTECTION`) to prevent permanently orphaned tenant organizations.

---

## 4. Frontend Integration Workflows

### Recruiter Workflow: Login to Screening Results

```mermaid
sequenceDiagram
    autonumber
    actor Recruiter as Recruiter (SPA)
    participant API as API Gateway / Lambda
    participant Mongo as MongoDB Atlas
    participant SQS as SQS ScreeningQueue
    participant Worker as Screening Worker

    Recruiter->>API: GET /me (Bearer token)
    API->>Mongo: Find tenant_memberships for user_sub
    API-->>Recruiter: 200 OK (user_sub, email, tenants: [{tenant_id, role}])

    Recruiter->>API: GET /tenants/{tenant_id}/jobs
    API-->>Recruiter: 200 OK (jobs list)

    Recruiter->>API: GET /jobs/{job_id}/applications?limit=50
    API-->>Recruiter: 200 OK (total, applications: [{status, phase2_status}])

    Recruiter->>API: POST /jobs/{job_id}/screening
    API->>Mongo: Verify >= 1 application is INDEXED
    API->>SQS: Send screening message
    API-->>Recruiter: 202 Accepted (screening_run_id, status: QUEUED)

    loop Polling Status
        Recruiter->>API: GET /jobs/{job_id}/screening-results
        API-->>Recruiter: 200 OK (status: RUNNING_PHASE2 | RUNNING_PHASE3 | COMPLETED)
    end
```

### Candidate Workflow: Public Application Submission

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Candidate
    participant API as API Gateway / Lambda
    participant S3 as Amazon S3
    participant Pipeline as Phase 1 & 2 Pipeline

    Candidate->>API: GET /jobs/{job_id}
    API-->>Candidate: 200 OK (title, description, status: OPEN)

    Candidate->>API: POST /jobs/{job_id}/applications {candidate_name}
    API-->>Candidate: 201 Created (application_id, upload_url, s3_key)

    Candidate->>S3: PUT resume.pdf to upload_url (Content-Type: application/pdf)
    S3-->>Candidate: 200 OK

    Candidate->>API: GET /jobs/{job_id}/applications/{application_id}/status
    API-->>Candidate: 200 OK (status: PENDING_UPLOAD -> PROCESSING -> INDEXED)
```

---

## 5. Screening Results Response Schema (with Phase 4 Explainability)

When `GET /jobs/{job_id}/screening-results` or `GET /screening-runs/{screening_run_id}` is called:

```json
{
  "screening_run_id": "8f3b2e7a-1122-43bb-a55e-9a1b2c3d4e5f",
  "job_id": "backend-eng-001",
  "tenant_id": "tenant-alpha",
  "status": "COMPLETED",
  "phase2_status": "COMPLETED",
  "phase3_status": "COMPLETED",
  "phase4_status": "COMPLETED",
  "eligible_candidate_count": 5,
  "candidate_count": 5,
  "processing_time_sec": 3.82,
  "created_at": "2026-10-13T12:00:00Z",
  "completed_at": "2026-10-13T12:00:04Z",
  "candidates": [
    {
      "candidate_id": "cand_alice",
      "application_id": "app_alice_01",
      "candidate_name": "Alice Smith",
      "rerank_rank": 1,
      "rerank_score": 0.94215,
      "rank_change": 0,
      "phase2": {
        "hybrid_score": 0.0823,
        "lexical_rank": 1,
        "vector_rank": 1,
        "matched_chunks": [
          { "chunk_id": "alice_exp_00", "section": "experience" },
          { "chunk_id": "alice_skills_00", "section": "skills" }
        ]
      },
      "source_key": "tenants/tenant-alpha/jobs/backend-eng-001/applications/app_alice_01/resume.pdf",
      "explanation": {
        "candidate_id": "cand_alice",
        "rerank_rank": 1,
        "rerank_score": 0.94215,
        "summary": "Ranked #1 by semantic reranking. The retrieved resume evidence includes relevant experience and skills aligned with the job requirements, with supporting content found in the Experience, Skills section(s).",
        "matched_sections": ["experience", "skills"],
        "supporting_evidence": [
          {
            "chunk_id": "alice_exp_00",
            "section": "experience",
            "excerpt": "Senior Python developer building high-throughput APIs with PostgreSQL and Redis caching.",
            "relevance_keyword": "Python",
            "content_hash": "a4d8721c4e97652e"
          }
        ],
        "requirement_alignment": [
          {
            "requirement": "3+ years of Python backend development",
            "category": "required",
            "status": "supported",
            "supporting_chunks": ["alice_exp_00"],
            "evidence_excerpts": [
              "Senior Python developer building high-throughput APIs with PostgreSQL and Redis caching."
            ],
            "rationale": "Supported by candidate's resume content with relevant evidence for (Python) in chunk(s) alice_exp_00."
          },
          {
            "requirement": "Kafka event-driven streaming",
            "category": "preferred",
            "status": "not_established",
            "supporting_chunks": [],
            "evidence_excerpts": [],
            "rationale": "Direct evidence for this requirement was not established in the candidate's retrieved resume chunks."
          }
        ],
        "evidence_gaps": [
          "Requirement 'Kafka event-driven streaming' was not established by the retrieved resume evidence (indicates absence of evidence in retrieved chunks, not necessarily absence of qualification)."
        ],
        "limitations": [
          "Explanations reflect only the resume chunks retrieved and evaluated in Phases 2 and 3, not the full un-chunked resume or full candidate background.",
          "Reranker rank reflects overall semantic relevance to the job description, not an isolated sum or arithmetic score of individual requirements.",
          "Unestablished requirements indicate absence of direct evidence in retrieved resume chunks, not confirmed lack of candidate qualification.",
          "No protected personal characteristics (e.g. age, gender, ethnicity) are evaluated or utilized in ranking or explainability."
        ],
        "explanation_version": "1.0.0"
      }
    }
  ]
}
```

---

## 6. Lifecycle & Error States for Frontend Display

| Entity | State | Frontend Badge / Action |
|---|---|---|
| **Application** | `PENDING_UPLOAD` | Yellow: "Upload Pending" (waiting for PDF PUT to S3) |
| **Application** | `PROCESSING` / `phase1_status: "IN_PROGRESS"` | Blue spinner: "Text Extraction" (Textract async) |
| **Application** | `phase2_status: "INDEXING"` | Blue spinner: "Embedding & Indexing" |
| **Application** | `phase2_status: "INDEXED"` | Green check: "Ready for Screening" |
| **Application** | `FAILED` | Red alert: "Processing Failed" |
| **Screening Run** | `QUEUED` | Yellow: "Queued" |
| **Screening Run** | `RUNNING_PHASE2` | Blue spinner: "Hybrid Retrieval" |
| **Screening Run** | `RUNNING_PHASE3` | Blue spinner: "Semantic Reranking" |
| **Screening Run** | `COMPLETED` | Green check: Display Ranked Candidates & Evidence |
| **Screening Run** | `FAILED` | Red alert: Display error message |
