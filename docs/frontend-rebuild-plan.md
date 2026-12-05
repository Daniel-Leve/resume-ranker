# Frontend rebuild plan (F0)

## Architecture decision

Keep React 19, TypeScript, Vite, React Router, TanStack Query and the existing lightweight UI primitives. Rebuild selected feature compositions and API boundaries rather than replacing the stack. Reuse the API fetch foundation after it is made contract-driven, loading/error primitives, route shell concept, and existing query/mutation patterns. Do not retain fake score/rank fallbacks, implicit tenant creation, raw-ID team administration, or the current mixed dark/light workspace styling.

### Information architecture

- **Recruiter:** dark navy sidebar, light workspace; Overview; Jobs; a Job Workspace with Overview, Applications, Rubric, Screening Results and Review Queue; candidate detail with resume/report split pane; Organization & team.
- **Candidate:** public marketplace; detail; Cognito registration/login; authenticated application submission; My Applications; safe tracking and feedback.
- All principal separation remains server enforced. A frontend route guard is never an authorization mechanism.

## Incremental blocks

| Block | Scope / dependencies | Deliverables | Acceptance criteria |
|---|---|---|---|
| **F1 — contracts and identity** | Resolve P0 deployment/contract decisions first. Reconcile template, handler, OpenAPI and API client; make application ownership real; explicit tenant onboarding; refresh/session handling; remove public-token attachment. | Versioned API coverage tests, typed DTOs, safe auth/tenant hooks, documented deployment changes. | Marketplace and candidate dashboard succeed with real authorized data; no auto tenant creation; public calls are anonymous; cross-tenant/cross-candidate attempts fail. |
| **F2 — design system** | F1 type boundaries available. | Light recruiter shell/dark navy sidebar, candidate shell, tokens, tables/forms/dialogs, responsive layout and accessibility foundation. | No dark-on-dark text, consistent widths/states/focus/keyboard behavior at desktop and mobile. |
| **F3 — recruiter core** | F1 contracts plus F2 shell. | Overview, jobs CRUD/archive, job workspace overview/applications, rubric studio. | All visible metrics come from defined data; no fake values; ADMIN/MEMBER actions reflect API permissions. |
| **F4 — screening and review** | Stable run/result/report/resume contracts. | Progress/run history, ranking/evidence/explainability, candidate split view, review queue and decisions. | Polling/history accurately represent real states; protected resume URL opens safely; reports never cross tenants. |
| **F5 — candidate journey** | Candidate-owned submission/listing/status/feedback contract deployed. | Marketplace, auth, application/PDF upload, My Applications, tracking and feedback. | A candidate sees only their records; upload errors/retry and feedback access are clear; no token is leaked into permanent URLs. |
| **F6 — quality/release** | F1–F5. | API mocks based on actual schemas only, browser tests, responsive/accessibility checks, deployment-readiness runbook. | Tests cover success/error/loading/permission paths, browser console/network clean for supported flows, no placeholders or unverified claim text. |

## Sequencing and safeguards

F1 must finish before visual work tries to hide the two confirmed missing routes. F2 can start once typed contracts are agreed. F3 and F5 can then proceed independently; F4 depends on F3's job workspace and real screening contracts. F6 validates each completed slice rather than being deferred as a single end-stage exercise.

No later block should deploy blindly: run backend contract tests, frontend unit/type tests, and an authorized non-production browser pass. Use synthetic test records only and preserve the current backend security model.
