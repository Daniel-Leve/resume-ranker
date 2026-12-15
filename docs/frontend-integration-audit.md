# RecruitAI frontend integration audit

**Audit date:** 2026-12-12  
**Scope:** read-only source, API-contract, route, test, and build audit. No application source, backend source, AWS resources, data, or live workflows were changed.

## Executive summary

The frontend has a coherent route structure, uses the deployed 37-operation API surface through a centralized client, and compiles and tests successfully. Candidate-owned routes, recruiter tenant checks, secure resume URLs, screening, reconciliation, and batch confirmation are all represented in the client.

Two backend authorization defects block an unqualified production-readiness recommendation:

1. **P0 SEC-001:** the HR-report handler reads a local report file and returns it before it verifies the caller's membership in the job's tenant. API Gateway still requires a Cognito token, but any authenticated principal could retrieve an on-disk report if it knows a job and candidate/application identifier.
2. **P1 SEC-002:** a tenant `MEMBER` can call the review-queue action handler to persist a shortlist or rejection decision. The frontend does not supply an authoritative security boundary; the handler must require `ADMIN` for decision-changing actions.

The main frontend defects are a phase-3/phase-4 status conflation in the candidate portal, incomplete post-mutation cache invalidation, no usable multi-tenant selection despite the data model supporting it, and expired-upload recovery that retries an expired presigned URL. The audit found no evidence that the frontend fabricates scores, ranks, recommendations, or final decisions.

## Baseline and route inventory

- `frontend/src`: 81 source files were enumerated.
- `frontend/src/App.tsx`: 31 `<Route>` declarations inspected. These represent 21 distinct rendered screen components, four recruiter job-workspace aliases, redirects, protected parents, and a catch-all redirect.
- Router, SAM, and OpenAPI: **37 method/path operations** each; OpenAPI defines 30 path objects. The older “34 operations” wording is stale.
- The frontend uses one centralized API module: `frontend/src/lib/api/index.ts`.
- Local Git status was clean before this audit; only the three requested audit documents are written by this task.

### Screen coverage

| Area | Route/component | Contract dependencies | Audit result |
|---|---|---|---|
| Recruiter auth | `/recruiter/login` / `RecruiterLoginPage` | Cognito + `GET /me` | Safe internal redirect helper used; membership is checked after sign-in. |
| Onboarding | `/recruiter/onboarding` / `RecruiterOnboardingPage` | `POST /recruiter/onboarding/tenant` | Explicit action only; no automatic tenant creation found. |
| Overview | `/recruiter/dashboard` / `RecruiterDashboardPage` | jobs + selected-job applications | Accurate only for its selected job/application page; see PERF-001. |
| Job management | `/recruiter/jobs`, `/new`, job workspace | tenant jobs, patch/delete, public posting | Lifecycle controls are wired; server enforces authorization. |
| Applications | workspace applications tab | list/detail/archive/resume URL | Pagination exists; partial summary scope is handled honestly. |
| Rubrics | workspace rubric tab | GET/POST/approve rubric | Explicit provider-triggering generation action; approved state is read-only in UI. |
| Screening | workspace screening tab | run/status/results/phase-4/batch | Polling only while active; no live mutation was executed. |
| Deep Dive | candidate detail | application/results/report/resume URL | Uses application ID; report endpoint has SEC-001. |
| Review Queue | workspace review tab | queue/action/reconcile | Reconciliation is ADMIN-gated in UI and server; review resolution has SEC-002. |
| Organization | `/recruiter/settings` | profile, members, tenant jobs | Membership mutations are present and refetched. |
| Marketplace | `/jobs`, `/jobs/:jobId` | public jobs/job | Bounded pagination/search is wired. |
| Apply | `/jobs/:jobId/apply` | authenticated create + presigned upload | Duplicate create prevention works in-page; expired-upload recovery does not. |
| Candidate dashboard/tracking | `/candidate/dashboard`, `/track` | owned applications/detail | Candidate identity is part of query keys; see DATA-001. |
| Candidate feedback | `/candidate/feedback/:jobId/:applicationId` | owned detail/feedback | Candidate-safe endpoints used; availability hint may overstate availability. |
| Candidate auth | login/signup/forgot-password | Cognito | Email confirmation and reset are wired; duplicate label remains (UI-001). |

Aliases such as `/recruiter/jobs/:jobId/rubric` and the nested workspace rubric route render the same component. `/track` is public at router level but its query is disabled without a candidate identity, and the endpoint uses the candidate-owned route.

## Confirmed findings

### SEC-001 — P0: HR report can be returned before tenant authorization

