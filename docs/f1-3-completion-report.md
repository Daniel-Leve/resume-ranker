# F1.3 completion report — data integration and functional correctness

Completed locally on 2026-12-04. No deployment, AWS resource modification, migration, or live AWS/Groq/Voyage/Textract/MongoDB call was made.

## Confirmed and repaired defects

- Recruiter application mapping fabricated a score of `0`/`90` and rank from list position. It now returns the actual paginated application wrapper unchanged.
- Pipeline rankings now come only from `GET /jobs/{job_id}/screening-results`, joined by `application_id`. Missing values display as **Not ranked**/**Not evaluated**; numeric zero remains numeric zero.
- Screening lifecycle uses actual `screening_run_status` and stops polling outside `QUEUED`/`RUNNING*` values.
- Candidate dashboard query keys include candidate identity and metrics use an unavailable em dash while loading/error, rather than misleading zeroes.
- Public marketplace requests use public allowlisted job data; unsupported fallback locations were removed.
- API error parsing now handles application `error` and API Gateway `message` responses without treating a failed request as an empty success.

## Typed architecture and integrations

`frontend/src/types/index.ts` defines jobs, memberships, application/resume versions, rubrics, screening runs/candidates/explanations, reports, review items and candidate feedback. `frontend/src/lib/api/index.ts` uses those contracts for marketplace, candidate applications, recruiter applications, screening status/results/run details, resume access, rubric/review/team APIs and session-aware requests. `docs/frontend-data-mapping.md` records sources, screens, transformations, unavailable states and authorization boundaries.

The integration preserves Phase 1–4 semantics: ingestion, indexing, ranking, Phase 4 assessment, human review and recruiter decision are independent states. No UI creates evidence, score, rank, assessment or decision values.

## Remaining backend gaps

No API provides tenant-wide dashboard aggregation, paginated screening-run history, explicit Phase 4 execution/progress, general recruiter decisions outside review queue, or secure team invitations. These are documented rather than emulated with fan-out requests or synthetic values.

## Validation

| Command | Result |
|---|---|
| `npm run build` | passed (TypeScript + Vite) |
| `npm test -- --run` | 10 passed |
| F1.2 focused backend suite | 66 passed (previous local result retained) |
| full backend suite | remains blocked at collection by missing local `voyageai`; no package/service call was made |
| dedicated OpenAPI validator | unavailable locally; parity/YAML validation from F1.1/F1.2 remains in place |

## Files changed

- `frontend/src/types/index.ts`: contract-aligned domain types.
- `frontend/src/lib/api/index.ts`: typed wrappers, real screening endpoints, removed fabricated application mapping.
- `frontend/src/features/screening/CandidatePipelinePage.tsx`: real result association/unavailable ranking states.
- `frontend/src/features/candidate-dashboard/CandidateDashboardPage.tsx`: identity-isolated cache key and non-misleading metric states.
- marketplace/review components and API tests: removal of unsupported data assumptions and type-safe rendering.

Combined F1 deployment prerequisites remain unchanged: add the missing local validation dependencies in the established environment, run full regressions with mocks, validate OpenAPI with a dedicated validator, review all F1 changes together, then authorize one controlled deployment. New API usage is not introduced in this block; no cost-bearing resource was provisioned.
