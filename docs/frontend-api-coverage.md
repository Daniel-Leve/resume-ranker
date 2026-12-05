# Frontend API coverage audit (F0)

Audit date: 2026-12-04. Sources of truth were `api/handlers/application_handler.py`, `template.yaml`, `docs/openapi.yaml`, `docs/api-contract.md`, and the current frontend client. “Deployed” means a read-only request to the configured `/dev` stage when it could be checked, not a deployment assertion.

## Verification summary

| Evidence | Result |
|---|---|
| Frontend configured base URL | `https://vxbiq8rt27.execute-api.ap-south-1.amazonaws.com/dev` |
| `GET /jobs` at that stage | **403** `Missing Authentication Token` |
| `GET /candidate/applications` at that stage | **403** `Missing Authentication Token` |
| `GET /jobs/not-a-real-job` | **404** `{"error":"Job not found."}`; public job-detail route is deployed |
| Deployed Cognito client | Allows `USER_PASSWORD_AUTH`, `USER_SRP_AUTH`, and refresh-token auth |
| Browser automation | Not available in this audit environment; findings below are static inspection plus the read-only HTTP checks above. |

The two local routes above were added to the handler but have no corresponding API Gateway events in `template.yaml`; they are also not in OpenAPI or the API contract. They therefore cannot be consumed at the configured stage until infrastructure is changed and deployed. No live changes were made.

## Contract key

Auth is a Cognito JWT. `MEMBER`/`ADMIN` are Mongo tenant memberships checked server-side. Successful bodies below are the handler's actual top-level shape (nested job, application, rubric, run, report and review objects retain stored/model fields). Error bodies generally use `{"error":"…"}`; unauthenticated API Gateway failures may use `{"message":"Unauthorized"}` or `{"message":"Missing Authentication Token"}`.

## Implemented REST operations

