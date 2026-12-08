# Phase 4 Workflow Integration Report

## Scope and safety

This change is local only. It does not deploy SAM, invoke Groq, Voyage, Textract,
SQS, or MongoDB, alter a secret, or change a live record.

## Confirmed cause

The `ScreeningWorker` source already had a Phase 4 branch, but the optimized
function-specific packaging manifest copied only `api`, `phase2`, and `phase3`.
It omitted the complete `phase4` package plus the Groq and RapidFuzz runtime
dependencies. Therefore Phase 4 could not run in the packaged worker. In
addition, there was no API operation that could resume an already completed
Phase 2/3 run without running Voyage again.

`phase4_status: NOT_STARTED` is consequently not evidence of a candidate
decision. It is an accurate state for a run that never entered the assessment
branch (for example, because no approved rubric was found by the deployed
revision). Fresh runs with the incomplete optimized artifact would fail when
they attempted to import Phase 4.

The Deep Dive view also treated a missing Phase 4 HR report as if the entire
candidate record were missing. It now keeps application and Phase 2/3 data
visible and labels the assessment as not started until an assessment exists.

## Implemented workflow

- The screening worker staging manifest now includes `phase4`, `groq`, and
  `rapidfuzz` while retaining function-specific packaging.
- `POST /jobs/{job_id}/screening-runs/{screening_run_id}/phase4` is a protected
  ADMIN-only route. It requires a completed Phase 3 run and an approved rubric.
- The route queues a `phase4_only` message on the existing `ScreeningQueue`.
  The worker reconstructs resume content from existing indexed chunks and does
  not call embedding or reranking functions.
- Assessment batches are bounded to five evaluations per worker invocation.
  A non-budget partial batch continues through the existing queue; a budget
  stop is persisted as `PAUSED_BUDGET` and requires an explicit later resume.
- Results use `recommendation` (`RECOMMENDED_SHORTLIST`,
  `RECOMMENDED_REJECT`, or `NEEDS_REVIEW`) separately from the authoritative
  application `decision`. Phase 4 no longer silently makes final hiring
  decisions.
- Candidate feedback created from a recommended rejection is held as
  `pending_candidate_feedback`; it is published only after an authorized
  `confirm_reject` action.
- The pipeline sorts genuine ranked candidates by `rerank_rank`, keeps unranked
  applicants visible, and uses the label “Semantic relevance score”.

The existing reconciliation policy still sends genuine conflicts, poor parse
quality, low confidence, and unverifiable evidence to the exceptional review
queue. It does not send every undecided applicant there.

## Contract and infrastructure changes

The router, SAM template, and OpenAPI document now have 35 operations across
28 paths. The new operation is protected by the existing Cognito authorizer.
No new AWS resource is added. The existing ScreeningWorker receives permission
to send bounded continuation messages to the existing ScreeningQueue.

The worker artifact may grow because it now intentionally contains Phase 4 and
its direct dependencies. This is necessary for the code it imports. Lambda
package-size validation must complete successfully before deployment.

## Validation

Completed locally:

- `python -m pytest api/tests/test_screening_worker_phase4.py api/tests/test_f1_1_api_contract_parity.py api/tests/test_e2e_integration_block7.py phase4/tests/test_production_safety.py::test_openapi_specification_strict_validity -q` — 27 passed.
- `python -m openapi_spec_validator docs/openapi.yaml` — passed.
- `sam validate --lint` — passed.
- `npm --prefix frontend run lint` — passed.
- `npm --prefix frontend test -- --run` — 12 passed.
- `npm --prefix frontend run build` — passed.

The unrestricted full backend suite was attempted. Its project tests ran to
263 passes before 7 failures and 2 setup errors caused by the Codex sandbox
denying test temporary-directory writes; these failures were in existing
file-persistence tests, not Phase 4 assertions. Run the full suite in a normal
local PowerShell session (outside the sandbox) before deploying.

`sam build --no-cached` could start outside the sandbox but was interrupted
while resolving dependencies, before `ScreeningWorker` was produced. Therefore
there is no new verified package size for the modified worker yet. This is a
deployment blocker, not a reason to run `sam deploy`.

## Deployment prerequisites

1. Run `python scripts/prepare_lambda_sources.py`.
2. Run `sam build --no-cached` to completion in normal local PowerShell.
3. Run `python scripts/check_lambda_package_sizes.py`; confirm every artifact
   is below 250 MiB (and preferably below the 200 MiB warning threshold).
4. Re-run the complete backend regression suite outside the sandbox.
5. Deploy only after review and approval. Then use the new Phase 4 resume route
   for the existing Cloud engineer run; this will reuse its completed ranking
   rather than repeat Voyage calls.

No deployment was performed.
