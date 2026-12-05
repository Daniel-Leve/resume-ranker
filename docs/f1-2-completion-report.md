# F1.2 completion report — Cognito, candidate ownership and tenant security

Completed locally on 2026-12-04. No SAM deployment, live Cognito modification, AWS resource creation, database migration, or live AWS/Groq/Voyage/Textract/S3/MongoDB call was made.

## Existing architecture and confirmed gaps

One Cognito User Pool and SPA App Client serve both portals. API Gateway validates protected-route JWTs and the handler reads only its verified claims. Before F1.2, recruiter/candidate labels were browser-local, `POST /tenants` was callable by any authenticated identity, public submissions could not reliably receive authorizer claims, candidate listing had no reliable ownership record, sessions did not refresh, and public requests attached private tokens.

Separate login pages were never a security boundary. Recruiter access is now defined solely by trusted Mongo `tenant_memberships`; candidate ownership is defined by stored `candidate_user_sub` derived from an API-Gateway-verified JWT. A single Cognito identity may legitimately be both a candidate and recruiter, but it receives recruiter access only through a membership created in an explicitly created tenant.

## Final principal and onboarding design

- Post-confirmation inserts a user profile with `principal_types: ["CANDIDATE"]`; it creates neither tenant nor membership.
- `POST /tenants` now rejects a candidate-only identity unless it is already a trusted recruiter (existing membership or `RECRUITER` principal type), returning `403 RECRUITER_ONBOARDING_REQUIRED`.
- `POST /recruiter/onboarding/tenant` is the explicit action for a signed-in identity to create its first tenant and ADMIN membership. It adds the server-owned recruiter principal record; it does not grant access to any other tenant.
- Frontend login calls `/me`. An identity with no membership is sent to the explicit onboarding page, not silently provisioned during dashboard/tenant lookup.
- `getRecruiterTenantId` no longer performs `POST /tenants`; it reports the absence of a membership.

## Candidate ownership and legacy compatibility

New protected routes:

| Method | Path | Rule |
|---|---|---|
| POST | `/candidate/jobs/{job_id}/applications` | Creates the existing application/S3 upload shape, but stores `candidate_user_sub` from verified JWT claims. Request body cannot override it. |
| GET | `/candidate/applications` | Subject-scoped, bounded `limit`/`skip` candidate-safe listing. |
| GET | `/candidate/applications/{application_id}` | Candidate-safe status only when stored ownership equals verified subject. |
| GET | `/candidate/applications/{application_id}/feedback` | Candidate-safe feedback only when ownership equals verified subject; preserves `409 DECISION_PENDING`. |

New authenticated submissions can target jobs in any tenant without gaining membership in those tenants. Legacy public creation remains supported but produces an unowned application. Legacy status/feedback require a hash-verified, application-specific token; status now accepts the preferred `X-Application-Token` header rather than treating knowledge of an ID as ownership. Legacy applications are never auto-associated by name or email. A later recovery flow may claim an application only after proof of its existing token; no migration was run.

Candidate-safe responses are explicit allowlists: status/phase fields, decision, timestamps, job display data and feedback availability. They exclude HR reports, scores, ranks, reviewer notes, rubric content, tenant IDs and S3 keys.

## Session and frontend changes

- The centralized Cognito service now refreshes expired ID/access tokens using the existing `REFRESH_TOKEN_AUTH` flow, clears invalid sessions on refresh failure, and continues using the ID token accepted by the existing Cognito API Gateway authorizer.
- Protected API requests await a valid portal token. Public marketplace/detail requests attach no private Authorization header; presigned S3 upload requests remain direct and token-free.
- Auth restoration refreshes where possible. Login/logout clears the TanStack Query cache to prevent account-specific results being shown after account changes.
- Candidate feedback is now behind the candidate route guard and uses candidate-owned feedback access; it no longer asks an owned candidate to paste a token.

## Route parity, documentation and validation

Router, SAM events and OpenAPI now contain **34 operations**: the 30 F1.1 routes plus explicit recruiter onboarding and three candidate-owned application routes. `GET /screening-runs/{screening_run_id}` remains correctly present in all three.

Updated files include `template.yaml`, `api/handlers/application_handler.py`, `api/workers/post_confirmation.py`, `docs/openapi.yaml`, `docs/api-contract.md`, frontend Cognito/API/auth/route files, and focused tests. The existing Phase 1–4 pipeline/data relationships were not changed.

| Command | Actual result |
|---|---|
| `pytest api/tests/test_f1_1_api_contract_parity.py api/tests/test_f1_2_candidate_ownership.py api/tests/test_auth_isolation.py api/tests/test_api_contracts_block6.py api/tests/test_candidate_endpoints.py -q` | 66 passed |
| `npm test -- --run` | 10 passed |
| `npm run build` | passed |
| `sam validate --lint` | template reported valid; SAM then could not write its user-global metadata file due local permission restriction |
| OpenAPI parse/parity test | covered by focused parity suite; valid YAML and no duplicate mapping-key loader failures |

`openapi-spec-validator`/`prance` remain unavailable in this environment, so a dedicated OpenAPI validator could not be executed. The full backend suite still cannot collect Phase 2/worker tests because the existing local Python environment lacks `voyageai`; no package was installed and no external service was called.

## Deployment prerequisites and costs

Review F1.1–F1.3 together before one controlled deployment. The changed API events reuse the existing API Gateway, Lambda, Cognito pool/client, S3 bucket and MongoDB collections. No new resource, secret, index or recurring service was introduced. When deployed, the additional API routes will incur normal existing API Gateway/Lambda request usage and authenticated submission continues to create the same existing presigned S3 uploads/Phase 1 work; this is the only usage-cost implication. Verify CORS for the real frontend origin and smoke-test with synthetic accounts: candidate A/B isolation, legacy token denial, recruiter cross-tenant denial, onboarding, refresh and logout cache clearing.