| Operation | Auth / ownership | Request | Successful body | Local / docs / deployed | Frontend consumer and state |
|---|---|---|---|---|---|
| `POST /tenants` | JWT | `{name}` | `201 {tenant_id,name,role:"ADMIN"}` | handler + template; omitted OpenAPI | hidden side effect of `getRecruiterTenantId`; **unsafe auto-provisioning** |
| `GET /me` | JWT | — | `{user_sub,email,username,tenants:[{tenant_id,role,…}]}` | all sources; unverified live | profile/team and tenant resolution |
| `POST /tenants/{tid}/jobs` | ADMIN tenant | title, description, optional shortlist count | `201` job object | all sources; unverified live | New Job; contract aligned |
| `GET /tenants/{tid}/jobs` | MEMBER tenant | — | `{jobs:[job]}` | all sources | Jobs list, recruiter dashboard |
| `GET /tenants/{tid}/jobs/{jid}` | MEMBER tenant | — | job object | template + handler; not OpenAPI | pipeline; implementation exists but documentation gap |
| `PATCH /jobs/{jid}` | ADMIN owner | editable title/description/status/shortlist | updated job | handler + template; API docs incomplete | no visible edit workflow; client unused |
| `DELETE /jobs/{jid}` | ADMIN owner | — | archive confirmation | all sources | Jobs archive action |
| `GET /jobs/{jid}/applications` | MEMBER owner | `limit`, `skip`, `status` | `{applications,total,limit,skip}` | all sources | pipeline; maps fields locally |
| `GET /jobs/{jid}/applications/{aid}` | MEMBER owner | — | application incl. resume history | all sources | no frontend consumer |
| `DELETE /jobs/{jid}/applications/{aid}` | MEMBER owner | — | archive confirmation | all sources | no frontend consumer |
| `POST /jobs/{jid}/screening` | ADMIN owner | optional `shortlist_count` | `202 {screening_run_id,status,…}` | all sources | Pipeline Run Screening |
| `GET /jobs/{jid}/screening-results` | MEMBER owner | — | latest screening-run document | all sources | no frontend consumer |
| `GET /screening-runs/{rid}` | MEMBER owning run | — | run document | handler/docs; no template event | unused and unavailable unless deployed |
| `GET/POST /tenants/{tid}/members` | MEMBER / ADMIN | POST `{user_sub,role}` | GET `{tenant_id,members}`; POST membership | all sources | Team settings; exposes raw subject entry |
| `DELETE /tenants/{tid}/members/{sub}` | ADMIN tenant | — | revocation confirmation | all sources | Team settings |
| `POST/GET /jobs/{jid}/rubric` | ADMIN / MEMBER owner | POST none | rubric model | all sources | Rubric studio |
| `POST /jobs/{jid}/rubric/approve` | ADMIN owner | optional rubric adjustment | approved rubric | all sources | Rubric studio |
| `GET /jobs/{jid}/screening-status` | MEMBER owner | — | `{job_id,status,phase3_status,phase4_status,eligible_candidate_count,final_shortlisted_candidates_count,…}` | all sources | Pipeline |
| `GET /jobs/{jid}/candidates/{cid}/report` | MEMBER owner | — | explanation or HR report | all sources | Candidate deep dive |
| `GET /jobs/{jid}/review-queue` | MEMBER owner | — | `{items,count}` | all sources | Review queue |
| `POST /jobs/{jid}/review-queue/{cid}/action` | ADMIN owner | `{action: promote|confirm_reject|fix_rubric,notes?}` | resolved review item | all sources | Review queue |
| `GET /jobs/{jid}` | Public | — | `{job_id,title,description,status,created_at}` | all sources; **deployed** | Job detail/apply prefetch; aligned |
| `POST /jobs/{jid}/applications` | Public (not candidate-owned) | `{candidate_name}`; client also sends unused email | `201 {application_id,candidate_access_token,upload_url,s3_key,expires_in_seconds,…}` | all sources | Apply; successful S3 PUT is direct to presigned URL |
| `GET /jobs/{jid}/applications/{aid}/status` | Public opaque ID | — | application status/phases | all sources | Track; no ownership proof beyond opaque ID |
| `GET /jobs/{jid}/applications/{aid}/feedback` | applicant access token or recruiter JWT | token query/header | candidate-safe feedback or pending/conflict | handler/OpenAPI/template | Feedback page; JWT alone does not satisfy candidate token rule |
| `GET /jobs` | Public | optional `q`/`search` | `{jobs:[public enriched job],total}` | handler only; **not deployed** | Marketplace; confirmed failure |
| `GET /candidate/applications` | Cognito JWT, `candidate_user_sub` match | — | `{applications,total}` | handler only; **not deployed** | Candidate dashboard; confirmed failure |
| `GET /jobs/{jid}/candidates/{cid}/resume-url` | MEMBER owner | — | `{job_id,candidate_id,application_id,download_url,expires_in_seconds}` | handler only; **not deployed** | Candidate deep dive; will fail at current stage |

## Integration observations

- The frontend maps applications with fabricated display fallbacks: an unscored candidate can become score `0`, a decision-based candidate score `90`, and array order becomes rank. These are not backend screening results and must never be labeled as actual scores/ranks.
- `apiFetch(..., "public")` attaches a candidate/recruiter JWT when one exists. Public routes should make unauthenticated requests unless a contract explicitly calls for a token.
- Candidate signup/login is direct Cognito HTTP rather than Amplify. The deployed client permits its selected `USER_PASSWORD_AUTH` flow. The UI does not refresh tokens and uses unverified JWT parsing only for client display/expiry; API Gateway remains the security boundary.
- Local candidate applications rely on `candidate_user_sub`, but the public application creation handler does not populate it from a JWT. Even after route deployment, the candidate dashboard cannot reliably discover applications made through the current public submission flow. This is a real ownership-contract gap, not a UI parsing issue.
- `getRecruiterTenantId` creates “My Workspace” after a failed/no-membership `/me`. A page load must not silently create an organization; onboarding must be an explicit, authorized action.

## Backend data currently under-presented

Recruiter APIs expose or return: memberships, job lifecycle, pagination, applicant/resume-version data, screening run/status, rubric state/criteria, report evidence/explanations, review flags/actions, and secure temporary resume downloads. Candidate-safe APIs expose a public job description, application upload/state and authorized feedback. The recruiter dashboard currently aggregates basic client-side job data only; it does not meaningfully present run history, operational progress, rubric state, retrieval/rerank evidence, or review workflow. Candidate-facing views must not expose reports, scores, tenant operations, or resume URLs.