- **Affected workflow:** recruiter Deep Dive and any authenticated API caller.
- **Evidence:** `api/handlers/application_handler.py:1266-1289` calculates the report file path and returns `json.load(f)` when it exists. The job lookup and `require_tenant_access(... minimum_role="MEMBER")` occur later at `1291-1308`.
- **Expected:** no report content is read or returned until the job tenant and caller's membership are verified.
- **Actual:** any valid Cognito principal can reach this protected API Gateway route, and the handler's local-file branch bypasses its tenant membership check.
- **Root cause:** authorization is after an alternate local-storage retrieval path.
- **Minimal correction:** resolve the job and require tenant membership before every report source (disk and MongoDB); then restrict disk lookup to the authorized job/candidate scope.
- **Backend change required:** yes. Frontend changes cannot enforce this boundary.
- **Regression risk:** medium; add cross-tenant and candidate-principal handler tests for both disk and Mongo fallback branches.

### SEC-002 — P1: MEMBER role can persist final shortlist/rejection decisions

- **Affected workflow:** Human Review Queue.
- **Evidence:** `api/handlers/application_handler.py:1381-1475` permits `minimum_role="MEMBER"` at line 1415, then action values `promote` and `confirm_reject` update `decision`, `status`, and `decision_status`.
- **Expected:** final recruiter decisions require the same server-side ADMIN authority as batch decision confirmation and reconciliation.
- **Actual:** a MEMBER can call the endpoint directly; hiding a control in the frontend is not a security boundary.
- **Root cause:** review resolution and final decision persistence share a MEMBER authorization check.
- **Minimal correction:** require ADMIN for `promote` and `confirm_reject`; retain MEMBER only for a non-decision follow-up if that is a deliberate policy. Update OpenAPI/API contract and tests.
- **Backend change required:** yes.
- **Regression risk:** medium; test MEMBER denial and ADMIN success for both decisions, and preserve the non-decision rubric-review policy deliberately.

### DATA-001 — P2: candidate status treats phase 3 completion as assessment completion

- **Affected screen:** Candidate dashboard and application tracking.
- **Evidence:** `frontend/src/features/candidate-dashboard/candidateDashboardData.ts:19` considers either `phase3_status` or `phase4_status` complete, and line 28 presents “Awaiting decision.” The milestone renderer correctly uses Phase 4 only later in the same module.
- **Expected:** Phase 3 semantic reranking and Phase 4 rubric assessment remain distinct; Phase 3 completion must not imply that assessment has completed.
- **Actual:** a completed rank-only run reaches the candidate-facing “Awaiting decision” branch rather than a clearly ranking/screening-specific status.
- **Root cause:** `assessmentComplete` combines unrelated lifecycle fields.
- **Minimal correction:** introduce separate phase-3-complete and phase-4-complete presentations; preserve the existing candidate-safe language.
- **Backend change required:** no.
- **Regression risk:** low; add fixtures for Phase 3 completed/Phase 4 not started, paused, failed, and completed.

### DATA-002 — P2: decision-changing mutations do not invalidate every displayed application query

- **Affected workflow:** screening batch confirmation and Review Queue resolution followed by Applications Management or job overview navigation.
- **Evidence:** `CandidatePipelinePage.tsx:79` and `ReviewQueuePage.tsx:65` invalidate `recruiter-applications`, but Applications Management uses `applications-management` and `applications-summary` at `ApplicationsManagementPage.tsx:59-60`; the workspace uses `job-applications` at `JobWorkspacePage.tsx:96`.
- **Expected:** all application lists/details whose decision fields may have changed are invalidated after a confirmed mutation.
- **Actual:** pages can display cached undecided application data until the normal stale window/refetch.
- **Root cause:** related data is keyed under three incompatible prefixes without a shared invalidation utility.
- **Minimal correction:** define a scoped invalidation helper for an application/job, or standardize application query keys.
- **Backend change required:** no.
- **Regression risk:** low; test invalidation after batch confirmation, review action, and reconciliation.

### WORKFLOW-001 — P1: expired presigned upload cannot be recovered in the current candidate UI

- **Affected workflow:** candidate application submission after a failed/expired PDF upload.
- **Evidence:** `frontend/src/features/candidate-applications/ApplyPage.tsx:56-76` stores the one `ApplicationCreated` response and retry calls `uploadResume(createdApplication, file)` again. The backend sends a 900-second URL (`api/handlers/application_handler.py:383-448`) and exposes no refresh-upload-URL route.
- **Expected:** after a presigned URL expires, the user receives an honest recovery path that does not require a duplicate application or pretend retry can succeed.
- **Actual:** the UI advertises retry using the same URL; after expiry it will repeatedly fail.
- **Root cause:** upload recovery is limited to reusing the original short-lived URL.
- **Minimal correction:** add a tenant/job/application-scoped authenticated renewal contract, or clearly state the recovery limitation and allow a deliberate restart policy that the backend supports.
- **Backend change required:** yes for seamless recovery.
- **Regression risk:** medium; test failure before and after URL expiry without uploading live files.

