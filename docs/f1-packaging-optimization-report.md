# F1 Lambda packaging optimization report

## Scope and safety

The packaging optimization and validation were initially local only. Following
explicit approval, `sam deploy` was then run successfully against the existing
`resume-screening-saas` stack in `ap-south-1`; CloudFormation reached
`UPDATE_COMPLETE`. No Lambda invocation, database migration, or AI request was
performed as part of this work.
The four existing Lambda logical IDs, handler entry points, Python 3.13 runtime,
x86_64 architecture, API events, Cognito trigger, SQS events, and IAM policies
were retained.

## Root cause confirmed

All four functions used `CodeUri: .`. SAM therefore copied the repository root
and installed the single root `requirements.txt` into every Lambda artifact.
The measured pre-change build artifact for each function was **370,177,990
bytes (353.03 MiB)**, exceeding Lambda's 262,144,000-byte (250 MiB)
uncompressed ZIP-plus-layers limit. This directly explains the reported
`PostConfirmationWorker` deployment failure.

The largest top-level artifact paths in the old package were:

| Path | Measured size |
| --- | ---: |
| `frontend/` | 152.17 MiB |
| `numpy/` + `numpy.libs/` | 53.57 MiB |
| `zstandard/` | 22.76 MiB |
| `botocore/` | 19.16 MiB |
| `pillow.libs/` + `PIL/` | 18.65 MiB |
| `hf_xet/` | 11.65 MiB |
| `rapidfuzz/` | 11.49 MiB |
| `tokenizers/` | 11.00 MiB |

Thus the old package included frontend source/output and its `node_modules`, as
well as tests, documentation, local outputs, configuration filenames, Python
caches, pytest, and dependencies unrelated to particular functions. The
post-confirmation trigger in particular only needs MongoDB connectivity, but
was receiving every AI library and the entire frontend.

## Change made

`scripts/prepare_lambda_sources.py` generates ignored `.lambda-src/` staging
directories before a build. It copies the maintained `api`, Phase 2, Phase 3,
and Phase 4 source packages needed by each function while omitting tests and
bytecode. It writes a function-specific `requirements.txt` with only direct
runtime dependencies:

| Function | Staged source | Direct runtime dependencies |
| --- | --- | --- |
| Application API | `api`, `phase2`, `phase4` | boto3, certifi, pymongo, python-dotenv, Groq SDK, RapidFuzz |
| Post confirmation | `api` | certifi, pymongo |
| Indexing worker | `api`, `phase2` | boto3, certifi, pymongo, Voyage SDK |
| Screening worker | `api`, `phase2`, `phase3` | boto3, certifi, pymongo, Voyage SDK |

`template.yaml` now points each existing function's `CodeUri` to its generated
staging directory. This is reproducible and does not create independently
maintained copies of business logic. `scripts/build-lambdas.ps1` performs the
preparation followed by a non-cached SAM build. `.lambda-src/` is ignored.

## Final artifact sizes

The clean non-cached SAM build completed successfully. The reusable
`scripts/check_lambda_package_sizes.py` check measures uncompressed files,
fails at the Lambda quota, warns at 200 MiB, detects top-level development
paths and sensitive/configuration filenames without reading their contents,
and reports declared layers. No layers are declared.

| Function | Previous | New | Reduction |
| --- | ---: | ---: | ---: |
| ApplicationApiHandler | 353.03 MiB | 48.52 MiB | 86.26% |
| PostConfirmationWorker | 353.03 MiB | 5.22 MiB | 98.52% |
| IndexingWorker | 353.03 MiB | 184.15 MiB | 47.84% |
| ScreeningWorker | 353.03 MiB | 184.17 MiB | 47.83% |
| **All four** | **1,412.12 MiB** | **422.06 MiB** | **70.11%** |

The largest new artifacts remain below both the 200 MiB warning threshold and
the 250 MiB hard limit. No artifact contains a top-level `frontend`,
`node_modules`, `.venv`, `tests`, `docs`, `output`, `.env`, or `samconfig.toml`
path.

## Dependency and runtime checks

* The application and post-confirmation built handlers imported directly from
  their artifacts.
* The indexing and screening handler source imported from their artifacts using
  local mocked/host dependencies. No handler was invoked and no external
  service was contacted.
* The generated compiled dependencies use Linux `x86_64` ABI suffixes (for
  example, `cpython-313-x86_64-linux-gnu.so`), appropriate for the configured
  Lambda architecture rather than Windows-only binaries.
* A true Linux Lambda-container import could not be run because Docker is not
  installed/available locally. Windows cannot import the Linux NumPy wheel, so
  this is an explicit remaining environmental verification limitation, not a
  claimed success.

## Validation actually run

| Command/check | Result |
| --- | --- |
| `.venv\\Scripts\\python.exe -m pytest -q --basetemp ...` | **265 passed** in 13.01s |
| Focused F1 route-parity and candidate-ownership tests | **14 passed** |
| OpenAPI 3.0.3 validator | Passed |
| `sam validate --lint --template template.yaml` | Passed |
| `scripts/build-lambdas.ps1` equivalent: prepare sources + `sam build --no-cached` | Passed |
| `scripts/check_lambda_package_sizes.py` | Passed for all four functions |

The clean build initially could not resolve dependencies because package-index
network access was unavailable and no wheels were cached. After allowing the
local build to download the already pinned dependencies, it completed. This
was a local package download only; it did not invoke any application AWS or AI
service.

## Infrastructure and cost impact

The deployment updated the four existing Lambda code packages, existing API
Gateway REST API/stage, the existing API Lambda role, the existing Cognito user
pool configuration, and added the API Gateway Lambda permissions for the F1
routes. No new Lambda layers, database schema/index, or standalone recurring
resource was introduced. Smaller artifacts reduce deployment upload time; they
do not create a new billed service.

## Security note and deployment prerequisites

The supplied SAM debug log contained plaintext parameter values. Treat the
MongoDB credential and both AI provider API keys as exposed: rotate them before
any future deployment and remove plaintext secret parameters from local debug
logs/configuration. This report intentionally does not reproduce them.

Before a controlled deployment:

1. Rotate the exposed credentials and update the existing secret values through
   the approved operational process.
2. Run `scripts/build-lambdas.ps1`, then
   `scripts/check_lambda_package_sizes.py`.
3. On a Linux/Docker-capable machine, run
   `scripts/build-lambdas.ps1 -UseContainer` and perform artifact handler
   imports in that Lambda-compatible environment.
4. Re-run `sam validate --lint`, the full backend regression suite, and the
   deployment smoke tests from `docs/f1-deployment-readiness.md`.

## Recommendation

**Deployment completed successfully.** The original size blocker is resolved.
Credential rotation and a Linux/Docker runtime import check of the two
Voyage/NumPy workers remain strongly recommended follow-up actions.
