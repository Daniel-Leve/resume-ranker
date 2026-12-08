# Phase 4 Batch Decision Confirmation Report

## Implemented workflow

`POST /jobs/{job_id}/screening-runs/{screening_run_id}/decisions/batch` confirms
up to 50 stored clear Phase 4 recommendations in one explicit recruiter action.
It accepts application IDs only; it does not accept a client-provided decision
or recommendation label.

For each application, the handler revalidates:

- verified Cognito identity and ADMIN membership in the owning tenant;
- job, tenant, and screening-run association;
- completed Phase 4 assessment;
- a clear persisted recommendation (`RECOMMENDED_SHORTLIST` or
  `RECOMMENDED_REJECT`);
- current screening-run, approved-rubric-version, and resume-version
  provenance;
- no conflicting final decision.

Valid applications become `SHORTLISTED` or `REJECTED`. Each confirmation
records reviewer subject, timestamp, recommendation, decision, run, rubric,
and resume-version in `decision_history`. Repeated confirmation of the same
decision is idempotent; stale, missing, conflicting, or ineligible entries are
reported individually while unrelated valid entries succeed.

## Feedback publication

Phase 4 keeps generated rejection feedback in `pending_candidate_feedback`.
The batch endpoint publishes that existing candidate-safe feedback only when an
authorized rejection is confirmed. It does not call Groq. If stored feedback is
unavailable, the decision is retained and `feedback_status` is recorded as
`UNAVAILABLE` for safe follow-up. Shortlisted candidates receive a confirmed
selection state without rejection feedback.

The existing exceptional review queue remains individual-only for reconciliation
exceptions. Clear recommendations are not placed in that queue.

## Frontend integration

The recruiter pipeline now displays genuine local groups for all applicants,
recommended shortlist, recommended rejection, needs review, and assessment
pending. Clear recommendations can be selected individually or through a
visible-group select-all control, inspected through Deep Dive, and explicitly
confirmed. Batch responses refresh application and screening data and show
partial failures without implying all selected applications succeeded.

## Contract and infrastructure

The backend now has 36 synchronized route operations across the router, SAM
template, and OpenAPI specification. The batch route is Cognito-protected and
requires ADMIN authorization. No Lambda, queue, database migration, or other
AWS resource was added.

The function-specific ScreeningWorker staging manifest contains `api`,
`phase2`, `phase3`, and `phase4`, plus direct dependencies `groq` and
`rapidfuzz`. The clean SAM worker build/package validation remains blocked in
this execution environment during dependency resolution; no completed artifact
was available for package-size or Linux runtime inspection. This report does
not claim Lambda runtime compatibility.

## Validation

- `python -m pytest -q` — **267 passed** (mocked/local).
- `python -m openapi_spec_validator docs/openapi.yaml` — passed.
- `sam validate --lint` — passed.
- `npm --prefix frontend run lint` — passed.
- `npm --prefix frontend test -- --run` — **12 passed**.
- `npm --prefix frontend run build` — completed locally during validation.

No live AWS, MongoDB, SQS, Groq, Voyage, or Textract operation was performed.
No deployment was performed.

## Remaining deployment blocker

Run the clean build and artifact checks in local PowerShell before any deploy:

```powershell
python scripts/prepare_lambda_sources.py
sam build --no-cached
python scripts/check_lambda_package_sizes.py
```

Confirm the completed `ScreeningWorker` artifact contains Phase 4 and direct
dependencies, remains below the Lambda uncompressed package limit, and is
compatible with the configured Linux Python 3.13 x86_64 runtime.
