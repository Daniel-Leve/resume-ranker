# R0 Security and Authorization Remediation

**Date:** 2026-12-12  
**Scope:** SEC-001 candidate-report authorization, SEC-002 final-decision authorization, and review-queue fallback isolation.  
**Live systems:** No AWS, Cognito, MongoDB, Textract, Voyage, Groq, SQS, Lambda, or production data was accessed or changed.

## Result

**Local implementation: GO. Deployment: required before the changes protect the deployed API.**

The requested R0 defects were confirmed in source, corrected locally, and covered by mocked regression tests. The screening, retrieval, reranking, rubric, assessment, evidence, reconciliation, feedback-generation, and worker orchestration implementations were not changed.

## Confirmed root causes and repairs

### SEC-001 — report content was read before tenant authorization

**Before:** `GET /jobs/{job_id}/candidates/{candidate_id}/report` built a local filesystem path and returned JSON before resolving the job or checking tenant membership. A valid authenticated principal without recruiter membership could therefore receive a local report if it knew a usable job/candidate identifier.

**After:** the handler now:

1. validates the authenticated identity;
2. resolves the job and authoritative tenant;
3. requires `MEMBER` membership in that tenant;
4. resolves one application in the authorized job/tenant scope, preferring canonical `_id`/`application_id` and returning `409 AMBIGUOUS_CANDIDATE_ID` for duplicate legacy candidate IDs;
5. reads a legacy local report only through a contained path derived from the scoped application's stored candidate ID; and
6. returns a local or persisted MongoDB report only when `job_id`, `application_id`, and `candidate_id` provenance match that application.

The disk path is still needed for Phase 4's local/CLI best-effort report output (`phase4/generators.py`). It was retained. It is not used as an authorization substitute; legacy files without reliable provenance now fail closed rather than being returned.

### SEC-002 — MEMBER could persist final decisions

**Before:** the review-action handler required only `MEMBER` and then allowed `promote` and `confirm_reject` to resolve the queue record, write final application decisions, write review history, and potentially publish candidate feedback.

**After:** action-specific server-side authorization is enforced before queue resolution or any mutation:

| Action | Required role | Behaviour |
|---|---|---|
| `promote` | `ADMIN` | Records final shortlist decision. |
| `confirm_reject` | `ADMIN` | Records final rejection and may publish already-generated candidate-safe feedback. |
| `fix_rubric` | `MEMBER` | Retained as a non-decision rubric-review follow-up; it does not update an application decision. |

The Review Queue UI now hides final-decision controls from MEMBER users while retaining the non-decision rubric action. Backend checks remain the security boundary.

### Review-queue fallback isolation — confirmed defect

**Before:** an empty MongoDB queue and MongoDB exceptions could fall back to `GLOBAL_REVIEW_QUEUE`, a process-local/file-backed collection without authoritative tenant-scoped authorization in these API paths. The action route could also mutate that fallback after a scoped Mongo lookup failed.

**After:** the API never substitutes `GLOBAL_REVIEW_QUEUE` for an authorized datastore operation. It returns `503 REVIEW_QUEUE_UNAVAILABLE` if authoritative review-queue storage fails. The screening-status review count also uses only the tenant-scoped MongoDB queue.

This is intentionally fail-closed: a temporary datastore failure may make the queue unavailable, but it cannot expose or mutate records from another tenant's fallback collection.

## Files changed

- `api/handlers/application_handler.py` — scoped application/report provenance helpers; report authorization ordering; action-specific ADMIN enforcement; fail-closed review-queue behavior.
- `api/tests/test_r0_security_authorization.py` — new mocked security regression tests.
- `api/tests/test_phase4_api_endpoints.py` — replaces its global queue fixture with authoritative tenant-scoped queue data.
- `frontend/src/features/review-queue/ReviewQueuePage.tsx` — hides final-decision controls from MEMBER users.
- `docs/openapi.yaml` — report/review authorization, ambiguity, and service-unavailable responses.
- `docs/api-contract.md` — action-specific review permissions and fail-closed contract.

## Regression coverage added

- Authorized tenant MEMBER can retrieve a matching local report.
- Cross-tenant recruiter, authenticated candidate without membership, and unauthenticated caller cannot retrieve that report.
- Missing job, application from another job, ambiguous legacy candidate ID, missing report, and unsafe legacy path are denied or fail closed.
- Persisted MongoDB application reports remain available when their provenance matches.
- ADMIN succeeds for `promote` and `confirm_reject`.
- MEMBER receives `403` for both final-decision actions, with no queue mutation, application mutation, feedback publication, or history insert.
- MEMBER retains `fix_rubric`; it changes the review record only and leaves the final application decision undecided.
- Simulated datastore failure returns `503` for queue reads/actions and proves neither global fallback listing nor fallback mutation is invoked.

## Validation performed

| Command | Actual result |
|---|---|
| `.\.venv\Scripts\python.exe -m pytest api\tests\test_r0_security_authorization.py api\tests\test_phase4_api_endpoints.py api\tests\test_f1_1_api_contract_parity.py -q` | **23 passed** |
| `.\.venv\Scripts\python.exe -m pytest -q` | **277 passed** (mocked suite) |
| `.\.venv\Scripts\python.exe -m openapi_spec_validator docs\openapi.yaml` | **Passed** (`OK`) |
| Route/SAM/OpenAPI parity test | **Passed**; exact operation sets remain **37** |
| Duplicate YAML key / OpenAPI 3.0.3 test | **Passed** |
| `sam validate --lint` | **Passed**; valid SAM template |
| `npm run lint` | **Passed** (`tsc -b`) |
| `npm test -- --run` | **19 files, 48 tests passed** |
| `npm run build` | **Passed**; non-blocking Vite warning remains for a 721.56 kB minified JS chunk |

The first full-suite attempt was blocked by sandbox temporary-directory permissions, not application assertions. The identical mocked suite was rerun with local temporary-file permission and passed in full. No live security verification was performed.

## Remaining security and operational considerations

- API Gateway/Cognito authorizer configuration and live tenant membership data still need controlled post-deployment verification; mocked tests cannot prove deployed configuration.
- Report records or legacy disk files missing matching job/application/candidate provenance will now return `404`. This is a deliberate confidentiality trade-off; repairing those records requires a separate, approved migration/claim process.
- During MongoDB outages, review-queue reads and actions now return `503` instead of showing process-local fallback data. Clients should present the existing retry/error state.
- No new endpoints, dependencies, AWS resources, IAM permissions, queues, or collections were introduced.

## Deployment impact

Deployment is required for backend authorization and fail-closed behavior to reach the API. The small Review Queue visibility change also requires the normal frontend release. No SAM build, SAM deployment, CloudFormation mutation, database migration, or provider invocation was performed for R0.
