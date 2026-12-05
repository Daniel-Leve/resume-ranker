# F1 final validation — pre-deployment readiness

Validation completed locally on 2026-12-04. No `sam deploy`, live AWS modification, production migration, or live Textract, Voyage, Groq, Lambda, S3, Cognito or MongoDB request was made.

## Recommendation: NO-GO

The source, security suite, frontend build, route parity, duplicate-YAML checks, and dedicated OpenAPI validation pass. However, `sam build --cached` fails while resolving the existing pinned requirements because the environment cannot reach the Python package index (`PythonPipBuilder:ResolveDependencies` cannot satisfy `aiohappyeyeballs==2.7.1`). A successful clean SAM build is required before deployment approval.

## Combined F1 change set

- **F1.1:** synchronized Python router, SAM events and OpenAPI; public marketplace, candidate-listing and resume URL mappings; bounded public jobs and scoped resume GET permission.
- **F1.2:** Cognito-derived candidate ownership; candidate-owned application/status/feedback routes; explicit recruiter onboarding; no automatic tenant creation; refresh-token session handling.
- **F1.3:** typed frontend contracts; real application wrapper and screening-result use; removal of fabricated scores, ranks, locations and error-as-zero metrics.
- **Validation safety:** `test_groq_local.py` is now an explicit manual script instead of a test-collection side effect. It no longer calls Groq or prints a credential during `pytest`.

## Actual validation results

| Command | Result |
|---|---|
| `.venv\\Scripts\\python.exe -m pytest -q --basetemp D:\\ResumeProjCodex\\tmp\\pytest-final-all` | **265 passed** in 3.93s; mocked suite only. |
| `npm test -- --run` | **10 passed**. |
| `npm run lint` | passed (`tsc -b`). |
| `npm run build` | passed (TypeScript + Vite). |
| OpenAPI validator using installed `openapi-spec-validator 0.9.0` | passed after fixing one invalid unquoted response description. |
| strict YAML parser / duplicate-key parity suite | passed through F1 parity tests; template/OpenAPI parse passed. |
| router/SAM/OpenAPI parity | 34 operations, verified by `api/tests/test_f1_1_api_contract_parity.py` and updated end-to-end parity tests. |
| `sam validate --lint` | template valid; SAM then warns/errors writing user-global metadata due local permission. |
| `sam build --cached` | **failed**: cannot resolve pinned `aiohappyeyeballs==2.7.1` without package-index access. |

The existing `.venv` already contains `voyageai==0.5.0` and `openapi-spec-validator==0.9.0`; no dependency upgrade was performed. An attempted package-index install did not change the environment and failed due DNS/network isolation.

## Security review

- Candidate post-confirmation creates no tenant or membership. `POST /tenants` rejects candidate-only identities unless they are already trusted recruiters; explicit `/recruiter/onboarding/tenant` is the sole first-tenant action.
- New candidate submissions receive `candidate_user_sub` only from API Gateway verified Cognito claims; a body field cannot override it.
- Candidate-owned list/detail/feedback queries scope records by that subject. Legacy status/feedback use an application-specific hashed token; ID knowledge alone is insufficient.
- Public jobs are explicit allowlists. Resume URLs require owning-tenant membership, bounded application association, and expire after 900 seconds. Ambiguous legacy candidate IDs return `409`.
- Screening results, reports, rubrics and review queues retain tenant-member authorization. Phase 1–4 worker behavior was not changed.

## Infrastructure and cost review

| Area | Change / finding | Cost or deployment impact |
|---|---|---|
| API Gateway | Seven F1 routes added: public marketplace, resume URL, candidate listing/submission/detail/feedback, recruiter onboarding. | Reuses existing API; ordinary request/Lambda usage only after deployment. |
| Cognito | No pool/client/template configuration changes. | No new Cognito resource. |
| IAM | Existing API Lambda gets scoped `s3:GetObject` alongside `PutObject` on existing `incoming/*` prefix for presigned resume reads. | No new resource; resume views create normal S3 GET usage. |
| Lambda/SQS/Secrets | No new functions, queues, secrets, runtime, memory or timeout changes. | No new recurring infrastructure. |
| MongoDB | No index/migration required for correctness. Candidate ownership uses existing field. | No production migration run. Consider indexes only after workload measurement. |
| CloudFormation replacement | None identified from the template diff. | Review change set before actual deployment. |

## Required manual prerequisites

1. Make the exact pinned requirements available to SAM in a controlled build environment: approved package-index access, an internal artifact/cache, or pre-populated SAM dependency cache. Do not loosen pins merely to pass the build.
2. Rerun `sam build --cached` successfully, then `sam validate --lint` in an environment allowed to write SAM metadata or with that metadata path configured writable.
3. Review the CloudFormation change set before deploying; confirm CORS production origin and no unintended resource replacement.
4. Use synthetic accounts and records for smoke tests. Do not run a production data migration; legacy applications remain token-based until a future verified claim process is designed.

## Post-deployment smoke-test plan

Use one existing/open synthetic job and at most one synthetic PDF. Do not trigger screening unless an existing test screening result cannot be reused.

1. Public: `GET /jobs` returns only OPEN allowlisted fields; job detail returns no tenant/internal fields.
2. Cognito: candidate registration/login and recruiter login; candidate has no tenant membership until explicit recruiter onboarding.
3. Candidate ownership: submit via protected candidate route; list/detail shows only the submitter’s application; second candidate receives 404 for detail/feedback.
4. Legacy compatibility: correct `X-Application-Token` allows status; missing/wrong token returns 401/403.
5. Tenant isolation: recruiter in tenant A cannot fetch tenant B jobs, application, report, run or resume URL.
6. Resume: authorized recruiter receives an expiring URL; no key is returned publicly.
7. Screening: retrieve an existing screening run/results only; verify Phase 2/3/4 states are independent and no new run is started unless explicitly approved.
8. Candidate feedback: owned candidate sees pending `409` or sanitized final feedback; no rank/score/report fields appear.

## Rollback considerations

- The changes are additive routes plus a stricter legacy status-token requirement. Roll back by deploying the previously approved SAM/template and application artifact together; do not selectively remove a route while leaving its frontend caller active.
- Preserve MongoDB application records. No schema migration is required or reversible.
- If the protected candidate workflow is rolled back, retain legacy application-token handling for existing public applications and communicate the temporary limitation rather than weakening ownership checks.

## Remaining blockers

1. **Critical:** clean `sam build` has not passed because dependencies cannot be resolved from the isolated environment.
2. SAM user-global metadata write permission is unavailable locally (template validation itself succeeds).
3. Deployment smoke tests and CloudFormation change-set review are pending explicit deployment approval.
