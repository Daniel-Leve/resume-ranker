# P0 core pipeline incident report

## Status

**Local repair validated; not yet deployed or live-resolved.** No queue message,
MongoDB record, Lambda configuration or AWS resource was modified during this
investigation.

## Exact runtime errors

CloudWatch confirms the first relevant post-deployment worker failures:

* `resume-indexing-worker-dev`: `Runtime.ImportModuleError` for
  `api.workers.indexing_worker`: `No module named 'dotenv'`.
* `resume-screening-worker-dev`: `Runtime.ImportModuleError` for
  `api.workers.screening_worker`: `No module named 'dotenv'`.
* `resume-post-confirmation-dev`: no matching import failure was found.
* The API-handler log group contains an older `certifi` import error, but the
  reported screening run could be created; it is not the immediate worker
  failure described by this incident.

## Confirmed root cause

The packaging optimization introduced function-specific dependency manifests.
`phase2/config.py` and `phase3/config.py` import `dotenv.load_dotenv`, but the
IndexingWorker and ScreeningWorker manifests included boto3/certifi/pymongo/
voyageai only. Their deployed ZIPs therefore failed during module import before
either handler could process an SQS message. This is a packaging regression,
not a Phase 1–4 business-logic failure.

## Minimal repair

`scripts/prepare_lambda_sources.py` now includes the established pinned
`python-dotenv==1.2.3` dependency in both worker manifests. No handler,
model, route, IAM permission, queue setting or infrastructure resource changed.

## Impact and queue state

* Phase 1 ingestion is not implicated by this worker import error.
* Phase 2 indexing cannot begin, so Phase 2 remains NOT_STARTED.
* Phase 3 cannot run for affected work, leaving screening runs QUEUED.
* Phase 4/rubric evaluation is not started by these failed runs.
* Both SQS event-source mappings are Enabled.
* Primary indexing and screening queues each reported zero visible/in-flight
  messages.
* The indexing DLQ and screening DLQ each reported one visible message.

No message was purged, replayed or moved. Existing queued screening-run records
must not be manually changed.

## Local validation

| Check | Result |
| --- | --- |
| Clean optimized `sam build --no-cached` | Passed |
| Package-size validation | Passed |
| IndexingWorker | 184.21 MiB |
| ScreeningWorker | 184.23 MiB |
| ApplicationApiHandler | 48.52 MiB |
| PostConfirmationWorker | 5.22 MiB |
| Focused screening-worker + candidate ownership tests | 15 passed |
| `sam validate --lint` | Passed |
| Artifact structure check | `dotenv/__init__.py` and worker module paths present |

The artifacts contain Linux `x86_64` Python 3.13 wheels from SAM's resolver.
Docker is unavailable locally, so a Lambda-container import cannot be claimed.

## Deployment and recovery recommendation

Do **not** replay DLQ messages yet. First review and approve a controlled SAM
deployment of this single dependency-manifest repair. After deployment:

1. Check CloudWatch init logs for both workers; verify no ImportModuleError.
2. Send no new production screening run until one controlled synthetic record
   has passed normal indexing and screening execution.
3. Verify handler idempotency and the affected application's current state.
4. Only then use an approved, controlled DLQ recovery process; do not manually
   mark QUEUED runs complete or delete history.

The incident cannot be marked resolved until that controlled live execution
completes successfully.