### MULTI-001 — P2: multiple recruiter memberships are not selectable and are cached as the first tenant

- **Affected workflow:** recruiter workspace with more than one organization membership.
- **Evidence:** `frontend/src/lib/api/index.ts:87-103` returns the cached tenant ID or always stores `profile.tenants[0]`. There is no tenant-selection state or selector in the inspected route components.
- **Expected:** an authenticated multi-tenant recruiter can explicitly choose a membership, and all requests/cache keys use that selected tenant.
- **Actual:** the first membership becomes the implicit permanent workspace until sign-out; users cannot use other legitimate memberships.
- **Root cause:** tenant resolution was designed as a single-tenant helper despite multi-tenant profile data.
- **Minimal correction:** establish selected-tenant context with user-scoped storage and tenant-aware query keys; do not auto-create a tenant.
- **Backend change required:** no.
- **Regression risk:** medium; test tenant switch, account switch, logout, and cache isolation.

### CONTRACT-001 — P2: candidate feedback availability can be shown before feedback content exists

- **Affected screen:** Candidate Dashboard and Tracking.
- **Evidence:** the backend allowlist sets `has_feedback` true for every final rejection (`api/handlers/application_handler.py:2130-2142`), while the feedback route can return 404 when content is absent. `CandidateDashboardPage.tsx:91` then labels the action “View feedback.”
- **Expected:** “View feedback” should only appear when retrievable feedback is present, or the UI should label it as an attempt to check availability.
- **Actual:** a rejected candidate can be led to a feedback screen that correctly says unavailable.
- **Root cause:** `has_feedback` is overloaded to mean final decision eligible as well as content available.
- **Minimal correction:** return a content-availability field with precise semantics, or have the UI use neutral wording until a successful feedback fetch.
- **Backend change required:** preferred; a frontend wording-only mitigation is possible.
- **Regression risk:** low; add 404-after-rejection fixture coverage.

### DOC-001 — P2: API documentation retains obsolete F1.1/F1.2 rollout state

- **Affected artifact:** `docs/api-contract.md:68` says `GET /candidate/applications` is “pending F1.2” and should not be presented as complete. The frontend invokes the owned route and SAM/OpenAPI map it.
- **Expected:** repository contracts describe the deployed/current local implementation rather than retired staging cautions.
- **Actual:** operational documentation contradicts the current frontend and route inventory.
- **Root cause:** old completion-report language was not reconciled after later blocks.
- **Minimal correction:** update contract narrative and audit docs once security remediation is complete.
- **Backend change required:** no.
- **Regression risk:** none; documentation-only.

### PERF-001 — P2: 100-record overview/summary fetches become incomplete at scale

- **Affected screens:** Applications Management, Job Workspace Overview, recruiter dashboard selected-job metrics.
- **Evidence:** `ApplicationsManagementPage.tsx:59`, `JobWorkspacePage.tsx:96`, and `RecruiterDashboardPage.tsx:89-90` request `limit: 100`; the server caps list requests at 100 (`application_handler.py:1877-1918`). Some utilities correctly show an unavailable total when page scope is incomplete, but there is no complete aggregation endpoint.
- **Expected:** 100/500/1,000-applicant job metrics should be clearly scoped or server-aggregated without client-side N+1 requests.
- **Actual:** detailed tables paginate, but dashboard/readiness summaries become unavailable or represent the first 100 records only. This is honest in several views, but limits usefulness before bulk upload.
- **Root cause:** no tenant/job aggregate read model and intentional list cap.
- **Minimal correction:** add authoritative aggregate fields/endpoints before large-scale ingestion; retain bounded tables.
- **Backend change required:** yes for accurate all-record metrics.
- **Regression risk:** medium; use 101/500/1,000 synthetic fixtures and assert no additional per-candidate requests.

### UI-001 — P3: candidate sign-in has duplicate Password labels

- **Affected screen:** Candidate sign-in.
- **Evidence:** `frontend/src/features/candidate-auth/index.tsx:25` renders a `Label` for `candidate-password`; `PasswordField` at line 13 renders another label for the same control.
- **Expected:** one accessible label, with the recovery link grouped beside it.
- **Actual:** two visible Password labels appear.
- **Root cause:** shared password field owns a label while login supplies an additional label for layout.
- **Minimal correction:** let the parent own the label/link or add a label-suppression option to the shared field.
- **Backend change required:** no.
- **Regression risk:** low; add an accessible-form rendering test.

## Screening and lifecycle consistency

The frontend mostly keeps concepts separate:

