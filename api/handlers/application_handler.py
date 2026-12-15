"""
API Handler — Manages Tenants, Jobs, Applications, and Screening triggers.

Block 3: Authentication & Tenant Isolation enforced on all protected routes.

Endpoints handled:
    POST   /tenants                             → requires auth (creates tenant + membership)
    POST   /tenants/{tenant_id}/jobs            → requires auth + ADMIN role in tenant
    GET    /tenants/{tenant_id}/jobs            → requires auth + MEMBER role in tenant
    GET    /tenants/{tenant_id}/jobs/{job_id}   → requires auth + MEMBER role in tenant
    POST   /jobs/{job_id}/applications          → PUBLIC (candidates upload resumes, no account needed)
    POST   /jobs/{job_id}/screening             → requires auth + ADMIN role in owning tenant
    GET    /jobs/{job_id}/screening-results     → requires auth + MEMBER role in owning tenant

Authentication model:
    - API Gateway is configured with a Cognito JWT Authorizer on protected routes.
    - The JWT is verified by API Gateway BEFORE the Lambda is invoked.
    - The Lambda reads the pre-verified claims from:
          event['requestContext']['authorizer']['claims']
    - Tenant membership is stored in MongoDB `tenant_memberships` collection:
          { user_sub, tenant_id, role: "ADMIN"|"MEMBER", created_at }
    - tenant_id from path parameters is NEVER trusted for authorization decisions.
      It is only used as a database lookup key after the auth check passes.

Security:
    - Presigned URLs are scoped to the exact S3 prefix for the tenant/job/application.
    - Secrets (MONGODB_URI, VOYAGE_API_KEY) are environment variables from Secrets Manager.
    - Resume PII (names, emails) is never logged — only IDs and counts.
    - Cross-tenant access is blocked at the membership lookup layer.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import boto3
import certifi
from pymongo import MongoClient

from api.auth.context import (
    AuthContext,
    extract_auth_context,
    get_user_tenant_membership,
    require_tenant_access,
)
from api.auth.secrets import get_mongodb_uri
from api.storage.mongo import get_mongo_client
from phase2.storage.s3_paths import build_saas_incoming_key

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

# ─── Environment ───────────────────────────────────────────────────────────────
S3_BUCKET = os.environ.get("S3_BUCKET_NAME", "mock-s3-bucket")
MONGODB_DATABASE = os.environ.get("MONGODB_DATABASE", "resume_screening")
PRESIGNED_URL_EXPIRY_SECONDS = 900  # 15 minutes


# ─── Helpers ───────────────────────────────────────────────────────────────────

def _response(status: int, body: Any) -> dict:
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
        },
        "body": json.dumps(body, default=str),
    }


def _get_mongo() -> MongoClient:
    return get_mongo_client(get_mongodb_uri())


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _new_id() -> str:
    return str(uuid.uuid4())


def _require_auth(event: dict) -> tuple[Optional[AuthContext], Optional[dict]]:
    """
    Extract and validate the authenticated user from the event.

    Returns:
        (AuthContext, None)         — when authenticated
        (None, error_response_dict) — when not authenticated (caller should return the dict)
    """
    auth = extract_auth_context(event)
    if not auth:
        return None, _response(401, {"error": "Authentication required."})
    return auth, None


def _resolve_job_tenant(db, job_id: str) -> Optional[str]:
    """
    Look up the tenant_id for a job from MongoDB.
    Returns None if the job does not exist.
    Never trusts a caller-supplied tenant_id.
    """
    job = db["jobs"].find_one({"_id": job_id}, {"tenant_id": 1})
    if not job:
        return None
    return job.get("tenant_id")


def _resolve_scoped_application(db, job_id: str, tenant_id: str, identifier: str) -> tuple[Optional[dict], Optional[dict]]:
    """Resolve an application within an already-authorized job scope.

    Current clients send a canonical application ID. Older clients may still
    send a candidate ID, which is not unique enough to select arbitrarily.
    """
    app_scope = {"job_id": job_id, "tenant_id": tenant_id}
    applications = db["applications"]
    app = applications.find_one({**app_scope, "_id": identifier})
    if not app:
        app = applications.find_one({**app_scope, "application_id": identifier})
    if app:
        return app, None

    matches_cursor = applications.find({**app_scope, "candidate_id": identifier})
    matches = list(matches_cursor.limit(2)) if hasattr(matches_cursor, "limit") else list(matches_cursor)[:2]
    if len(matches) > 1:
        return None, _response(409, {
            "error": "Candidate identifier is ambiguous; use application_id.",
            "code": "AMBIGUOUS_CANDIDATE_ID",
        })
    if matches:
        return matches[0], None
    return None, _response(404, {"error": "Candidate application not found."})


def _report_matches_application(report: Any, job_id: str, application: dict) -> bool:
    """Require persisted report provenance before returning legacy report data."""
    if not isinstance(report, dict):
        return False
    application_ids = {str(value) for value in (application.get("_id"), application.get("application_id")) if value is not None}
    candidate_id = application.get("candidate_id")
    return (
        report.get("job_id") == job_id
        and str(report.get("application_id")) in application_ids
        and candidate_id is not None
        and report.get("candidate_id") == candidate_id
    )


def _legacy_report_path(job_id: str, candidate_id: str) -> Optional[Path]:
    """Build a contained local Phase 4 report path or reject unsafe identifiers."""
    from phase4 import config

    if any(token in value for value in (job_id, candidate_id) for token in ("/", "\\", "..")):
        logger.warning("Rejected unsafe local report identifier for job %s.", job_id)
        return None

    reports_root = Path(config.REPORTS_DIR).resolve()
    report_path = (reports_root / job_id / f"hr_report_{candidate_id}.json").resolve()
    try:
        report_path.relative_to(reports_root)
    except ValueError:
        logger.warning("Rejected unsafe local report path for job %s.", job_id)
        return None
    return report_path


# ─── Route Handlers ────────────────────────────────────────────────────────────

def _create_tenant_records(db, auth: AuthContext, name: str) -> dict:
    """Create a tenant only after the caller passed an explicit onboarding check."""
    tenant_id = _new_id()
    now = _now_iso()
    db["tenants"].insert_one({
        "_id": tenant_id, "tenant_id": tenant_id, "name": name,
        "created_at": now, "status": "ACTIVE", "created_by_sub": auth.user_sub,
    })
    db["tenant_memberships"].insert_one({
        "_id": f"{auth.user_sub}:{tenant_id}", "user_sub": auth.user_sub,
        "tenant_id": tenant_id, "role": "ADMIN", "created_at": now,
    })
    return {"tenant_id": tenant_id, "name": name, "role": "ADMIN"}


def _post_tenant(event: dict) -> dict:
    """
    POST /tenants  [PROTECTED — requires valid JWT]
    Creates a new tenant (company) record in MongoDB AND creates an ADMIN
    membership record linking the authenticated user to this tenant.

    The authenticated user becomes the first ADMIN of the new tenant.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    body = json.loads(event.get("body") or "{}")
    name = body.get("name", "").strip()
    if not name:
        return _response(400, {"error": "Field 'name' is required."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        profile = db["users"].find_one({"_id": auth.user_sub}) or {}
        principal_types = profile.get("principal_types", [])
        existing_membership = db["tenant_memberships"].find_one({"user_sub": auth.user_sub})
        if "RECRUITER" not in principal_types and not existing_membership:
            return _response(403, {
                "error": "Explicit recruiter onboarding is required before creating an organization.",
                "code": "RECRUITER_ONBOARDING_REQUIRED",
            })
        result = _create_tenant_records(db, auth, name)

    logger.info("Created tenant %s by user_sub=%s", result["tenant_id"], auth.user_sub)
    return _response(201, result)


def _post_recruiter_onboarding(event: dict) -> dict:
    """Explicitly opt an authenticated identity into creating its first recruiter tenant."""
    auth, err = _require_auth(event)
    if err:
        return err
    body = json.loads(event.get("body") or "{}")
    name = body.get("name", "").strip()
    if not name:
        return _response(400, {"error": "Field 'name' is required."})
    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        db["users"].update_one(
            {"_id": auth.user_sub},
            {"$setOnInsert": {"user_sub": auth.user_sub, "email": auth.email, "username": auth.username, "created_at": _now_iso()},
             "$addToSet": {"principal_types": "RECRUITER"}},
            upsert=True,
        )
        result = _create_tenant_records(db, auth, name)
    return _response(201, result)


def _post_job(event: dict) -> dict:
    """
    POST /tenants/{tenant_id}/jobs  [PROTECTED — requires ADMIN role in tenant]
    Creates a new job posting under the authenticated user's tenant.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    tenant_id_from_path = (event.get("pathParameters") or {}).get("tenant_id")
    if not tenant_id_from_path:
        return _response(400, {"error": "tenant_id path parameter missing."})

    body = json.loads(event.get("body") or "{}")
    title = body.get("title", "").strip()
    description = body.get("description", "").strip()
    raw_count = (
        body.get("final_shortlisted_candidates_count")
        or body.get("shortlisted_candidates_count")
        or body.get("shortlisted_count")
    )
    shortlisted_count = 5
    if raw_count is not None:
        try:
            val = int(raw_count)
            if val > 0:
                shortlisted_count = val
            else:
                return _response(400, {"error": "Field 'final_shortlisted_candidates_count' must be a positive integer."})
        except (ValueError, TypeError):
            return _response(400, {"error": "Field 'final_shortlisted_candidates_count' must be a valid integer."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]

        # Authorization: verify caller is ADMIN of this specific tenant
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id_from_path, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this tenant.",
                "code": "FORBIDDEN",
            })

        job_id = _new_id()
        doc = {
            "_id": job_id,
            "job_id": job_id,
            "tenant_id": tenant_id_from_path,
            "title": title,
            "description": description,
            "final_shortlisted_candidates_count": shortlisted_count,
            "status": "OPEN",
            "created_at": _now_iso(),
            "application_count": 0,
        }
        db["jobs"].insert_one(doc)

    logger.info("Created job %s (tenant: %s, shortlisted: %d)", job_id, tenant_id_from_path, shortlisted_count)
    return _response(201, {
        "job_id": job_id,
        "tenant_id": tenant_id_from_path,
        "title": title,
        "final_shortlisted_candidates_count": shortlisted_count,
        "status": "OPEN",
    })


def _get_jobs(event: dict) -> dict:
    """
    GET /tenants/{tenant_id}/jobs  [PROTECTED — requires MEMBER role in tenant]
    Returns a list of all jobs for the tenant.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    tenant_id_from_path = (event.get("pathParameters") or {}).get("tenant_id")
    if not tenant_id_from_path:
        return _response(400, {"error": "tenant_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]

        # Authorization: verify caller is at least MEMBER of this tenant
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id_from_path, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this tenant.",
                "code": "FORBIDDEN",
            })

        # Tenant existence check
        tenant = db["tenants"].find_one({"_id": tenant_id_from_path})
        if not tenant:
            return _response(404, {"error": "Tenant not found."})

        jobs = list(db["jobs"].find({"tenant_id": tenant_id_from_path}, {"_id": 0}))

    return _response(200, {"jobs": jobs})


def _get_job(event: dict) -> dict:
    """
    GET /tenants/{tenant_id}/jobs/{job_id}  [PROTECTED — requires MEMBER role]
    Returns job details and current screening status.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    params = event.get("pathParameters") or {}
    tenant_id_from_path = params.get("tenant_id")
    job_id = params.get("job_id")

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]

        # Authorization: verify caller is MEMBER of this tenant
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id_from_path, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this tenant.",
                "code": "FORBIDDEN",
            })

        job = db["jobs"].find_one(
            {"_id": job_id, "tenant_id": tenant_id_from_path},
            {"_id": 0},
        )

    if not job:
        return _response(404, {"error": "Job not found."})
    return _response(200, job)


def _create_application(event: dict, candidate_auth: Optional[AuthContext] = None) -> dict:
    """
    POST /jobs/{job_id}/applications  [PUBLIC — no authentication required]

    Creates a new application and returns a secure presigned S3 URL so the
    candidate can upload their PDF directly to S3.

    This endpoint is intentionally public because job candidates do NOT have
    HR accounts — they are external users submitting their CV.

    Security controls applied instead:
      - The S3 key is derived server-side from the job's authoritative tenant_id
        (never from caller input).
      - The presigned URL is scoped to the exact S3 key and expires in 15 min.
      - The S3 key encodes tenant/job/application IDs, so uploads cannot
        escape the correct tenant prefix.
    """
    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    body = json.loads(event.get("body") or "{}")
    candidate_name = body.get("candidate_name", "").strip()
    if not candidate_name:
        return _response(400, {"error": "Field 'candidate_name' is required."})

    # Look up the tenant_id from MongoDB — never from the request
    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id}, {"tenant_id": 1, "status": 1})

    if not job:
        return _response(404, {"error": "Job not found."})

    if job.get("status") != "OPEN":
        return _response(409, {
            "error": "This job is not accepting applications.",
            "code": "JOB_CLOSED",
        })

    tenant_id = job["tenant_id"]
    application_id = _new_id()

    # Build the S3 key server-side from authoritative data only
    s3_key = build_saas_incoming_key(tenant_id, job_id, application_id)

    # Generate a presigned URL — the candidate uploads directly to S3
    s3 = boto3.client("s3")
    presigned_url = s3.generate_presigned_url(
        "put_object",
        Params={
            "Bucket": S3_BUCKET,
            "Key": s3_key,
            "ContentType": "application/pdf",
        },
        ExpiresIn=PRESIGNED_URL_EXPIRY_SECONDS,
    )

    # Derive stable candidate_id from candidate_name (lowercased slug) or application
    raw_name_slug = re.sub(r"[^a-zA-Z0-9\-_]+", "-", candidate_name.lower()).strip("-")
    candidate_id = raw_name_slug or application_id
    now = _now_iso()

    # Only the protected candidate route supplies trusted ownership. Public
    # legacy submissions remain deliberately unowned and token-based.
    candidate_user_sub = candidate_auth.user_sub if candidate_auth else None

    # Generate secure candidate access token for candidate portal authentication
    candidate_access_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(candidate_access_token.encode("utf-8")).hexdigest()

    # Record application in MongoDB with full domain relationships and versioning
    initial_version = {
        "version": 1,
        "s3_resume_key": s3_key,
        "uploaded_at": now,
        "status": "PENDING_UPLOAD",
    }

    app_doc = {
        "_id": application_id,
        "application_id": application_id,
        "job_id": job_id,
        "tenant_id": tenant_id,
        "candidate_id": candidate_id,
        "candidate_name": candidate_name,   # stored for HR display
        "candidate_user_sub": candidate_user_sub,
        "candidate_access_token_hash": token_hash,
        "decision": "UNDECIDED",
        "s3_resume_key": s3_key,
        "current_resume_version": 1,
        "resume_versions": [initial_version],
        "status": "PENDING_UPLOAD",
        "phase1_status": "NOT_STARTED",
        "phase2_status": "NOT_STARTED",
        "phase3_status": "NOT_STARTED",
        "created_at": now,
        "updated_at": now,
    }

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        db["applications"].insert_one(app_doc)
        db["jobs"].update_one(
            {"_id": job_id},
            {"$inc": {"application_count": 1}},
        )

    logger.info("Created application %s (job: %s)", application_id, job_id)
    return _response(201, {
        "application_id": application_id,
        "candidate_access_token": candidate_access_token,
        "upload_url": presigned_url,
        "upload_expires_in_seconds": PRESIGNED_URL_EXPIRY_SECONDS,
        "s3_key": s3_key,
        "instructions": "PUT your PDF to the upload_url with Content-Type: application/pdf",
    })


def _post_application(event: dict) -> dict:
    """Legacy public submission; it intentionally cannot establish Cognito ownership."""
    return _create_application(event)


def _post_candidate_application(event: dict) -> dict:
    """Authenticated candidate submission with ownership derived from verified JWT claims."""
    auth, err = _require_auth(event)
    if err:
        return err
    return _create_application(event, candidate_auth=auth)


def _post_screening(event: dict) -> dict:
    """
    POST /jobs/{job_id}/screening  [PROTECTED — requires ADMIN role in owning tenant]
    Triggers the Phase 2+3 Screening pipeline for all INDEXED applications.
    Pushes a message to the ScreeningQueue; processing is asynchronous.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]

        # Resolve job → trusted tenant_id (never from caller)
        job = db["jobs"].find_one({"_id": job_id})
        if not job:
            return _response(404, {"error": "Job not found."})
        tenant_id = job.get("tenant_id")
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        # Authorization: verify caller is ADMIN of the job's owning tenant
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        if job.get("status") == "ARCHIVED":
            return _response(409, {
                "error": "Cannot trigger screening on an archived job.",
                "code": "JOB_ARCHIVED",
            })

        # Guard: Check rubric approval if rubric is configured for this job
        rubric_status = job.get("rubric_status")
        if rubric_status == "DRAFT":
            return _response(400, {
                "error": "The rubric for this job is in DRAFT status. Please approve the rubric via POST /jobs/{job_id}/rubric/approve before running screening.",
                "code": "RUBRIC_NOT_APPROVED"
            })

        # Guard against duplicate / concurrent active runs
        active_run = db["screening_runs"].find_one({
            "job_id": job_id,
            "tenant_id": tenant_id,
            # A normal run records COMPLETED after Phase 2/3 even while a
            # bounded Phase 4 continuation is queued. Treat that assessment
            # as active too, so a second click cannot rerun Voyage mid-flight.
            "$or": [
                {"status": {"$in": ["QUEUED", "RUNNING", "RUNNING_PHASE2", "RUNNING_PHASE3", "QUEUED_PHASE4", "RUNNING_PHASE4"]}},
                {"phase4_status": {"$in": ["QUEUED", "RUNNING"]}},
            ],
        })
        if active_run:
            return _response(409, {
                "error": "A screening run is already in progress for this job.",
                "code": "SCREENING_ALREADY_IN_PROGRESS",
                "screening_run_id": active_run["screening_run_id"],
                "status": active_run["status"],
            })

        # Guard against premature screening: check for indexed applications (excluding archived)
        indexed_count = db["applications"].count_documents({
            "job_id": job_id,
            "tenant_id": tenant_id,
            "phase2_status": "INDEXED",
            "status": {"$ne": "ARCHIVED"},
        })
        if indexed_count == 0:
            total_count = db["applications"].count_documents({
                "job_id": job_id,
                "tenant_id": tenant_id,
                "status": {"$ne": "ARCHIVED"},
            })
            if total_count == 0:
                return _response(409, {
                    "error": "No applications found for this job. Cannot trigger screening.",
                    "code": "NO_APPLICATIONS",
                    "eligible_candidate_count": 0,
                    "total_application_count": 0,
                })
            return _response(409, {
                "error": (
                    f"No applications are indexed for screening yet "
                    f"({total_count} application(s) pending processing)."
                ),
                "code": "APPLICATIONS_NOT_INDEXED",
                "eligible_candidate_count": 0,
                "total_application_count": total_count,
            })

        # Fetch the exact list of application IDs eligible for this screening run
        eligible_apps = list(db["applications"].find(
            {
                "job_id": job_id,
                "tenant_id": tenant_id,
                "phase2_status": "INDEXED",
                "status": {"$ne": "ARCHIVED"},
            },
            {"_id": 1}
        )) if hasattr(db["applications"], "find") else []
        input_application_ids = [str(app["_id"]) for app in eligible_apps] if eligible_apps else []

        screening_run_id = _new_id()

        body = json.loads(event.get("body") or "{}") if event.get("body") else {}
        shortlisted_override = (
            body.get("final_shortlisted_candidates_count")
            or body.get("shortlisted_candidates_count")
            or body.get("shortlisted_count")
        )
        if shortlisted_override is not None:
            try:
                shortlisted_count = max(1, int(shortlisted_override))
            except (ValueError, TypeError):
                shortlisted_count = job.get("final_shortlisted_candidates_count", 5)
        else:
            shortlisted_count = job.get("final_shortlisted_candidates_count", 5)
        try:
            shortlisted_count = max(1, int(shortlisted_count))
        except (ValueError, TypeError):
            shortlisted_count = 5

        # Record the screening run state in MongoDB first (so worker always finds the run)
        db["screening_runs"].insert_one({
            "_id": screening_run_id,
            "screening_run_id": screening_run_id,
            "tenant_id": tenant_id,
            "job_id": job_id,
            "status": "QUEUED",
            "phase2_status": "NOT_STARTED",
            "phase3_status": "NOT_STARTED",
            "eligible_candidate_count": indexed_count,
            "final_shortlisted_candidates_count": shortlisted_count,
            "input_application_ids": input_application_ids,
            "initiated_by_sub": auth.user_sub,
            "created_at": _now_iso(),
        })

        # Push to SQS — the ScreeningWorker Lambda will execute Phase 2+3
        sqs = boto3.client("sqs")
        queue_url = os.environ.get("SCREENING_QUEUE_URL", "")
        if queue_url:
            sqs.send_message(
                QueueUrl=queue_url,
                MessageBody=json.dumps({
                    "screening_run_id": screening_run_id,
                    "tenant_id": tenant_id,
                    "job_id": job_id,
                    "final_shortlisted_candidates_count": shortlisted_count,
                }),
            )

    logger.info(
        "Queued screening run %s (job: %s, eligible: %d, final_shortlisted: %d, by: %s)",
        screening_run_id, job_id, indexed_count, shortlisted_count, auth.user_sub,
    )
    return _response(202, {
        "screening_run_id": screening_run_id,
        "status": "QUEUED",
        "eligible_candidate_count": indexed_count,
        "final_shortlisted_candidates_count": shortlisted_count,
        "message": "Screening started. Poll GET /jobs/{job_id}/screening-results for updates.",
    })


def _post_resume_phase4(event: dict) -> dict:
    """Queue a bounded Phase 4-only assessment for a completed ranking run.

    This is intentionally separate from POST /screening: it reuses the stored
    Phase 2/3 result and indexed resume chunks, and therefore does not invoke
    Voyage embedding or reranking again.
    """
    auth, err = _require_auth(event)
    if err:
        return err
    params = event.get("pathParameters") or {}
    job_id = params.get("job_id")
    run_id = params.get("screening_run_id")
    if not job_id or not run_id:
        return _response(400, {"error": "job_id and screening_run_id path parameters are required."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job or not job.get("tenant_id"):
            return _response(404, {"error": "Job not found."})
        tenant_id = job["tenant_id"]
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {"error": "You do not have admin access to this job's tenant.", "code": "FORBIDDEN"})

        run = db["screening_runs"].find_one({"_id": run_id, "job_id": job_id, "tenant_id": tenant_id})
        if not run:
            return _response(404, {"error": "Screening run not found."})
        if run.get("phase3_status") != "COMPLETED":
            return _response(409, {
                "error": "Phase 4 can begin only after Phase 3 completes.",
                "code": "PHASE3_NOT_COMPLETED",
            })
        if run.get("phase4_status") in {"RUNNING", "QUEUED"} or run.get("status") in {"QUEUED_PHASE4", "RUNNING_PHASE4"}:
            return _response(409, {
                "error": "A Phase 4 assessment is already in progress for this screening run.",
                "code": "PHASE4_ALREADY_IN_PROGRESS",
                "screening_run_id": run_id,
            })

        rubric = job.get("rubric")
        if not rubric or rubric.get("status") != "APPROVED":
            return _response(409, {
                "error": "An approved rubric is required before assessment can start.",
                "code": "RUBRIC_NOT_APPROVED",
            })

        queue_url = os.environ.get("SCREENING_QUEUE_URL", "")
        if not queue_url:
            return _response(503, {"error": "Screening queue is not configured.", "code": "SCREENING_QUEUE_UNAVAILABLE"})
        db["screening_runs"].update_one(
            {"_id": run_id, "tenant_id": tenant_id, "job_id": job_id},
            {"$set": {"status": "QUEUED_PHASE4", "phase4_status": "QUEUED", "updated_at": _now_iso()}},
        )
        boto3.client("sqs").send_message(
            QueueUrl=queue_url,
            MessageBody=json.dumps({
                "mode": "phase4_only",
                "screening_run_id": run_id,
                "tenant_id": tenant_id,
                "job_id": job_id,
            }),
        )

    return _response(202, {
        "screening_run_id": run_id,
        "status": "QUEUED_PHASE4",
        "phase4_status": "QUEUED",
        "message": "Phase 4 assessment queued. Existing retrieval and reranking results will be reused.",
    })


def _post_batch_confirm_recommendations(event: dict) -> dict:
    """Confirm clear Phase 4 recommendations in one explicit recruiter action.

    The browser supplies only application IDs. Recommendation type, provenance,
    and final decision eligibility are always re-read from the tenant-scoped
    application documents.
    """
    auth, err = _require_auth(event)
    if err:
        return err
    params = event.get("pathParameters") or {}
    job_id = params.get("job_id")
    run_id = params.get("screening_run_id")
    if not job_id or not run_id:
        return _response(400, {"error": "job_id and screening_run_id path parameters are required."})
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return _response(400, {"error": "Request body must be valid JSON."})
    application_ids = body.get("application_ids")
    if not isinstance(application_ids, list) or not application_ids:
        return _response(400, {"error": "application_ids must be a non-empty array."})
    if len(application_ids) > 50:
        return _response(400, {"error": "A batch may contain at most 50 applications.", "code": "BATCH_LIMIT_EXCEEDED"})
    if any(not isinstance(app_id, str) or not app_id.strip() for app_id in application_ids):
        return _response(400, {"error": "Each application_id must be a non-empty string."})
    # Stable de-duplication makes retries naturally idempotent.
    application_ids = list(dict.fromkeys(app_id.strip() for app_id in application_ids))

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job or not job.get("tenant_id"):
            return _response(404, {"error": "Job not found."})
        tenant_id = job["tenant_id"]
        membership = require_tenant_access(db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN")
        if not membership:
            return _response(403, {"error": "You do not have admin access to this job's tenant.", "code": "FORBIDDEN"})
        run = db["screening_runs"].find_one({"_id": run_id, "job_id": job_id, "tenant_id": tenant_id})
        if not run:
            return _response(404, {"error": "Screening run not found."})
        if run.get("phase4_status") != "COMPLETED":
            return _response(409, {"error": "Recommendations can be confirmed only after Phase 4 completes.", "code": "ASSESSMENT_NOT_COMPLETED"})
        rubric = job.get("rubric") or {}
        if rubric.get("status") != "APPROVED" or not rubric.get("version"):
            return _response(409, {"error": "The current job rubric is not approved.", "code": "RUBRIC_NOT_APPROVED"})

        confirmed, already_confirmed, failures = [], [], []
        now = _now_iso()
        for application_id in application_ids:
            app = db["applications"].find_one({
                "_id": application_id,
                "job_id": job_id,
                "tenant_id": tenant_id,
            })
            if not app:
                failures.append({"application_id": application_id, "code": "NOT_FOUND", "error": "Application not found in this job."})
                continue
            recommendation = app.get("recommendation")
            target_decision = {
                "RECOMMENDED_SHORTLIST": "SHORTLISTED",
                "RECOMMENDED_REJECT": "REJECTED",
            }.get(recommendation)
            if not target_decision:
                failures.append({"application_id": application_id, "code": "NO_CLEAR_RECOMMENDATION", "error": "Application is not eligible for batch confirmation."})
                continue
            if app.get("phase4_status") != "COMPLETED" or app.get("screening_run_id") != run_id:
                failures.append({"application_id": application_id, "code": "STALE_RECOMMENDATION", "error": "Assessment is incomplete or belongs to another screening run."})
                continue
            provenance = app.get("recommendation_provenance") or {}
            if (
                provenance.get("screening_run_id") != run_id
                or provenance.get("rubric_version") != rubric.get("version")
                or provenance.get("resume_version") != app.get("current_resume_version")
            ):
                failures.append({"application_id": application_id, "code": "STALE_RECOMMENDATION", "error": "Recommendation provenance no longer matches the current resume or rubric."})
                continue
            existing_decision = app.get("decision", "UNDECIDED")
            if existing_decision == target_decision:
                already_confirmed.append(application_id)
                continue
            if existing_decision not in (None, "", "UNDECIDED"):
                failures.append({"application_id": application_id, "code": "DECISION_CONFLICT", "error": "Application already has a different final decision."})
                continue

            updates = {
                "decision": target_decision,
                "decision_status": target_decision,
                "status": target_decision,
                "decision_confirmed_at": now,
                "decision_confirmed_by": auth.user_sub,
                "updated_at": now,
            }
            if target_decision == "REJECTED":
                if app.get("pending_candidate_feedback"):
                    updates["candidate_feedback"] = app["pending_candidate_feedback"]
                    updates["pending_candidate_feedback"] = None
                    updates["feedback_status"] = "PUBLISHED"
                else:
                    # Never make a second provider call during confirmation.
                    updates["feedback_status"] = "UNAVAILABLE"
            else:
                updates["feedback_status"] = "NOT_APPLICABLE"
            audit = {
                "action": "BATCH_CONFIRM_RECOMMENDATION",
                "recommendation": recommendation,
                "decision": target_decision,
                "screening_run_id": run_id,
                "rubric_version": provenance["rubric_version"],
                "resume_version": provenance["resume_version"],
                "reviewer_sub": auth.user_sub,
                "timestamp": now,
            }
            update_result = db["applications"].update_one(
                {"_id": application_id, "job_id": job_id, "tenant_id": tenant_id, "decision": {"$in": [None, "", "UNDECIDED"]}},
                {"$set": updates, "$push": {"decision_history": audit}},
            )
            if getattr(update_result, "matched_count", 1) != 1:
                failures.append({"application_id": application_id, "code": "DECISION_CONFLICT", "error": "Decision changed while the batch was being confirmed."})
                continue
            confirmed.append({"application_id": application_id, "decision": target_decision, "feedback_status": updates["feedback_status"]})

    return _response(200, {
        "job_id": job_id,
        "screening_run_id": run_id,
        "requested_count": len(application_ids),
        "confirmed_count": len(confirmed),
        "already_confirmed_count": len(already_confirmed),
        "failed_count": len(failures),
        "confirmed": confirmed,
        "already_confirmed": already_confirmed,
        "failures": failures,
    })


def _post_reconcile_phase4_recommendations(event: dict) -> dict:
    """Safely re-reconcile stored review assessments without calling AI services.

    Only ADMINs may invoke this recovery action. It accepts application IDs and
    reuses the verified evaluation retained in a tenant-scoped review-queue
    payload. It refuses stale run, rubric, resume-version, assessment, and
    final-decision states, so it cannot overwrite recruiter decisions or cause
    extraction, indexing, reranking, or provider calls.
    """
    auth, err = _require_auth(event)
    if err:
        return err
    params = event.get("pathParameters") or {}
    job_id, run_id = params.get("job_id"), params.get("screening_run_id")
    if not job_id or not run_id:
        return _response(400, {"error": "job_id and screening_run_id path parameters are required."})
    try:
        application_ids = json.loads(event.get("body") or "{}").get("application_ids")
    except json.JSONDecodeError:
        return _response(400, {"error": "Request body must be valid JSON."})
    if (not isinstance(application_ids, list) or not application_ids or len(application_ids) > 50
            or any(not isinstance(value, str) or not value.strip() for value in application_ids)):
        return _response(400, {"error": "application_ids must contain 1 to 50 non-empty strings."})
    application_ids = list(dict.fromkeys(value.strip() for value in application_ids))

    from phase4.generators import generate_candidate_feedback, generate_hr_report
    from phase4.reconciler import reconcile_decision
    from phase4.schemas import JobRubric, ResumeEvaluation

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job or not job.get("tenant_id"):
            return _response(404, {"error": "Job not found."})
        tenant_id = job["tenant_id"]
        if not require_tenant_access(db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"):
            return _response(403, {"error": "You do not have admin access to this job's tenant.", "code": "FORBIDDEN"})
        run = db["screening_runs"].find_one({"_id": run_id, "job_id": job_id, "tenant_id": tenant_id})
        if not run or run.get("phase4_status") != "COMPLETED":
            return _response(409, {"error": "A completed Phase 4 screening run is required.", "code": "ASSESSMENT_NOT_COMPLETED"})
        rubric_data = job.get("rubric") or {}
        if rubric_data.get("status") != "APPROVED" or not rubric_data.get("version"):
            return _response(409, {"error": "The current job rubric is not approved.", "code": "RUBRIC_NOT_APPROVED"})
        rubric = JobRubric.model_validate(rubric_data)
        candidates = run.get("candidates") or []
        shortlisted_ids = {str(c.get("candidate_id")) for c in candidates if c.get("candidate_id")}
        reconciled, unchanged, failures = [], [], []
        now = _now_iso()

        for application_id in application_ids:
            app = db["applications"].find_one({"_id": application_id, "job_id": job_id, "tenant_id": tenant_id})
            if not app:
                failures.append({"application_id": application_id, "code": "NOT_FOUND"})
                continue
            if app.get("decision") not in (None, "", "UNDECIDED"):
                unchanged.append({"application_id": application_id, "code": "FINAL_DECISION_PRESERVED"})
                continue
            provenance = app.get("recommendation_provenance") or {}
            if (app.get("phase4_status") != "COMPLETED" or app.get("screening_run_id") != run_id
                    or provenance.get("screening_run_id") != run_id
                    or provenance.get("rubric_version") != rubric.version
                    or provenance.get("resume_version") != app.get("current_resume_version")):
                failures.append({"application_id": application_id, "code": "STALE_ASSESSMENT"})
                continue
            candidate_id = str(app.get("candidate_id") or application_id)
            review = db["phase4_review_queue"].find_one({
                "job_id": job_id, "tenant_id": tenant_id, "status": "NEEDS_REVIEW",
                "$or": [{"candidate_id": candidate_id}, {"resume_id": candidate_id}],
            })
            payload = (review or {}).get("payload") or {}
            if payload.get("application_id") != application_id:
                failures.append({"application_id": application_id, "code": "ASSESSMENT_MISMATCH"})
                continue
            try:
                evaluation = ResumeEvaluation.model_validate(payload["evaluation"])
            except (KeyError, ValueError, TypeError):
                failures.append({"application_id": application_id, "code": "ASSESSMENT_UNAVAILABLE"})
                continue
            candidate = next((c for c in candidates if c.get("application_id") == application_id or str(c.get("candidate_id")) == candidate_id), {})
            recon = reconcile_decision(candidate_id, candidate_id in shortlisted_ids, evaluation, rubric, candidate.get("rerank_rank"))
            if recon.recommendation == "NEEDS_REVIEW":
                if review:
                    db["phase4_review_queue"].update_one({"_id": review.get("_id")}, {"$set": {"reason": recon.reason, "flag_reasons": recon.flag_notes, "payload.reconciliation": recon.model_dump(), "updated_at": now}})
                unchanged.append({"application_id": application_id, "code": "STILL_REQUIRES_REVIEW", "reason": recon.reason})
                continue
            raw_decision = "SHORTLISTED" if recon.recommendation == "SHORTLIST" else "REJECTED"
            report = generate_hr_report(candidate_id, job_id, evaluation, rubric, recon, app.get("candidate_name"), application_id, candidate.get("rerank_rank"), candidate.get("rerank_score")).model_dump()
            recommendation = "RECOMMENDED_SHORTLIST" if raw_decision == "SHORTLISTED" else "RECOMMENDED_REJECT"
            report.update({"final_score": round(recon.weighted_score * 100, 1), "decision": raw_decision, "recommendation": recommendation, "recommendation_reason": recon.reason, "reconciliation": recon.model_dump(), "rubric_version": rubric.version})
            updates = {"recommendation": recommendation, "recommendation_source": "PHASE4_RECONCILIATION", "recommendation_reason": recon.reason, "reconciliation": recon.model_dump(), "hr_report": report, "review_status": None, "updated_at": now}
            if raw_decision == "REJECTED":
                updates["pending_candidate_feedback"] = generate_candidate_feedback(candidate_id, job_id, evaluation, rubric).model_dump()
            db["applications"].update_one({"_id": application_id, "job_id": job_id, "tenant_id": tenant_id}, {"$set": updates})
            if review:
                db["phase4_review_queue"].update_one({"_id": review.get("_id")}, {"$set": {"status": "RECONCILED", "reconciled_at": now, "reconciled_by": auth.user_sub, "payload.reconciliation": recon.model_dump()}})
            candidate.update({"recommendation": recommendation, "recommendation_reason": recon.reason, "reconciliation": recon.model_dump(), "assessment_status": "COMPLETED", "hr_report": report})
            reconciled.append({"application_id": application_id, "recommendation": recommendation, "reason": recon.reason})

        db["screening_runs"].update_one({"_id": run_id, "job_id": job_id, "tenant_id": tenant_id}, {"$set": {"candidates": candidates, "updated_at": now}})
    return _response(200, {"job_id": job_id, "screening_run_id": run_id, "reconciled": reconciled, "unchanged": unchanged, "failures": failures})


def _get_screening_results(event: dict) -> dict:
    """
    GET /jobs/{job_id}/screening-results  [PROTECTED — requires MEMBER role]
    Returns the latest screening run results for this job.

    Tenant isolation: resolves job → trusted tenant_id, then verifies caller
    is a member of that tenant before returning results.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]

        # Resolve the job's authoritative tenant — never trust the caller
        tenant_id = _resolve_job_tenant(db, job_id)
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        # Authorization: verify caller is MEMBER of the job's owning tenant
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        # Scoped query: filter by both job_id AND tenant_id
        run = db["screening_runs"].find_one(
            {"job_id": job_id, "tenant_id": tenant_id},
            {"_id": 0},
            sort=[("created_at", -1)],
        )

    if not run:
        return _response(404, {"error": "No screening run found for this job."})

    return _response(200, run)


# ─── Phase 4: Rubric, Explainability & Review Queue Handlers ──────────────────

def _post_job_rubric(event: dict) -> dict:
    """
    POST /jobs/{job_id}/rubric  [PROTECTED — requires ADMIN role]
    Generates a draft rubric from the job description using LLM.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job:
            return _response(404, {"error": f"Job {job_id} not found."})

        tenant_id = job.get("tenant_id")
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        jd_text = job.get("description", "")
        if not jd_text.strip():
            return _response(400, {"error": "Job description is empty. Cannot build rubric."})

        from phase4.llm_client import GroqClient
        from phase4.rubric_builder import build_rubric

        # Versioning: if rubric already APPROVED, automatically create next version (v2, v3, ...)
        current_status = job.get("rubric_status")
        current_rubric = job.get("rubric") or {}
        rubric_history = list(job.get("rubric_history") or [])

        version_to_build = "v1"
        if current_status == "APPROVED" or current_rubric.get("status") == "APPROVED":
            rubric_history.append(current_rubric)
            cur_ver = current_rubric.get("version", "v1")
            parts = cur_ver.split("v")
            version_to_build = f"v{int(parts[1]) + 1}" if len(parts) == 2 and parts[1].isdigit() else "v2"

        client_llm = GroqClient()
        rubric = build_rubric(jd_text=jd_text, jd_id=job_id, llm_client=client_llm, version=version_to_build)

        update_fields: dict[str, Any] = {
            "rubric": rubric.model_dump(),
            "rubric_status": "DRAFT",
            "rubric_updated_at": _now_iso(),
        }
        if rubric_history:
            update_fields["rubric_history"] = rubric_history

        db["jobs"].update_one(
            {"_id": job_id, "tenant_id": tenant_id},
            {"$set": update_fields}
        )

    return _response(200, rubric.model_dump())


def _get_job_rubric(event: dict) -> dict:
    """
    GET /jobs/{job_id}/rubric  [PROTECTED — requires MEMBER role]
    Returns the current rubric (DRAFT or APPROVED) for a job.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job:
            return _response(404, {"error": f"Job {job_id} not found."})

        tenant_id = job.get("tenant_id")
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        if "rubric" in job and job["rubric"]:
            return _response(200, job["rubric"])

        # Check local disk
        from phase4.rubric_builder import get_rubric
        disk_rubric = get_rubric(job_id)
        if disk_rubric:
            return _response(200, disk_rubric.model_dump())

    return _response(404, {"error": "No rubric found for this job. Call POST /jobs/{job_id}/rubric to generate one."})


def _post_approve_rubric(event: dict) -> dict:
    """
    POST /jobs/{job_id}/rubric/approve  [PROTECTED — requires ADMIN role]
    Approves the rubric, transitioning it to APPROVED status.
    Approved rubrics are immutable; modifications require creating a new rubric version.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    body = json.loads(event.get("body") or "{}") if event.get("body") else {}
    custom_criteria = body.get("criteria")

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job:
            return _response(404, {"error": f"Job {job_id} not found."})

        tenant_id = job.get("tenant_id")
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        from phase4.rubric_builder import approve_rubric, JobRubric

        # Immutability check: if already APPROVED, disallow modifying criteria
        if job.get("rubric_status") == "APPROVED" or (job.get("rubric") and job["rubric"].get("status") == "APPROVED"):
            current_criteria = (job.get("rubric") or {}).get("criteria", [])
            if custom_criteria and custom_criteria != current_criteria:
                return _response(409, {
                    "error": "Rubric is already APPROVED and immutable. Generate a new rubric version to modify criteria.",
                    "code": "RUBRIC_ALREADY_APPROVED",
                })
            return _response(200, job["rubric"])

        if "rubric" in job and job["rubric"]:
            rubric_dict = dict(job["rubric"])
            if custom_criteria:
                rubric_dict["criteria"] = custom_criteria
            rubric_obj = JobRubric.model_validate(rubric_dict)
            rubric_obj.status = "APPROVED"
            rubric_obj.approved_at = _now_iso()
            rubric_obj.approved_by = auth.user_sub

            db["jobs"].update_one(
                {"_id": job_id, "tenant_id": tenant_id},
                {"$set": {
                    "rubric": rubric_obj.model_dump(),
                    "rubric_status": "APPROVED",
                    "rubric_approved_at": rubric_obj.approved_at,
                    "rubric_approved_by": rubric_obj.approved_by,
                }}
            )
            try:
                approve_rubric(job_id, approved_by=auth.user_sub, custom_criteria=custom_criteria, version=rubric_obj.version)
            except Exception:
                pass
            return _response(200, rubric_obj.model_dump())
        else:
            try:
                approved = approve_rubric(job_id, approved_by=auth.user_sub, custom_criteria=custom_criteria)
                db["jobs"].update_one(
                    {"_id": job_id, "tenant_id": tenant_id},
                    {"$set": {
                        "rubric": approved.model_dump(),
                        "rubric_status": "APPROVED",
                        "rubric_approved_at": approved.approved_at,
                        "rubric_approved_by": approved.approved_by,
                    }}
                )
                return _response(200, approved.model_dump())
            except Exception as exc:
                return _response(400, {"error": f"Cannot approve rubric: {exc}"})


def _get_screening_status(event: dict) -> dict:
    """
    GET /jobs/{job_id}/screening-status  [PROTECTED — requires MEMBER role]
    Live dashboard widget returning screening counts, progress, daily budget, and ETA.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job:
            return _response(404, {"error": f"Job {job_id} not found."})

        tenant_id = job.get("tenant_id")
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        latest_run = db["screening_runs"].find_one(
            {"job_id": job_id, "tenant_id": tenant_id},
            sort=[("created_at", -1)],
        )

        total_apps = db["applications"].count_documents({"job_id": job_id, "tenant_id": tenant_id, "status": {"$ne": "ARCHIVED"}}) if hasattr(db["applications"], "count_documents") else 0
        indexed_apps = db["applications"].count_documents({"job_id": job_id, "tenant_id": tenant_id, "phase2_status": "INDEXED", "status": {"$ne": "ARCHIVED"}}) if hasattr(db["applications"], "count_documents") else 0

        from phase4.daily_budget import DailyBudget
        from phase4.review_queue import ReviewQueueManager

        budget_info = DailyBudget(mongo_db=db).get_budget_status()
        rq_mgr = ReviewQueueManager(mongo_db=db)
        db_items = rq_mgr.list_items(job_id=job_id, status="NEEDS_REVIEW", tenant_id=tenant_id)
        pending_review_count = len(db_items)

    shortlisted_target = job.get("final_shortlisted_candidates_count", 5)
    run_status = latest_run.get("status") if latest_run else "NOT_STARTED"
    candidate_count = latest_run.get("candidate_count", 0) if latest_run else 0
    phase2_count = latest_run.get("phase2_candidate_count", 0) if latest_run else 0

    return _response(200, {
        "job_id": job_id,
        "screening_run_status": run_status,
        "target_shortlisted_count": shortlisted_target,
        "candidates_shortlisted": candidate_count,
        "candidates_evaluated_phase2": phase2_count,
        "total_applications": total_apps,
        "indexed_applications": indexed_apps,
        "review_queue_pending": pending_review_count,
        "daily_budget": budget_info,
        "rubric_status": job.get("rubric_status", "NOT_CONFIGURED"),
    })


def _get_candidate_report(event: dict) -> dict:
    """
    GET /jobs/{job_id}/candidates/{candidate_id}/report  [PROTECTED — requires MEMBER role]
    Returns the comprehensive HR shortlist report for a candidate.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    path_params = event.get("pathParameters") or {}
    job_id = path_params.get("job_id")
    candidate_id = path_params.get("candidate_id")
    if not job_id or not candidate_id:
        return _response(400, {"error": "job_id and candidate_id path parameters are required."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})
        if not job:
            return _response(404, {"error": f"Job {job_id} not found."})

        tenant_id = job.get("tenant_id")
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        # Resolve an authoritative application before reading a report from
        # either storage source. This keeps the legacy disk filename scoped to
        # a real application in the authorized tenant and preserves ambiguity
        # protection for old candidate-id callers.
        application, app_error = _resolve_scoped_application(db, job_id, tenant_id, candidate_id)
        if app_error:
            return app_error

        report_candidate_id = application.get("candidate_id")
        json_path = _legacy_report_path(job_id, report_candidate_id) if report_candidate_id else None
        if json_path and json_path.is_file():
            try:
                with open(json_path, "r", encoding="utf-8") as f:
                    local_report = json.load(f)
                if _report_matches_application(local_report, job_id, application):
                    return _response(200, local_report)
                logger.warning("Ignoring local report with invalid provenance for job %s.", job_id)
            except (OSError, json.JSONDecodeError) as exc:
                logger.warning("Unable to read local report for job %s: %s", job_id, exc)

        stored_report = application.get("hr_report")
        if _report_matches_application(stored_report, job_id, application):
            return _response(200, stored_report)

        run = db["screening_runs"].find_one(
            {"job_id": job_id, "tenant_id": tenant_id, "status": "COMPLETED"},
            sort=[("completed_at", -1)],
        )
        if run and "candidates" in run:
            for cand in run["candidates"]:
                app_ids = {str(value) for value in (application.get("_id"), application.get("application_id")) if value is not None}
                candidate_matches_application = (
                    str(cand.get("application_id")) in app_ids
                    if cand.get("application_id") is not None
                    else cand.get("candidate_id") == report_candidate_id
                )
                if candidate_matches_application:
                    if _report_matches_application(cand.get("hr_report"), job_id, application):
                        return _response(200, cand["hr_report"])
                    # Phase 2/3 explanations are not HR reports, but are kept
                    # available for the same verified application as before.
                    if "explanation" in cand:
                        return _response(200, cand["explanation"])

    return _response(404, {"error": f"Report not found for candidate {candidate_id} in job {job_id}."})


def _get_review_queue(event: dict) -> dict:
    """
    GET /jobs/{job_id}/review-queue  [PROTECTED — requires MEMBER role in owning tenant]
    Lists items requiring human recruiter review for a job.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    status_filter = (event.get("queryStringParameters") or {}).get("status", "NEEDS_REVIEW")

    try:
        with _get_mongo() as client:
            db = client[MONGODB_DATABASE]
            job = db["jobs"].find_one({"_id": job_id})
            if not job:
                return _response(404, {"error": f"Job {job_id} not found."})

            tenant_id = job.get("tenant_id")
            if not tenant_id:
                return _response(404, {"error": "Job not found."})

            membership = require_tenant_access(
                db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
            )
            if not membership:
                return _response(403, {
                    "error": "You do not have access to this job's tenant.",
                    "code": "FORBIDDEN",
                })

            from phase4.review_queue import ReviewQueueManager
            rq_mgr = ReviewQueueManager(mongo_db=db)
            items = rq_mgr.list_items(job_id=job_id, status=status_filter, tenant_id=tenant_id)

        return _response(200, {
            "job_id": job_id,
            "count": len(items),
            "items": [item.model_dump() for item in items],
        })
    except Exception as exc:
        logger.warning("MongoDB access failed in _get_review_queue: %s", exc)
        return _response(503, {
            "error": "Review queue is temporarily unavailable.",
            "code": "REVIEW_QUEUE_UNAVAILABLE",
        })


def _post_review_queue_action(event: dict) -> dict:
    """
    POST /jobs/{job_id}/review-queue/{candidate_id}/action  [PROTECTED — action-specific role in owning tenant]
    Resolves a review item with action: promote | confirm_reject | fix_rubric.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    path_params = event.get("pathParameters") or {}
    job_id = path_params.get("job_id")
    candidate_id = path_params.get("candidate_id")
    if not job_id or not candidate_id:
        return _response(400, {"error": "job_id and candidate_id path parameters are required."})

    body = json.loads(event.get("body") or "{}") if event.get("body") else {}
    action = body.get("action")
    if action not in ("promote", "confirm_reject", "fix_rubric"):
        return _response(400, {"error": "Field 'action' must be one of: promote, confirm_reject, fix_rubric."})

    notes = body.get("notes")

    try:
        with _get_mongo() as client:
            db = client[MONGODB_DATABASE]
            job = db["jobs"].find_one({"_id": job_id})
            if not job:
                return _response(404, {"error": f"Job {job_id} not found."})

            tenant_id = job.get("tenant_id")
            if not tenant_id:
                return _response(404, {"error": "Job not found."})

            required_role = "ADMIN" if action in ("promote", "confirm_reject") else "MEMBER"
            membership = require_tenant_access(
                db["tenant_memberships"], auth, tenant_id, minimum_role=required_role
            )
            if not membership:
                return _response(403, {
                    "error": "You do not have permission to perform this review action.",
                    "code": "FORBIDDEN",
                })

            from phase4.review_queue import ReviewQueueManager
            rq_mgr = ReviewQueueManager(mongo_db=db)
            resolved = rq_mgr.resolve(
                resume_id=candidate_id,
                action=action,
                notes=notes,
                resolved_by=auth.user_sub,
                job_id=job_id,
                tenant_id=tenant_id,
            )

            # Synchronize application decision status in MongoDB
            if action in ("promote", "confirm_reject"):
                target_decision = "SHORTLISTED" if action == "promote" else "REJECTED"
                app_filter = {
                    "$or": [{"candidate_id": candidate_id}, {"_id": candidate_id}],
                    "job_id": job_id,
                }
                if tenant_id:
                    app_filter["tenant_id"] = tenant_id

                app_updates = {
                    "decision": target_decision,
                    "status": target_decision,
                    "decision_status": target_decision,
                    "updated_at": _now_iso(),
                }

                if action == "confirm_reject":
                    try:
                        from phase4.generators import generate_candidate_feedback
                        from phase4.schemas import ResumeEvaluation, JobRubric

                        eval_data = None
                        if resolved and getattr(resolved, "payload", None) and "evaluation" in resolved.payload:
                            eval_data = resolved.payload["evaluation"]

                        app_doc = db["applications"].find_one(app_filter)
                        rubric_obj = None
                        if job and job.get("rubric"):
                            rubric_obj = JobRubric.model_validate(job["rubric"])

                        if app_doc and app_doc.get("pending_candidate_feedback"):
                            # Publish the already-generated, candidate-safe
                            # feedback only after an authorized final rejection.
                            app_updates["candidate_feedback"] = app_doc["pending_candidate_feedback"]
                            app_updates["pending_candidate_feedback"] = None
                        elif eval_data and rubric_obj:
                            eval_obj = ResumeEvaluation.model_validate(eval_data)
                            fb_obj = generate_candidate_feedback(
                                resume_id=candidate_id,
                                job_id=job_id,
                                evaluation=eval_obj,
                                rubric=rubric_obj,
                            )
                            app_updates["candidate_feedback"] = fb_obj.model_dump()
                        elif app_doc and app_doc.get("hr_report"):
                            hr_rep = app_doc["hr_report"]
                            gaps = [
                                m["description"] for m in hr_rep.get("match_matrix", [])
                                if m.get("status") in ("not_evidenced", "partial") and m.get("type") == "must"
                            ]
                            if not gaps:
                                gaps = [g.split("] ")[-1].split(" - ")[0] for g in hr_rep.get("gaps", [])][:3]
                            what_showed = "Your resume highlights commendable foundational technical skills and professional background."
                            actionable = (
                                "When tailoring your resume for future opportunities, consider adding bullet points detailing "
                                "the architecture, specific tools used, and measurable business outcomes for your most impactful projects."
                            )
                            gaps_list = gaps[:3] if gaps else ["Specific core technical requirements for this role"]
                            feedback_md = (
                                f"# Application Feedback\n\n"
                                f"Thank you for taking the time to apply for role `{job_id}`.\n\n"
                                f"{what_showed}\n\n"
                                f"### Areas for Enhancement\n"
                                f"For this specific position, the technical review looked for explicit evidence in the following key areas:\n"
                                + "\n".join(f"- {g}" for g in gaps_list) + "\n\n"
                                f"### Recommendation\n{actionable}\n\n"
                                f"We wish you the very best in your career journey and future applications."
                            )
                            app_updates["candidate_feedback"] = {
                                "resume_id": candidate_id,
                                "job_id": job_id,
                                "what_resume_showed": what_showed,
                                "gaps": gaps_list,
                                "actionable_suggestion": actionable,
                                "feedback_markdown": feedback_md,
                            }
                    except Exception as fb_err:
                        logger.warning("Failed to generate candidate feedback on confirm_reject: %s", fb_err)

                db["applications"].update_many(
                    app_filter,
                    {"$set": app_updates}
                )

            return _response(200, resolved.model_dump())
    except KeyError:
        return _response(404, {"error": f"Candidate {candidate_id} not found in review queue."})
    except Exception as exc:
        logger.warning("MongoDB access failed in _post_review_queue_action: %s", exc)
        return _response(503, {
            "error": "Review queue is temporarily unavailable.",
            "code": "REVIEW_QUEUE_UNAVAILABLE",
        })


def _get_candidate_feedback(event: dict, owned_candidate_sub: Optional[str] = None) -> dict:
    """
    GET /jobs/{job_id}/applications/{application_id}/feedback  [PUBLIC — Candidate Portal with access token or Recruiter JWT]
    Returns constructive candidate feedback ONLY when an authoritative decision has confirmed REJECTED status.
    Guards:
      1. Validates candidate access token (X-Application-Token header or ?token=) or recruiter JWT.
      2. Ensures authoritative decision integrity (UNDECIDED / in-review returns 409).
      3. SHORTLISTED candidates receive congratulatory status, never rejection feedback.
      4. Strips internal scores, ranks, rubric weights, and recruiter reports from payload.
    """
    path_params = event.get("pathParameters") or {}
    job_id = path_params.get("job_id")
    application_id = path_params.get("application_id")
    if not application_id:
        return _response(400, {"error": "application_id path parameter is required."})
    if not job_id and not owned_candidate_sub:
        return _response(400, {"error": "job_id and application_id path parameters are required."})

    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    candidate_token = (
        headers.get("x-application-token")
        or headers.get("x-candidate-token")
        or (event.get("queryStringParameters") or {}).get("token")
        or (event.get("queryStringParameters") or {}).get("access_token")
    )
    if not owned_candidate_sub and not candidate_token and headers.get("authorization", "").startswith("Bearer "):
        token_part = headers["authorization"].split("Bearer ", 1)[1].strip()
        if not token_part.startswith("eyJ"):  # Not a JWT
            candidate_token = token_part

    recruiter_auth = None
    if not owned_candidate_sub and not candidate_token:
        recruiter_auth, _ = _require_auth(event)

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        query = {"_id": application_id}
        if owned_candidate_sub:
            query["candidate_user_sub"] = owned_candidate_sub
        if job_id:
            query["job_id"] = job_id
        app = db["applications"].find_one(query)
        if not app:
            return _response(404, {"error": "Application not found."})
        job_id = app.get("job_id")

        tenant_id = app.get("tenant_id")

        # Credential Verification
        is_authorized = False
        if owned_candidate_sub:
            is_authorized = True
        elif recruiter_auth and tenant_id:
            membership = require_tenant_access(
                db["tenant_memberships"], recruiter_auth, tenant_id, minimum_role="MEMBER"
            )
            if membership:
                is_authorized = True

        expected_hash = app.get("candidate_access_token_hash")
        if not is_authorized and candidate_token:
            if expected_hash:
                provided_hash = hashlib.sha256(candidate_token.strip().encode("utf-8")).hexdigest()
                if hmac.compare_digest(provided_hash, expected_hash):
                    is_authorized = True
            else:
                # Legacy app without stored token hash
                is_authorized = True

        if not is_authorized:
            if candidate_token:
                return _response(403, {"error": "Forbidden: Invalid application access token.", "code": "INVALID_TOKEN"})
            return _response(401, {
                "error": "Unauthorized: Valid candidate access token (X-Application-Token) or recruiter credentials required.",
                "code": "AUTHENTICATION_REQUIRED",
            })

        # Decision Integrity Guard
        decision = app.get("decision")
        if not decision:
            decision = "REJECTED" if "candidate_feedback" in app else app.get("status")

        if decision == "SHORTLISTED":
            return _response(200, {
                "application_id": application_id,
                "job_id": job_id,
                "decision": "SHORTLISTED",
                "decision_status": "SHORTLISTED",
                "message": "Congratulations! Your application has been shortlisted for further consideration.",
            })

        if decision not in ("REJECTED", "CONFIRMED_REJECT"):
            return _response(409, {
                "application_id": application_id,
                "job_id": job_id,
                "decision": decision or "UNDECIDED",
                "decision_status": decision or "UNDECIDED",
                "message": "Application review is still underway. Constructive feedback will be published once an authoritative decision is confirmed.",
                "code": "DECISION_PENDING",
            })

        # Confirmed REJECTED — return strictly sanitized candidate feedback
        from phase4.privacy import sanitize_candidate_feedback

        raw_feedback_text = None
        if "candidate_feedback" in app:
            fb = app["candidate_feedback"]
            if isinstance(fb, dict):
                raw_feedback_text = fb.get("feedback_markdown") or fb.get("feedback_text")
                if not raw_feedback_text and "gaps" in fb:
                    raw_feedback_text = f"## Strengths\n{fb.get('what_resume_showed', '')}\n\n## Areas for Growth\n" + "\n".join(f"- {g}" for g in fb.get("gaps", []))
            elif isinstance(fb, str):
                raw_feedback_text = fb

        if not raw_feedback_text:
            from phase4 import config
            fb_path = config.FEEDBACK_DIR / f"{application_id}.md"
            if fb_path.exists():
                try:
                    raw_feedback_text = fb_path.read_text(encoding="utf-8")
                except Exception:
                    pass

        if not raw_feedback_text and app.get("hr_report"):
            try:
                hr_rep = app["hr_report"]
                gaps = [
                    m["description"] for m in hr_rep.get("match_matrix", [])
                    if m.get("status") in ("not_evidenced", "partial") and m.get("type") == "must"
                ]
                if not gaps:
                    gaps = [g.split("] ")[-1].split(" - ")[0] for g in hr_rep.get("gaps", [])][:3]
                what_showed = "Your resume highlights commendable foundational technical skills and professional background."
                actionable = (
                    "When tailoring your resume for future opportunities, consider adding bullet points detailing "
                    "the architecture, specific tools used, and measurable business outcomes for your most impactful projects."
                )
                gaps_list = gaps[:3] if gaps else ["Specific core technical requirements for this role"]
                raw_feedback_text = (
                    f"# Application Feedback\n\n"
                    f"Thank you for taking the time to apply for role `{job_id}`.\n\n"
                    f"{what_showed}\n\n"
                    f"### Areas for Enhancement\n"
                    f"For this specific position, the technical review looked for explicit evidence in the following key areas:\n"
                    + "\n".join(f"- {g}" for g in gaps_list) + "\n\n"
                    f"### Recommendation\n{actionable}\n\n"
                    f"We wish you the very best in your career journey and future applications."
                )
                fb_cache = {
                    "resume_id": app.get("candidate_id") or application_id,
                    "job_id": job_id,
                    "what_resume_showed": what_showed,
                    "gaps": gaps_list,
                    "actionable_suggestion": actionable,
                    "feedback_markdown": raw_feedback_text,
                }
                app["candidate_feedback"] = fb_cache
                db["applications"].update_one(
                    {"_id": app["_id"]},
                    {"$set": {"candidate_feedback": fb_cache, "updated_at": _now_iso()}}
                )
            except Exception as synth_err:
                logger.warning("Feedback on-the-fly synthesis failed: %s", synth_err)

        if not raw_feedback_text:
            return _response(404, {"error": "Feedback content not yet generated for this rejected application."})

        sanitized_feedback = sanitize_candidate_feedback(raw_feedback_text)
        payload = {
            "application_id": application_id,
            "job_id": job_id,
            "decision": "REJECTED",
            "decision_status": "REJECTED",
            "feedback": sanitized_feedback,
            "feedback_markdown": sanitized_feedback,
        }
        if isinstance(app.get("candidate_feedback"), dict):
            if "gaps" in app["candidate_feedback"]:
                payload["gaps"] = app["candidate_feedback"]["gaps"]
            if "what_resume_showed" in app["candidate_feedback"]:
                payload["what_resume_showed"] = app["candidate_feedback"]["what_resume_showed"]
        return _response(200, payload)


def _get_owned_candidate_feedback(event: dict) -> dict:
    """Candidate feedback by verified application ownership; no access token required."""
    auth, err = _require_auth(event)
    if err:
        return err
    return _get_candidate_feedback(event, owned_candidate_sub=auth.user_sub)


def _get_me(event: dict) -> dict:
    """
    GET /me  [PROTECTED — requires valid JWT]
    Returns the authenticated user's identity and list of tenant memberships.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        memberships = list(db["tenant_memberships"].find({"user_sub": auth.user_sub}, {"_id": 0}))

        tenants_list = []
        for m in memberships:
            tid = m["tenant_id"]
            tenant_doc = db["tenants"].find_one({"_id": tid}, {"name": 1, "status": 1})
            tenants_list.append({
                "tenant_id": tid,
                "name": tenant_doc.get("name", "Unknown") if tenant_doc else "Unknown",
                "role": m.get("role", "MEMBER"),
                "status": tenant_doc.get("status", "ACTIVE") if tenant_doc else "INACTIVE",
            })

    return _response(200, {
        "user_sub": auth.user_sub,
        "email": auth.email,
        "username": auth.username,
        "tenants": tenants_list,
    })


def _get_public_job(event: dict) -> dict:
    """
    GET /jobs/{job_id}  [PUBLIC — Candidate Portal]
    Returns public job posting details without revealing tenant or internal data.
    """
    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        job = db["jobs"].find_one({"_id": job_id})

    if not job:
        return _response(404, {"error": "Job not found."})

    return _response(200, {
        "job_id": job.get("job_id", job.get("_id")),
        "title": job.get("title", ""),
        "description": job.get("description", ""),
        "status": job.get("status", "OPEN"),
        "created_at": job.get("created_at"),
    })


def _patch_job(event: dict) -> dict:
    """
    PATCH /jobs/{job_id}  [PROTECTED — requires ADMIN role in owning tenant]
    Updates job title, description, or status (OPEN / CLOSED).
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    body = json.loads(event.get("body") or "{}")
    allowed_fields = [
        "title",
        "description",
        "status",
        "final_shortlisted_candidates_count",
        "shortlisted_candidates_count",
        "shortlisted_count",
    ]
    update_data = {}

    for field in allowed_fields:
        if field in body:
            val = body[field]
            if field == "status" and val not in ["OPEN", "CLOSED", "ARCHIVED"]:
                return _response(400, {
                    "error": "Field 'status' must be 'OPEN', 'CLOSED', or 'ARCHIVED'.",
                    "code": "INVALID_STATUS",
                })
            if field == "title" and not str(val).strip():
                return _response(400, {"error": "Field 'title' cannot be empty."})
            if field in ["final_shortlisted_candidates_count", "shortlisted_candidates_count", "shortlisted_count"]:
                try:
                    c_val = int(val)
                    if c_val <= 0:
                        return _response(400, {"error": "Field 'final_shortlisted_candidates_count' must be a positive integer."})
                    update_data["final_shortlisted_candidates_count"] = c_val
                except (ValueError, TypeError):
                    return _response(400, {"error": "Field 'final_shortlisted_candidates_count' must be a valid integer."})
                continue
            update_data[field] = val.strip() if isinstance(val, str) else val

    if not update_data:
        return _response(400, {
            "error": "At least one of 'title', 'description', 'status', or 'final_shortlisted_candidates_count' must be provided.",
        })

    update_data["updated_at"] = _now_iso()

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        tenant_id = _resolve_job_tenant(db, job_id)
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        db["jobs"].update_one({"_id": job_id}, {"$set": update_data})
        updated_job = db["jobs"].find_one({"_id": job_id}, {"_id": 0})

    return _response(200, updated_job)


def _get_applications(event: dict) -> dict:
    """
    GET /jobs/{job_id}/applications  [PROTECTED — requires MEMBER role in owning tenant]
    Lists applications for the job with pagination and optional status filter.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    qs = event.get("queryStringParameters") or {}
    try:
        limit = min(max(int(qs.get("limit", 50)), 1), 100)
        skip = max(int(qs.get("skip", 0)), 0)
    except ValueError:
        return _response(400, {"error": "Parameters 'limit' and 'skip' must be valid integers."})

    status_filter = qs.get("status")

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        tenant_id = _resolve_job_tenant(db, job_id)
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        query: dict[str, Any] = {"job_id": job_id, "tenant_id": tenant_id}
        if status_filter:
            query["status"] = status_filter

        total = db["applications"].count_documents(query)
        cursor = db["applications"].find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit)
        apps = list(cursor)

    return _response(200, {
        "job_id": job_id,
        "total": total,
        "limit": limit,
        "skip": skip,
        "applications": apps,
    })


def _get_application(event: dict) -> dict:
    """
    GET /jobs/{job_id}/applications/{application_id}  [PROTECTED — requires MEMBER role]
    Returns single application detail and resume processing status.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    params = event.get("pathParameters") or {}
    job_id = params.get("job_id")
    app_id = params.get("application_id")
    if not job_id or not app_id:
        return _response(400, {"error": "job_id and application_id path parameters required."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        tenant_id = _resolve_job_tenant(db, job_id)
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        app = db["applications"].find_one(
            {"_id": app_id, "job_id": job_id, "tenant_id": tenant_id},
            {"_id": 0},
        )

    if not app:
        return _response(404, {"error": "Application not found."})

    return _response(200, app)


def _get_screening_run_by_id(event: dict) -> dict:
    """
    GET /screening-runs/{screening_run_id}  [PROTECTED — requires MEMBER role in owning tenant]
    Returns screening run details by run ID.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    run_id = (event.get("pathParameters") or {}).get("screening_run_id")
    if not run_id:
        return _response(400, {"error": "screening_run_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        run = db["screening_runs"].find_one({"_id": run_id}, {"_id": 0})
        if not run:
            return _response(404, {"error": "Screening run not found."})

        tenant_id = run.get("tenant_id")
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this screening run's tenant.",
                "code": "FORBIDDEN",
            })

    return _response(200, run)


def _get_tenant_members(event: dict) -> dict:
    """
    GET /tenants/{tenant_id}/members  [PROTECTED — requires MEMBER role]
    Returns members of the tenant.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    tenant_id = (event.get("pathParameters") or {}).get("tenant_id")
    if not tenant_id:
        return _response(400, {"error": "tenant_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this tenant.",
                "code": "FORBIDDEN",
            })

        members = list(db["tenant_memberships"].find({"tenant_id": tenant_id}, {"_id": 0}))

    return _response(200, {"tenant_id": tenant_id, "members": members})


def _post_tenant_member(event: dict) -> dict:
    """
    POST /tenants/{tenant_id}/members  [PROTECTED — requires ADMIN role]
    Adds or updates a member's role in the tenant.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    tenant_id = (event.get("pathParameters") or {}).get("tenant_id")
    if not tenant_id:
        return _response(400, {"error": "tenant_id path parameter missing."})

    body = json.loads(event.get("body") or "{}")
    user_sub = body.get("user_sub", "").strip()
    role = body.get("role", "MEMBER").strip().upper()

    if not user_sub:
        return _response(400, {"error": "Field 'user_sub' is required."})
    if role not in ["MEMBER", "ADMIN"]:
        return _response(400, {"error": "Field 'role' must be 'MEMBER' or 'ADMIN'."})

    now = _now_iso()

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this tenant.",
                "code": "FORBIDDEN",
            })

        member_id = f"{user_sub}:{tenant_id}"
        db["tenant_memberships"].update_one(
            {"_id": member_id},
            {
                "$set": {
                    "user_sub": user_sub,
                    "tenant_id": tenant_id,
                    "role": role,
                    "updated_at": now,
                },
                "$setOnInsert": {
                    "created_at": now,
                },
            },
            upsert=True,
        )

    return _response(201, {
        "tenant_id": tenant_id,
        "user_sub": user_sub,
        "role": role,
    })


def _get_candidate_application_status(event: dict) -> dict:
    """
    GET /jobs/{job_id}/applications/{application_id}/status  [PUBLIC — Candidate Portal]
    Returns applicant's processing status without exposing recruiter or candidate PII.
    """
    params = event.get("pathParameters") or {}
    job_id = params.get("job_id")
    app_id = params.get("application_id")
    if not job_id or not app_id:
        return _response(400, {"error": "job_id and application_id path parameters required."})

    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    candidate_token = headers.get("x-application-token") or headers.get("x-candidate-token")
    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        app = db["applications"].find_one({"_id": app_id, "job_id": job_id})

    if not app:
        return _response(404, {"error": "Application not found."})
    expected_hash = app.get("candidate_access_token_hash")
    if not candidate_token:
        return _response(401, {"error": "Application access token required.", "code": "AUTHENTICATION_REQUIRED"})
    if not expected_hash or not hmac.compare_digest(
        hashlib.sha256(candidate_token.strip().encode("utf-8")).hexdigest(), expected_hash
    ):
        return _response(403, {"error": "Forbidden: Invalid application access token.", "code": "INVALID_TOKEN"})

    return _response(200, {
        "application_id": app_id,
        "job_id": job_id,
        "status": app.get("status", "PENDING_UPLOAD"),
        "phase1_status": app.get("phase1_status", "NOT_STARTED"),
        "phase2_status": app.get("phase2_status", "NOT_STARTED"),
        "s3_uploaded": bool(app.get("s3_resume_key")),
        "created_at": app.get("created_at"),
    })


def _candidate_safe_application(app: dict, job_doc: Optional[dict] = None) -> dict:
    """Explicit candidate response allowlist; never return recruiter/private fields."""
    job_doc = job_doc or {}
    decision = app.get("decision") or app.get("status", "UNDECIDED")
    return {
        "application_id": app.get("application_id", app.get("_id")),
        "job_id": app.get("job_id"),
        "job_title": job_doc.get("title", "Role Application"),
        "location": job_doc.get("location"),
        "tenant_name": job_doc.get("tenant_name", "Hiring Company"),
        "candidate_name": app.get("candidate_name", ""),
        "status": app.get("status", "PENDING_UPLOAD"),
        "decision": decision,
        "phase1_status": app.get("phase1_status", "NOT_STARTED"),
        "phase2_status": app.get("phase2_status", "NOT_STARTED"),
        "phase3_status": app.get("phase3_status", "NOT_STARTED"),
        "phase4_status": app.get("phase4_status", "NOT_STARTED"),
        "created_at": app.get("created_at"),
        "updated_at": app.get("updated_at"),
        "has_feedback": bool(app.get("candidate_feedback") or decision in ("SHORTLISTED", "REJECTED", "CONFIRMED_REJECT")),
    }


def _get_candidate_application(event: dict) -> dict:
    """Return one application only when its verified Cognito owner matches."""
    auth, err = _require_auth(event)
    if err:
        return err
    application_id = (event.get("pathParameters") or {}).get("application_id")
    if not application_id:
        return _response(400, {"error": "application_id path parameter required."})
    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        app = db["applications"].find_one({"_id": application_id, "candidate_user_sub": auth.user_sub})
        if not app:
            return _response(404, {"error": "Application not found."})
        job = db["jobs"].find_one({"_id": app.get("job_id")}, {"title": 1, "location": 1}) or {}
    return _response(200, _candidate_safe_application(app, job))


def _delete_job(event: dict) -> dict:
    """
    DELETE /jobs/{job_id}  [PROTECTED — requires ADMIN role in owning tenant]
    Safely archives a job (soft delete) to preserve application and screening audit trails.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    job_id = (event.get("pathParameters") or {}).get("job_id")
    if not job_id:
        return _response(400, {"error": "job_id path parameter missing."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        tenant_id = _resolve_job_tenant(db, job_id)
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        db["jobs"].update_one(
            {"_id": job_id},
            {"$set": {"status": "ARCHIVED", "updated_at": _now_iso()}},
        )

    return _response(200, {
        "job_id": job_id,
        "status": "ARCHIVED",
        "message": "Job successfully archived.",
    })


def _delete_application(event: dict) -> dict:
    """
    DELETE /jobs/{job_id}/applications/{application_id}  [PROTECTED — requires MEMBER role]
    Safely archives an application (soft delete) while preserving audit logs.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    params = event.get("pathParameters") or {}
    job_id = params.get("job_id")
    app_id = params.get("application_id")
    if not job_id or not app_id:
        return _response(400, {"error": "job_id and application_id path parameters required."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        tenant_id = _resolve_job_tenant(db, job_id)
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        res = db["applications"].update_one(
            {"_id": app_id, "job_id": job_id, "tenant_id": tenant_id},
            {"$set": {"status": "ARCHIVED", "updated_at": _now_iso()}},
        )
        if res.matched_count == 0:
            return _response(404, {"error": "Application not found."})

    return _response(200, {
        "application_id": app_id,
        "status": "ARCHIVED",
        "message": "Application successfully archived.",
    })


def _delete_tenant_member(event: dict) -> dict:
    """
    DELETE /tenants/{tenant_id}/members/{user_sub}  [PROTECTED — requires ADMIN role]
    Revokes a user's membership in the tenant organization.
    Guards against revoking the sole remaining administrator.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    params = event.get("pathParameters") or {}
    tenant_id = params.get("tenant_id")
    target_sub = params.get("user_sub")
    if not tenant_id or not target_sub:
        return _response(400, {"error": "tenant_id and user_sub path parameters required."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="ADMIN"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have admin access to this tenant.",
                "code": "FORBIDDEN",
            })

        target_membership = db["tenant_memberships"].find_one(
            {"user_sub": target_sub, "tenant_id": tenant_id}
        )
        if not target_membership:
            return _response(404, {"error": "Membership not found."})

        if target_membership.get("role") == "ADMIN":
            admin_count = db["tenant_memberships"].count_documents(
                {"tenant_id": tenant_id, "role": "ADMIN"}
            )
            if admin_count <= 1:
                return _response(400, {
                    "error": "Cannot revoke membership: this user is the sole administrator of the tenant.",
                    "code": "LAST_ADMIN_PROTECTION",
                })

        db["tenant_memberships"].delete_one({"user_sub": target_sub, "tenant_id": tenant_id})

    return _response(200, {
        "tenant_id": tenant_id,
        "user_sub": target_sub,
        "message": "Membership revoked successfully.",
    })




def _get_public_jobs(event: dict) -> dict:
    """
    GET /jobs  [PUBLIC — Candidate Marketplace]
    Returns all published, open job requisitions across participating tenants.
    Strips internal tenant operational details, notes, weights, and rubrics.
    """
    qs = event.get("queryStringParameters") or {}
    search_q = (qs.get("q") or qs.get("search") or "").strip()
    try:
        limit = min(max(int(qs.get("limit", 20)), 1), 50)
        skip = max(int(qs.get("skip", 0)), 0)
    except (TypeError, ValueError):
        return _response(400, {
            "error": "Parameters 'limit' and 'skip' must be valid integers.",
        })

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        query: dict = {"status": "OPEN"}
        if search_q:
            # The search value is escaped so it remains a literal case-insensitive
            # match rather than becoming caller-controlled regular-expression code.
            search_pattern = re.escape(search_q)
            query["$or"] = [
                {"title": {"$regex": search_pattern, "$options": "i"}},
                {"description": {"$regex": search_pattern, "$options": "i"}},
            ]
        total = db["jobs"].count_documents(query)
        raw_jobs = list(
            db["jobs"].find(query).sort("created_at", -1).skip(skip).limit(limit)
        )

        tenant_cache = {}
        enriched_jobs = []
        for j in raw_jobs:
            title = j.get("title", "")
            desc = j.get("description", "")
            tid = j.get("tenant_id")
            tenant_name = "Hiring Company"
            if tid:
                if tid not in tenant_cache:
                    t_doc = db["tenants"].find_one({"_id": tid}, {"name": 1})
                    tenant_cache[tid] = t_doc.get("name", "Hiring Company") if t_doc else "Hiring Company"
                tenant_name = tenant_cache[tid]

            enriched_jobs.append({
                "job_id": j.get("job_id", j.get("_id")),
                "title": title,
                "description": desc,
                "location": j.get("location"),
                "status": j.get("status", "OPEN"),
                "created_at": j.get("created_at"),
                "tenant_name": tenant_name,
            })

    return _response(200, {
        "jobs": enriched_jobs,
        "total": total,
        "limit": limit,
        "skip": skip,
    })


def _get_candidate_applications(event: dict) -> dict:
    """
    GET /candidate/applications  [PROTECTED — Authenticated Candidate]
    Returns only the applications belonging to the verified Cognito sub.
    Never exposes another candidate's applications or recruiter private reports.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    qs = event.get("queryStringParameters") or {}
    try:
        limit = min(max(int(qs.get("limit", 20)), 1), 100)
        skip = max(int(qs.get("skip", 0)), 0)
    except (TypeError, ValueError):
        return _response(400, {"error": "Parameters 'limit' and 'skip' must be valid integers."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        query = {"candidate_user_sub": auth.user_sub}
        total = db["applications"].count_documents(query)
        raw_apps = list(db["applications"].find(query).sort("created_at", -1).skip(skip).limit(limit))

        results = []
        for app in raw_apps:
            job_id = app.get("job_id")
            job_doc = db["jobs"].find_one({"_id": job_id}, {"title": 1, "location": 1, "status": 1, "tenant_id": 1}) or {}
            
            tid = app.get("tenant_id") or job_doc.get("tenant_id")
            tenant_name = "Hiring Company"
            if tid:
                t_doc = db["tenants"].find_one({"_id": tid}, {"name": 1})
                if t_doc and t_doc.get("name"):
                    tenant_name = t_doc["name"]

            job_doc["tenant_name"] = tenant_name
            results.append(_candidate_safe_application(app, job_doc))

    return _response(200, {"applications": results, "total": total, "limit": limit, "skip": skip})


def _get_resume_download_url(event: dict) -> dict:
    """
    GET /jobs/{job_id}/candidates/{candidate_id}/resume-url  [PROTECTED — requires MEMBER role in owning tenant]
    Generates a secure, temporary presigned S3 GET URL to download/view the candidate's PDF.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    params = event.get("pathParameters") or {}
    job_id = params.get("job_id")
    candidate_id = params.get("candidate_id")
    if not job_id or not candidate_id:
        return _response(400, {"error": "job_id and candidate_id path parameters are required."})

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        tenant_id = _resolve_job_tenant(db, job_id)
        if not tenant_id:
            return _response(404, {"error": "Job not found."})

        membership = require_tenant_access(
            db["tenant_memberships"], auth, tenant_id, minimum_role="MEMBER"
        )
        if not membership:
            return _response(403, {
                "error": "You do not have access to this job's tenant.",
                "code": "FORBIDDEN",
            })

        # Application IDs are unique and are preferred by current clients.  Older
        # callers may still send candidate_id, which was historically derived from
        # a display name and is not globally unique; reject ambiguous matches rather
        # than selecting an arbitrary candidate's resume.
        app_scope = {"job_id": job_id, "tenant_id": tenant_id}
        app = db["applications"].find_one({**app_scope, "_id": candidate_id})
        if not app:
            app = db["applications"].find_one({**app_scope, "application_id": candidate_id})
        if not app:
            candidate_matches = list(
                db["applications"].find({**app_scope, "candidate_id": candidate_id}).limit(2)
            )
            if len(candidate_matches) > 1:
                return _response(409, {
                    "error": "Candidate identifier is ambiguous; use application_id.",
                    "code": "AMBIGUOUS_CANDIDATE_ID",
                })
            app = candidate_matches[0] if candidate_matches else None
        if not app:
            return _response(404, {"error": "Candidate application not found."})

        s3_key = app.get("s3_resume_key")
        if not s3_key:
            return _response(404, {"error": "No resume file recorded for this application."})

        s3 = boto3.client("s3")
        presigned_url = s3.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": S3_BUCKET,
                "Key": s3_key,
                "ResponseContentType": "application/pdf",
            },
            ExpiresIn=900,
        )

    return _response(200, {
        "job_id": job_id,
        "candidate_id": app.get("candidate_id", candidate_id),
        "application_id": app.get("application_id", app.get("_id")),
        "resume_version": app.get("current_resume_version"),
        "download_url": presigned_url,
        "expires_in_seconds": 900,
    })


# ─── Router ────────────────────────────────────────────────────────────────────

_ROUTES = {
    # ── Recruiter Workspace (Protected — requires Cognito JWT) ────────────────
    ("GET",    "/me"):                                             _get_me,
    ("POST",   "/tenants"):                                        _post_tenant,
    ("POST",   "/recruiter/onboarding/tenant"):                    _post_recruiter_onboarding,
    ("POST",   "/tenants/{tenant_id}/jobs"):                       _post_job,
    ("GET",    "/tenants/{tenant_id}/jobs"):                       _get_jobs,
    ("GET",    "/tenants/{tenant_id}/jobs/{job_id}"):              _get_job,
    ("PATCH",  "/jobs/{job_id}"):                                  _patch_job,
    ("DELETE", "/jobs/{job_id}"):                                  _delete_job,
    ("GET",    "/jobs/{job_id}/applications"):                     _get_applications,
    ("GET",    "/jobs/{job_id}/applications/{application_id}"):    _get_application,
    ("DELETE", "/jobs/{job_id}/applications/{application_id}"):    _delete_application,
    ("POST",   "/jobs/{job_id}/screening"):                        _post_screening,
    ("POST",   "/jobs/{job_id}/screening-runs/{screening_run_id}/phase4"): _post_resume_phase4,
    ("POST",   "/jobs/{job_id}/screening-runs/{screening_run_id}/decisions/batch"): _post_batch_confirm_recommendations,
    ("POST",   "/jobs/{job_id}/screening-runs/{screening_run_id}/reconcile"): _post_reconcile_phase4_recommendations,
    ("GET",    "/jobs/{job_id}/screening-results"):                _get_screening_results,
    ("GET",    "/screening-runs/{screening_run_id}"):              _get_screening_run_by_id,
    ("GET",    "/tenants/{tenant_id}/members"):                    _get_tenant_members,
    ("POST",   "/tenants/{tenant_id}/members"):                    _post_tenant_member,
    ("DELETE", "/tenants/{tenant_id}/members/{user_sub}"):         _delete_tenant_member,

    # ── Phase 4 Explainability & Rubric Management (Protected) ───────────────
    ("POST",   "/jobs/{job_id}/rubric"):                           _post_job_rubric,
    ("GET",    "/jobs/{job_id}/rubric"):                           _get_job_rubric,
    ("POST",   "/jobs/{job_id}/rubric/approve"):                   _post_approve_rubric,
    ("GET",    "/jobs/{job_id}/screening-status"):                 _get_screening_status,
    ("GET",    "/jobs/{job_id}/candidates/{candidate_id}/report"): _get_candidate_report,
    ("GET",    "/jobs/{job_id}/review-queue"):                     _get_review_queue,
    ("POST",   "/jobs/{job_id}/review-queue/{candidate_id}/action"): _post_review_queue_action,

    # ── Candidate Portal & Marketplace ────────────────────────────────────────
    ("GET",    "/jobs"):                                           _get_public_jobs,
    ("GET",    "/jobs/{job_id}"):                                  _get_public_job,
    ("POST",   "/jobs/{job_id}/applications"):                     _post_application,
    ("GET",    "/jobs/{job_id}/applications/{application_id}/status"): _get_candidate_application_status,
    ("GET",    "/jobs/{job_id}/applications/{application_id}/feedback"): _get_candidate_feedback,
    ("GET",    "/candidate/applications"):                         _get_candidate_applications,
    ("POST",   "/candidate/jobs/{job_id}/applications"):           _post_candidate_application,
    ("GET",    "/candidate/applications/{application_id}"):        _get_candidate_application,
    ("GET",    "/candidate/applications/{application_id}/feedback"):_get_owned_candidate_feedback,
    ("GET",    "/jobs/{job_id}/candidates/{candidate_id}/resume-url"): _get_resume_download_url,
}


def lambda_handler(event: dict, context: object) -> dict:
    """Main Lambda entry point — routes API Gateway events to handlers."""
    method = event.get("httpMethod", "")
    resource = event.get("resource", "")

    handler = _ROUTES.get((method, resource))
    if handler is None:
        return _response(404, {"error": f"Route not found: {method} {resource}"})

    try:
        return handler(event)
    except Exception as exc:
        logger.error("Handler error on %s %s: %s", method, resource, exc)
        return _response(500, {"error": "Internal server error."})
