# F3 completion report — recruiter workspace

## Delivered

* Added `/recruiter/jobs/:jobId` as a job-scoped workspace with URL-addressable
  Overview, Applications, Rubric, Screening and Review queue navigation.
* Added a factual job overview: real job description/lifecycle, authoritative
  application-wrapper total, loaded-page indexing count and rubric state.
* Added a View job action to job management and redirected new-job completion to
  the workspace; the existing rubric/pipeline/review routes remain preserved.
* Preserved the F2 candidate employer entry point and existing Cognito guards.

## Metric and data rules

No tenant-wide application, ranking, assessment or review metric is displayed:
the API has no tenant aggregate endpoint and F3 does not fan out per-job
requests. The job overview labels its only derived count as loaded-page scoped.
See `docs/recruiter-workspace-data-mapping.md` for sources and visibility.

## Intentional limits

The deployed API exposes a partial job update endpoint, but an edit UX with
reliable rubric-staleness provenance is not available from the inspected
contract; F3 does not expose an unsafe/dead edit action. Lifecycle close/reopen
also remains deferred until the handler's permitted transition fields can be
validated end-to-end. Existing rubric generation/approval and archive actions
remain available from their established screens.

Advanced screening/explainability, resume evidence, detailed candidate review,
and general shortlist/reject decisions remain F4 work.

## Validation

`npm run lint`, `npm test -- --run` (12 tests), and `npm run build` passed.
No browser screenshot was claimed; no AWS resource, backend, SAM or deployment
operation was performed.
