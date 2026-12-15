# Frontend API integration matrix

**Audit date:** 2026-12-12. The authoritative comparison used `api/handlers/application_handler.py`; SAM and OpenAPI each expose the same 37 operations.

## Frontend-consumed operations

| Frontend consumer | Method and endpoint | Auth / caller | Compatibility | Notes |
|---|---|---|---|---|
| Marketplace | `GET /jobs?q&limit&skip` | Public | Compatible | Server bounds limit 1–50; UI uses a bounded page. |
| Public job detail/apply | `GET /jobs/{job_id}` | Public | Compatible | Public response deliberately omits tenant name; UI handles absence. |
| Candidate apply | `POST /candidate/jobs/{job_id}/applications` | Candidate JWT | Compatible | Server derives ownership from subject; returns presigned upload metadata. |
| Candidate upload | Presigned S3 `PUT` | URL capability | Compatible with limitation | PDF content type set correctly; expired URL recovery is WORKFLOW-001. |
| Candidate dashboard | `GET /candidate/applications?limit&skip` | Candidate JWT | Compatible | Subject-scoped; candidate-safe allowlist. |
| Candidate tracking | `GET /candidate/applications/{application_id}` | Candidate JWT | Compatible | Client ignores redundant job ID argument. |
| Candidate feedback | `GET /candidate/applications/{application_id}/feedback` | Candidate JWT | Compatible with caveat | Correct ownership contract; `has_feedback` semantics cause CONTRACT-001. |
| Recruiter session/onboarding | `GET /me`; `POST /recruiter/onboarding/tenant` | Recruiter JWT | Compatible | Explicit onboarding, not automatic. |
| Job list/detail/create | `GET/POST /tenants/{tenant_id}/jobs`; `GET /tenants/{tenant_id}/jobs/{job_id}` | Recruiter JWT | Compatible with caveat | Tenant helper always chooses first/cached membership (MULTI-001). |
| Job lifecycle | `PATCH/DELETE /jobs/{job_id}` | Recruiter JWT | Compatible | Backend requires ADMIN. |
| Applications | `GET/DELETE /jobs/{job_id}/applications...` | Recruiter JWT | Compatible | Bounded list; summary/overview scope becomes incomplete above 100 (PERF-001). |
| Secure resume | `GET /jobs/{job_id}/candidates/{candidate_id}/resume-url` | Recruiter JWT | Compatible | Client passes application ID; server supports unambiguous application lookup. |
| Rubrics | `GET/POST /jobs/{job_id}/rubric`; `POST .../approve` | Recruiter JWT | Compatible | Generate only by explicit interaction. |
| Screening | `POST /jobs/{job_id}/screening`; `GET .../status`; `GET .../results`; `GET /screening-runs/{id}` | Recruiter JWT | Compatible | Polling is active-state-only. |
| Phase 4 | `POST .../phase4` | Recruiter JWT | Compatible | Explicit resume action; server requires approved rubric. |
| Batch confirmation | `POST .../decisions/batch` | Recruiter JWT | Compatible | UI uses application IDs and latest run ID. |
| Reconciliation | `POST .../reconcile` | Recruiter JWT | Compatible | UI shows only to ADMIN; server preserves finalized decisions. |
| Deep Dive report | `GET /jobs/{job_id}/candidates/{candidate_id}/report` | Recruiter JWT | **Incompatible security** | Frontend contract is correct, but server has SEC-001. |
| Review queue | `GET /jobs/{job_id}/review-queue`; `POST .../{candidate_id}/action` | Recruiter JWT | **Incompatible authorization** | Read is MEMBER-scoped; action can make final decision as MEMBER (SEC-002). |
| Organization | `GET/POST/DELETE /tenants/{tenant_id}/members` | Recruiter JWT | Compatible | Server protects sole-admin removal. |

## Available backend operations without a current primary frontend consumer

| Method and endpoint | Status | Reason / limitation |
|---|---|---|
| `POST /tenants` | Intentional no consumer | General tenant creation is not used; explicit onboarding is used instead. |
| `POST /jobs/{job_id}/applications` | Legacy only | Public/token-based legacy submission; current candidate UI correctly prefers authenticated creation. |
| `GET /jobs/{job_id}/applications/{application_id}/status` | Legacy only | Requires application token; current candidate UI uses owned application route. |
| `GET /jobs/{job_id}/applications/{application_id}/feedback` | Legacy only | Token/recruiter path; current candidate UI uses owned feedback route. |

## Request/response contract observations

1. All frontend API methods attach an ID token only for the recruiter or candidate portal. Public marketplace calls do not attach a Cognito token; presigned S3 uploads are fetched directly without an Authorization header.
2. Errors support both application `{error}` and API Gateway `{message}` shapes in `apiFetch`.
3. Application list, marketplace list, and candidate list preserve `total`, `limit`, and `skip`. The frontend does not treat the length of a paginated page as a global total when the API supplies `total`.
4. `ScreeningRun` and `CandidateReport` types model nullable score/rank values. The reviewed presentation code displays “Not ranked” or “Not assessed” rather than forcing zero.
5. The review-queue client discards the backend `count` field and derives count from returned items. This is functionally correct for the default unresolved queue, but it loses an authoritative field should queue pagination be introduced.
6. The report handler can return either an explanation object or an HR-report object. `CandidateReport` is permissive enough to compile, but this heterogeneous contract deserves a backend-normalized response before further report features.

## Contract/documentation discrepancies

| Source | Discrepancy | Impact |
|---|---|---|
| `docs/api-contract.md:68` | Marks candidate-owned listing as pending F1.2/not complete. | Stale operator/developer guidance; current frontend calls the protected route and all three definitions map it. |
| Historical project notes | Refer to 34 synchronized operations. | Current router/SAM/OpenAPI inventory is 37 operations. |
| Report handler | Documents recruiter MEMBER access but disk branch returns before membership verification. | SEC-001; implementation, not frontend client, is source of truth. |
| Review action handler | Documented as MEMBER; endpoint writes final decisions. | SEC-002; contract must be tightened or final decision authority explicitly redefined. |

## Route parity method

AST parsing of `_ROUTES` found 37 `(method, path)` keys. A direct `Path`/`Method` scan of `template.yaml` found 37 API events. An OpenAPI operation scan found 37 operations across 30 path objects. This audit did not modify any of those artifacts.
