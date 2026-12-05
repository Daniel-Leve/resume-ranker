# F1.1 completion report — API contract and infrastructure foundation

Completed locally on 2026-12-04. No `sam deploy`, AWS resource change, production migration, Textract/Lambda/Groq/Voyage invocation, or live-data operation was performed.

## 1. Confirmed route discrepancies

The route inventory was parsed from Python `_ROUTES`, SAM `Api` events, and `docs/openapi.yaml` operations. Before this block: 30 router operations versus 27 SAM and OpenAPI operations. The only router-only operations were:

| Method | Path | Resolution |
|---|---|---|
| GET | `/jobs` | Added public SAM event and OpenAPI operation; handler now bounds `limit` to 1–50, supports literal `q` search, and returns allowlisted fields only. |
| GET | `/candidate/applications` | Added Cognito-authorized SAM event and OpenAPI operation, explicitly marked pending F1.2 ownership completion. |
| GET | `/jobs/{job_id}/candidates/{candidate_id}/resume-url` | Added Cognito-authorized SAM event and OpenAPI operation; added scoped `s3:GetObject` permission needed to create the existing presigned GET URL. |

`GET /screening-runs/{screening_run_id}`, `POST /tenants`, and `GET /tenants/{tenant_id}/jobs/{job_id}` were already present in all three sources. The F0 report reflected an older comparison; F1.1’s parsed parity test is the current source of truth.

## 2. Final inventory

All three definitions now contain the same 30 operations:

```text
GET    /me
POST   /tenants
GET    /tenants/{tenant_id}/jobs
POST   /tenants/{tenant_id}/jobs
GET    /tenants/{tenant_id}/jobs/{job_id}
GET    /jobs
GET    /jobs/{job_id}
PATCH  /jobs/{job_id}
DELETE /jobs/{job_id}
GET    /jobs/{job_id}/applications
POST   /jobs/{job_id}/applications
GET    /jobs/{job_id}/applications/{application_id}
DELETE /jobs/{job_id}/applications/{application_id}
GET    /jobs/{job_id}/applications/{application_id}/status
GET    /jobs/{job_id}/applications/{application_id}/feedback
POST   /jobs/{job_id}/screening
GET    /jobs/{job_id}/screening-results
GET    /screening-runs/{screening_run_id}
GET    /candidate/applications
GET    /jobs/{job_id}/candidates/{candidate_id}/resume-url
GET    /tenants/{tenant_id}/members
POST   /tenants/{tenant_id}/members
DELETE /tenants/{tenant_id}/members/{user_sub}
POST   /jobs/{job_id}/rubric
GET    /jobs/{job_id}/rubric
POST   /jobs/{job_id}/rubric/approve
GET    /jobs/{job_id}/screening-status
GET    /jobs/{job_id}/candidates/{candidate_id}/report
GET    /jobs/{job_id}/review-queue
POST   /jobs/{job_id}/review-queue/{candidate_id}/action
```

## 3. Request/response and screening contracts

`docs/openapi.yaml` now describes public marketplace paging, public field allowlisting, presigned upload metadata, candidate-safe application summaries, resume download metadata, and the missing operation/security definitions. Existing models document recruitment job/application data, Phase 2 hybrid retrieval fields, lexical/vector ranks, matched chunks, Phase 3 rerank values/rank changes, Phase 4 explanations/evidence, and screening-run lifecycle fields.

The contract preserves absent values as absent/nullable. This block does not derive a score from a decision, substitute zero for a missing score, or generate a rank from array order. Application ingestion status, Phase 2 status, Phase 3 status, Phase 4 status, review state and final decision remain separate concepts.

## 4. Authorization findings