- `CandidatePipelinePage` maps semantic rank/relevance, rubric score, recommendation, and final decision independently.
- `CandidateDeepDivePage` distinguishes `rerank_score`, `final_score`, AI recommendation, and recruiter-confirmed decision.
- `screeningData.ts` correctly treats only `RECOMMENDED_*` as batch-confirmable and only an undecided `NEEDS_REVIEW` record as unresolved.
- Job Overview uses the queue response for its unresolved review count and the latest run for AI recommendation distribution; those are intentionally different scopes.

The audit did **not** find evidence that `RECOMMENDED_REJECT` is rendered as a confirmed `REJECTED` decision, or that `RECOMMENDED_SHORTLIST` is rendered as a final shortlist. DATA-001 remains the confirmed lifecycle-label defect.

Finalized recruiter decisions are preserved by the batch endpoint's provenance/decision checks and by the reconciliation endpoint's final-decision protection. This was verified by source inspection; it was not exercised against live data.

## Authentication, authorization, and privacy observations

- Candidate and recruiter tokens are stored separately and token refresh uses Cognito `REFRESH_TOKEN_AUTH`.
- Route guards are user-experience guards only; server-side tenant/ownership checks are generally present and correctly used for applications, resume URLs, screening runs, and candidate-owned application APIs.
- `safeInternalDestination` rejects external redirects before navigation.
- Auth context clears TanStack Query cache on login/logout. Recruiter sign-out also clears the persisted tenant key.
- No secrets were printed or included in this report. Public frontend Cognito/API identifiers are configuration values, not treated as secrets.
- SEC-001 and SEC-002 prevent a clean security sign-off. The fallback use of `GLOBAL_REVIEW_QUEUE` after Mongo exceptions at `application_handler.py:1368-1377` and `1530-1540` is a **suspected** tenant-isolation concern during datastore failure; it needs a targeted backend test before being classified as a confirmed exposure.

## Performance/scalability assessment

| Scenario | Source-based estimate | Assessment |
|---|---:|---|
| Marketplace page | 1 bounded list request, max 50 rows | Scales predictably. |
| Candidate dashboard | 1 owned-list request, max 20 rows; 30-second polling only while a loaded page has active applications | Bounded, but final counts are unavailable across pages by design. |
| Recruiter applications table | 1 table request + 1 100-row summary request + optional selected detail/resume URL | Bounded but summary is incomplete beyond 100. |
| Screening page while active | results + status every 4 seconds, plus a 20-row application page | Bounded, but should pause/reduce when the document is hidden. |
| Deep Dive | 5 requests for one selected application (job, application, results, report, temporary resume URL) | Not an N+1 list pattern; resume URL fetch is per opened candidate. |
| Review Queue | queue + results + profile + tenant, then detail/report for selected item | Bounded for a job; no queue pagination is exposed by the API. |

No live load test was run. The 721.42 kB uncompressed production JavaScript bundle is a performance warning, not proof of a user-visible defect. Candidate tables and review queues have no virtualization, so 500–1,000 locally returned rows would be a future rendering concern; current server caps applications at 100 and queue pagination is unsupported.

## UI/accessibility and maintainability observations

- Design tokens and shared primitives are used consistently across the current screens.
- Loading, empty, and error states are present in audited data screens; error states generally avoid replacing failures with zero metrics.
- UI-001 is the only confirmed cosmetic/accessibility regression found by source inspection.
- Several feature components are intentionally large one-file views (notably Review Queue, Deep Dive, Rubric Studio, candidate auth). This is a maintainability concern, not a confirmed defect.
- Status mapping is duplicated between screening, candidate dashboard, Deep Dive, and UI status helpers. Centralization would reduce drift after DATA-001, but this is an improvement opportunity rather than a separate finding.
- Existing tests are primarily pure mapping/API-client tests. There are no rendered route/role/interaction tests for the critical workflows identified below.

## Validation and verification

| Command | Result |
|---|---|
| `npm run lint` | Passed (`tsc -b`). |
| `npm test -- --run` | Passed: 19 files, 48 tests. |
| `npm run build` | Passed. Vite emitted a non-blocking >500 kB chunk warning (721.42 kB JS / 200.62 kB gzip). |

Browser automation/rendered-route verification was unavailable in this environment. No live AWS, Cognito, API, S3, Textract, Voyage, Groq, screening, application, job, decision, or organization mutation was invoked. The route screen assessment above is source inspection, not browser verification.

## Readiness assessment

The frontend is **not ready for broad production or bulk-resume validation** until SEC-001 and SEC-002 are fixed and regression-tested. It is otherwise a functioning prototype with bounded lists, protected route intent, centralized API access, and a passing local build.

The recommended first remediation stage is: **backend authorization containment** (SEC-001 and SEC-002), plus focused handler tests. Only then address the frontend-only lifecycle/cache defects (DATA-001 and DATA-002) and the upload-recovery contract (WORKFLOW-001).
