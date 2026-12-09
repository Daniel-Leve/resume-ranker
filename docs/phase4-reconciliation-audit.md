# Phase 4 decision-reconciliation audit

## Confirmed cause

The previous reconciler used Phase 3 membership as a mandatory-review trigger.
In `phase4/reconciler.py`, an applicant inside the reranked shortlist with any
must-have that was not fully met entered the `high_similarity_weak_evidence`
branch and was returned as `HUMAN_REVIEW`. The orchestrator then represented
that result as `UNDECIDED`; the screening worker persisted it as
`NEEDS_REVIEW`.

For the Cloud engineer diagnostic job, the requested shortlist was five while
there were four applicants. The worker constructs its Phase 3 subset by taking
the first `shortlisted_count` reranked candidates. Therefore all four
applicants were inside that subset. Any complete assessment with an unmet
must-have could not reach the automatic rejection path merely because the
target capacity was greater than the applicant pool.

This was a policy defect. A valid `not_evidenced` result means the resume does
not contain direct evidence; it is not an extraction failure or a claim that
the applicant definitely lacks the skill. It is nevertheless a valid rubric
finding that can support a recruiter-facing rejection recommendation when the
assessment is complete and reliable.

The code did already distinguish quote verification failure from a normal
`not_evidenced` result. Verification failures add `unverified_quote` flags and
remain manual-review cases. The defect was using top-N membership to turn all
other missing must-have findings into manual review.

## Diagnostic candidates

The supplied results establish that candidates 2 and 4 had one or more unmet
mandatory criteria and were within the top-five subset. Under the old branch,
that alone was sufficient to produce `NEEDS_REVIEW`. Candidate 1 had all
must-haves met and therefore followed the clear shortlist branch.

The supplied summary does not include candidate 3's criterion statuses,
confidence values, parse quality, or verification flags, so this local audit
does not claim a candidate-specific cause beyond the old top-N rule. After
deployment, its persisted reconciliation reason will identify whether it has
ambiguous mandatory evidence, a quality issue, or another documented exception.

## Repair

`phase4/reconciler.py` now keeps semantic ranking and rubric assessment
separate and uses no score threshold, rank threshold, or shortlist-capacity
threshold for recommendations.

| Reliable assessment result | Recommendation |
| --- | --- |
| All must-haves are verified as met and the applicant is in the reranked subset | `RECOMMENDED_SHORTLIST` |
| One or more must-haves are validly `not_evidenced` | `RECOMMENDED_REJECT` |
| A must-have is only `partial` | `NEEDS_REVIEW` |
| Poor parsing, low confidence, unverified quote, incomplete criterion coverage, or no must-have policy | `NEEDS_REVIEW` |
| All must-haves met but absent from the reranked subset | `NEEDS_REVIEW` for possible false negative |

The rubric-derived weighted score remains visible for explanation only. It is
not a probability and does not drive a hard-coded pass/fail threshold.

The orchestrator now generates a recruiter-only HR report for clear rejections
as well as clear shortlists. It retains the reconciliation outcome and a
specific reason. Manual-review queue items persist both a reason and structured
flags. Clear recommendations remain recommendations; final recruiter decisions
still require the existing authorized confirmation workflow.

## Existing-assessment recovery

`POST /jobs/{job_id}/screening-runs/{screening_run_id}/reconcile` is an
ADMIN-only, selected-application recovery action. It reuses only the verified
evaluation stored on a tenant-scoped `NEEDS_REVIEW` queue item and checks:

- completed Phase 4 status and matching screening run;
- current approved rubric version;
- current resume version;
- tenant/job ownership;
- absence of an existing final recruiter decision.

It does not extract, index, embed, rerank, call Groq, or overwrite final
decisions. An assessment that remains ambiguous stays in the review queue with
its refreshed persisted reason. A clear recovered recommendation changes the
queue item to `RECONCILED` while preserving the record and its payload.

Historical clear recommendations without a stored review-queue evaluation are
intentionally not re-reconciled automatically. The older cache format is not
sufficiently application-bound for this operation, so using it would weaken
provenance guarantees.

## Frontend mapping corrections

The pipeline now uses the persisted Phase 4 HR-report strengths and gaps before
falling back to Phase 3 explanation gaps. It no longer shows “No evidence
extracted yet” simply because the Phase 3 explanation lacks Phase 4 evidence.

The Deep Dive renders actual rubric statuses:

- `met` → **Met**
- `partial` → **Partially supported**
- `not_evidenced` → **Insufficient evidence**

It no longer fabricates 5/3/1 criterion scores or displays “Not provided” for
a criterion that has a real status. Semantic rank/relevance, rubric score, AI
recommendation reason, and recruiter decision remain separate values.

## Contract and infrastructure

The router, SAM template, and OpenAPI specification now contain 37 operations
across 30 paths. The new recovery route is Cognito-protected in SAM and checks
ADMIN tenant membership in the handler. No new AWS resource, IAM permission,
queue, model provider, or database migration is required. Deployment is not
part of this change.

## Validation

All validation used mocked or synthetic data; no live AWS, Groq, Voyage,
Textract, MongoDB, or production records were accessed or modified.

- `python -m pytest -q` — **270 passed**.
- Focused reconciliation, worker, API recovery, and route-parity tests — **51 passed**.
- `openapi_spec_validator` validation — passed.
- Strict duplicate YAML-key validation for `docs/openapi.yaml` and `template.yaml` — passed.
- `sam validate --lint` — passed.
- Frontend `npm run lint`, `npm test -- --run`, and `npm run build` — passed earlier in this local repair: **12 tests passed** and production build completed.

## Deployment note

The repair is ready for normal review and a controlled deployment. Existing
historical review candidates are unchanged until an authorized ADMIN explicitly
selects them for the recovery endpoint after deployment. No deployment was
executed during this audit.