- Public marketplace is intentionally unauthenticated and returns only `job_id`, title, description, nullable location, OPEN status, created time and display tenant name. It does not return tenant IDs, application counts, candidate data, screening results, rubrics or internal job fields.
- Candidate listing uses `_require_auth()` and queries `candidate_user_sub` from verified claims. It remains pending because the public API Gateway route for creation does not provide authorizer claims to reliably populate that field.
- Resume downloads require recruiter JWT plus `MEMBER` membership in the authoritative job tenant. Lookup prefers unique application IDs. A legacy name-derived candidate ID that maps to more than one application returns `409 AMBIGUOUS_CANDIDATE_ID` rather than an arbitrary resume. URLs expire in 900 seconds and use `s3:GetObject` only on the existing configured incoming-key scope.
- Screening-run detail was already protected: it resolves the run, takes its trusted tenant ID, then requires membership before responding. Existing isolation tests cover the denial case.
- API Gateway errors may use `message`; application handlers use `error` and optionally `code`. Clients must first use the HTTP status, then normalize either error field.

## 5. F1.2 blockers intentionally left unresolved

1. Authenticated application creation/ownership cannot be completed while the creation route is public and no verified Cognito claims are supplied by API Gateway. Do not release the candidate dashboard as a completed workflow yet.
2. Candidate feedback still uses application access-token semantics (or recruiter membership), not candidate Cognito ownership.
3. Existing legacy `candidate_id` is name-derived. The new ambiguity guard is compatible, but F1.3 should prefer `application_id` everywhere.
4. The frontend’s automatic tenant creation, token/session handling, public-token attachment and fabricated display values are explicitly F1.2/F1.3 work and were not changed here.

## 6. Tests and validation

| Command | Result |
|---|---|
| `pytest api/tests/test_candidate_endpoints.py api/tests/test_f1_1_api_contract_parity.py -q` | 11 passed |
| `pytest api/tests/test_auth_isolation.py api/tests/test_api_contracts_block6.py api/tests/test_candidate_endpoints.py api/tests/test_f1_1_api_contract_parity.py -q` | 61 passed |
| `python -c "import yaml; … yaml.safe_load('docs/openapi.yaml') …"` | Parsed successfully; 23 paths |
| `sam validate --lint` | Template reported valid. SAM then could not write its user-global telemetry metadata file due sandbox permission; no template error was reported. |
| broader `api/tests` collection | Blocked by pre-existing environment dependency: `ModuleNotFoundError: voyageai` when importing Phase 2 workers. No dependency was installed and no Voyage API was called. |

No dedicated OpenAPI 3.0 validator is installed in the current Python environment (`openapi-spec-validator` and `prance` are unavailable). The parity suite performs YAML duplicate-key detection and structural/OpenAPI-version checks, but a dedicated validator must be added to the development test environment before release readiness (F6).

## 7. Changed files and deployment readiness

| File | Reason |
|---|---|
| `api/handlers/application_handler.py` | Bounded/filter-safe public marketplace; public response allowlist; deterministic ambiguous legacy resume-ID denial; resume version response field. |
| `template.yaml` | Three missing API Gateway mappings and least-privilege scoped S3 read permission for existing presigned resume URLs. |
| `docs/openapi.yaml` | Missing operations and actual request/response/security contracts. |
| `docs/api-contract.md` | Corrected portal semantics, route inventory and error contract. |
| `api/tests/test_candidate_endpoints.py` | Updated public marketplace mock for bounded pagination and allowlist. |
| `api/tests/test_f1_1_api_contract_parity.py` | Versioned parity, duplicate-key, authorization and response-behavior coverage. |

Deployment prerequisites: review F1.2 ownership design; verify the configured frontend origin remains allowed by API CORS; use an authorized non-production smoke test for public listing, recruiter resume access, cross-tenant rejection, and run detail; then deploy all F1.1–F1.3 changes once under the planned controlled deployment. No MongoDB index is required for correctness; a status/search index can be evaluated later with real workload evidence. This SAM change creates no new AWS resources, but the new routes may add ordinary API Gateway/Lambda/S3-GET usage when eventually deployed.
