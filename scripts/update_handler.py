import re

with open('api/handlers/application_handler.py', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Update _post_application to associate candidate_user_sub
old_sub_anchor = """    # Generate secure candidate access token for candidate portal authentication
    candidate_access_token = secrets.token_urlsafe(32)"""

new_sub_code = """    # Check if caller is authenticated as candidate or recruiter
    candidate_user_sub = None
    auth_ctx = extract_auth_context(event)
    if auth_ctx and auth_ctx.user_sub:
        candidate_user_sub = auth_ctx.user_sub

    # Generate secure candidate access token for candidate portal authentication
    candidate_access_token = secrets.token_urlsafe(32)"""

if old_sub_anchor in content:
    content = content.replace(old_sub_anchor, new_sub_code, 1)
    print("Updated _post_application candidate auth context")

old_app_doc = """        "candidate_name": candidate_name,   # stored for HR display
        "candidate_access_token_hash": token_hash,"""

new_app_doc = """        "candidate_name": candidate_name,   # stored for HR display
        "candidate_user_sub": candidate_user_sub,
        "candidate_access_token_hash": token_hash,"""

if old_app_doc in content:
    content = content.replace(old_app_doc, new_app_doc, 1)
    print("Updated app_doc with candidate_user_sub")

# 2. Add new handler functions
new_functions = '''

def _get_public_jobs(event: dict) -> dict:
    """
    GET /jobs  [PUBLIC — Candidate Marketplace]
    Returns all published, open job requisitions across participating tenants.
    Strips internal tenant operational details, notes, weights, and rubrics.
    """
    qs = event.get("queryStringParameters") or {}
    search_q = (qs.get("q") or qs.get("search") or "").strip().lower()

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        query: dict = {"status": "OPEN"}
        cursor = db["jobs"].find(query).sort("created_at", -1)
        raw_jobs = list(cursor)

        tenant_cache = {}
        enriched_jobs = []
        for j in raw_jobs:
            title = j.get("title", "")
            desc = j.get("description", "")
            if search_q and search_q not in title.lower() and search_q not in desc.lower():
                continue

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
                "location": j.get("location", "Remote / Hybrid"),
                "status": j.get("status", "OPEN"),
                "created_at": j.get("created_at"),
                "tenant_name": tenant_name,
                "application_count": j.get("application_count", 0),
            })

    return _response(200, {"jobs": enriched_jobs, "total": len(enriched_jobs)})


def _get_candidate_applications(event: dict) -> dict:
    """
    GET /candidate/applications  [PROTECTED — Authenticated Candidate]
    Returns only the applications belonging to the verified Cognito sub.
    Never exposes another candidate's applications or recruiter private reports.
    """
    auth, err = _require_auth(event)
    if err:
        return err

    with _get_mongo() as client:
        db = client[MONGODB_DATABASE]
        query = {"candidate_user_sub": auth.user_sub}
        raw_apps = list(db["applications"].find(query).sort("created_at", -1))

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

            decision = app.get("decision") or app.get("status", "UNDECIDED")

            results.append({
                "application_id": app.get("application_id", app.get("_id")),
                "job_id": job_id,
                "job_title": job_doc.get("title", "Role Application"),
                "location": job_doc.get("location", "Remote"),
                "tenant_name": tenant_name,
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
            })

    return _response(200, {"applications": results, "total": len(results)})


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

        app = db["applications"].find_one({
            "job_id": job_id,
            "tenant_id": tenant_id,
            "$or": [{"candidate_id": candidate_id}, {"_id": candidate_id}, {"application_id": candidate_id}],
        })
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
        "candidate_id": candidate_id,
        "application_id": app.get("application_id", app.get("_id")),
        "download_url": presigned_url,
        "expires_in_seconds": 900,
    })
'''

router_anchor = "# ─── Router ────────────────────────────────────────────────────────────────────"
if router_anchor in content:
    content = content.replace(router_anchor, new_functions + "\n\n" + router_anchor, 1)
    print("Inserted new functions before Router")

# 3. Add to _ROUTES
old_routes_candidate = """    # ── Candidate Portal (Public — no auth) ────────────────────────────────────
    ("GET",    "/jobs/{job_id}"):                                  _get_public_job,
    ("POST",   "/jobs/{job_id}/applications"):                     _post_application,
    ("GET",    "/jobs/{job_id}/applications/{application_id}/status"): _get_candidate_application_status,
    ("GET",    "/jobs/{job_id}/applications/{application_id}/feedback"): _get_candidate_feedback,
}"""

new_routes_candidate = """    # ── Candidate Portal & Marketplace ────────────────────────────────────────
    ("GET",    "/jobs"):                                           _get_public_jobs,
    ("GET",    "/jobs/{job_id}"):                                  _get_public_job,
    ("POST",   "/jobs/{job_id}/applications"):                     _post_application,
    ("GET",    "/jobs/{job_id}/applications/{application_id}/status"): _get_candidate_application_status,
    ("GET",    "/jobs/{job_id}/applications/{application_id}/feedback"): _get_candidate_feedback,
    ("GET",    "/candidate/applications"):                         _get_candidate_applications,
    ("GET",    "/jobs/{job_id}/candidates/{candidate_id}/resume-url"): _get_resume_download_url,
}"""

if old_routes_candidate in content:
    content = content.replace(old_routes_candidate, new_routes_candidate, 1)
    print("Updated _ROUTES")

with open('api/handlers/application_handler.py', 'w', encoding='utf-8') as f:
    f.write(content)
print("Successfully written updated application_handler.py")
