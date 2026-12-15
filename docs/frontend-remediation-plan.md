# Frontend remediation plan

**Basis:** findings in `docs/frontend-integration-audit.md`, dated 2026-12-12. This is a dependency-aware plan, not an implementation.

## Stage 0 — contain authorization defects (blocker)

| Finding | Work | Owner/scope | Complexity | Regression risk |
|---|---|---|---|---|
| SEC-001 | Move job resolution and `require_tenant_access` before disk and Mongo report retrieval; add cross-tenant/candidate-principal tests for both source branches. | Backend | Small | Medium |
| SEC-002 | Require ADMIN before `promote`/`confirm_reject`; decide/document whether `fix_rubric` remains MEMBER. Update OpenAPI/API contract and tests. | Backend | Small | Medium |
| Suspected fallback isolation | Test Mongo-error paths for review queue/action. Do not return global in-memory records before a scoped authorization outcome is known. | Backend | Small–Medium | Medium |

**Exit criteria:** a candidate and a recruiter in a different tenant cannot retrieve a local-file report; MEMBER cannot persist shortlist/reject; regression tests pass. Do not proceed to bulk upload before this stage.

## Stage 1 — correct lifecycle and stale-state presentation

| Finding | Work | Owner/scope | Complexity | Regression risk |
|---|---|---|---|---|
| DATA-001 | Separate rank-only (Phase 3) completion from rubric assessment (Phase 4) in candidate presentation/milestones. | Frontend | Small | Low |
| DATA-002 | Centralize application/job invalidation and use it after batch confirmation, queue action, archive, and reconciliation. | Frontend | Small | Low |
| CONTRACT-001 | Give `has_feedback` precise semantics or use neutral UI wording until a feedback response is successfully obtained. | Backend preferred + frontend | Small | Low |
| DOC-001 | Remove obsolete “pending F1.2 / 34 operations” text; retain actual route/auth behavior. | Docs | Small | None |

**Recommended tests:** Phase 3 complete/Phase 4 not-started candidate fixture; mutation invalidation assertions across the Applications, workspace, screening, and review keys; rejected-without-feedback fixture.

## Stage 2 — make candidate submission failure recoverable

| Finding | Work | Owner/scope | Complexity | Regression risk |
|---|---|---|---|---|
| WORKFLOW-001 | Define a safe upload-URL renewal protocol for an owned pending application, with server-side job/tenant/ownership validation and a bounded expiry. Alternatively, define a supported explicit restart policy. | Backend + frontend | Medium | Medium |

**Do not:** expose raw S3 keys, accept caller-supplied ownership, or silently create duplicate applications.  
**Recommended tests:** initial upload failure, retry within expiry, retry after expiry, duplicate click, candidate A attempting candidate B's renewal.

## Stage 3 — prepare for multi-tenant and high-volume use

| Finding | Work | Owner/scope | Complexity | Regression risk |
|---|---|---|---|---|
| MULTI-001 | Add explicit selected-tenant context, user-scoped persistence, membership selector, and tenant-aware query keys. | Frontend | Medium | Medium |
| PERF-001 | Add authoritative job/tenant aggregate reads for dashboard metrics; keep application tables paginated. | Backend + frontend | Medium | Medium |
| Bundle warning | Measure route-level code splitting; split only demonstrated heavy route/module boundaries. | Frontend | Medium | Low |
| Review queue scale | Add server pagination/total semantics before queues can contain hundreds of records; avoid client-only all-record filtering. | Backend + frontend | Medium | Medium |

**Synthetic validation:** 101, 500, and 1,000 application records; no per-candidate report/resume request from list pages; tenant-switch cache isolation; background/inactive-tab polling behavior.

## Stage 4 — targeted usability/maintainability follow-up

| Finding/opportunity | Work | Scope | Complexity |
|---|---|---|---|
| UI-001 | Remove the duplicate candidate password label while preserving the reset link and accessible name. | Frontend | Small |
| Heterogeneous candidate report shape | Normalize explanation/report payload or introduce a discriminated TypeScript response type. | Backend + frontend | Medium |
| Large page components/status duplication | Extract only shared status/invalidation utilities with tests; avoid a broad redesign. | Frontend | Medium |
| Missing interaction tests | Add route-level mocked tests for login redirect, role action visibility, candidate ownership, upload failure, batch confirmation, and reconciliation. | Frontend | Medium |

## Explicit non-work items

- Do not change Top N, screening, reconciliation, rubric policy, feedback publication policy, or candidate decisions as part of these stages.
- Do not create AWS resources, run paid providers, perform a SAM deployment, or modify production data while validating the work.
- Do not treat hidden UI actions as authorization. Server-side authorization is the prerequisite for Stage 0.

## Recommended order

1. Stage 0 security fixes and backend tests.
2. Stage 1 frontend correctness fixes and test coverage.
3. Stage 2 upload recovery contract.
4. Stage 3 only before bulk resume upload/large screening trials.
5. Stage 4 opportunistically after the above are stable.
