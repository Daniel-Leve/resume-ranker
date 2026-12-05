# Frontend data mapping (F1.3)

All mappings below are based on handler return values, not browser fallbacks. Absence remains absence; no decision is converted to a score, rank, or probability.

| API / field | TypeScript model | Consumer | Transform / unavailable state | Visibility |
|---|---|---|---|---|
| `GET /me` `user_sub`, `tenants[]` | `UserProfile`, `TenantMembership` | auth/onboarding, recruiter tenant selection | membership is authoritative; no membership triggers explicit onboarding | authenticated identity |
| `GET /jobs` `jobs,total,limit,skip` | `PublicJob` | marketplace | only allowlisted OPEN-job fields; missing location → “Location not provided” | public |
| `GET /candidate/applications` `applications,total,limit,skip` | `CandidateApplicationList` | candidate dashboard | processing/decision fields remain separate | verified application owner |
| `GET /candidate/applications/{id}` | `CandidateApplication` | candidate tracking | no result → 404/not found; never query another owner | verified owner |
| `GET /candidate/applications/{id}/feedback` | `CandidateFeedback` | candidate feedback | 409 → decision pending; no recruiter metrics are exposed | verified owner |
| `GET /jobs/{job}/applications` | `ApplicationList` | recruiter pipeline | preserves application status/version fields; no score/rank mapping | tenant MEMBER |
| `GET /jobs/{job}/applications/{app}` | `CandidateApplication` plus resume fields | recruiter detail/data layer | use application ID, never candidate name | tenant MEMBER |
| `GET /jobs/{job}/candidates/{id}/resume-url` | temporary URL response | resume action | URL is fetched on demand and not persisted | tenant MEMBER |
| `GET /jobs/{job}/screening-results`, `GET /screening-runs/{id}` | `ScreeningRun`, `ScreeningCandidate` | pipeline/F4 foundation | candidates associate by `application_id`; absent rerank fields → Not ranked/Not evaluated | tenant MEMBER |
| Phase 2 `hybrid_score`, lexical/vector rank, chunks | `ScreeningCandidate.phase2` | future F4 evidence | raw values only; no percentage/probability conversion | tenant MEMBER |
| Phase 3 rerank score/rank/change | `ScreeningCandidate` | pipeline/F4 | rendered only when supplied | tenant MEMBER |
| Phase 4 explanation/evidence/alignment | `RankingExplanation` | F4 foundation | unavailable when phase 4 is not complete | tenant MEMBER |
| rubric/report/review APIs | `Rubric`, `CandidateReport`, `ReviewQueueItem` | existing recruiter features/F4 | report, rubric assessment, review and final decision are distinct | tenant MEMBER/ADMIN by operation |

## Identifier rules

Use `application_id` for application-to-screening association when the run supplies it. `candidate_id` is not a display-name substitute and legacy candidate IDs may be ambiguous. Resume access handles `AMBIGUOUS_CANDIDATE_ID` by surfacing an error, never selecting a record. Presigned URLs are transient and must not be saved to storage, query keys, logs, or UI state beyond the action that opens them.

## Polling and gaps

Candidate dashboard polling is status-oriented and screening status polls only while backend run status is `QUEUED` or `RUNNING*`. Existing APIs do not provide paginated run history, a standalone Phase 4 trigger/progress contract, tenant-wide dashboard aggregates, general recruiter decisions, or team invitations. These remain future backend contracts; the frontend must show unavailable states rather than synthesize metrics.
