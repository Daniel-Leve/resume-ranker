"""F1.2 candidate ownership tests; AWS and MongoDB are mocked."""
import hashlib
import json
from unittest.mock import MagicMock, patch

from api.handlers.application_handler import lambda_handler


def event(method, resource, *, params=None, body=None, claims=None, headers=None):
    payload = {"httpMethod": method, "resource": resource, "pathParameters": params or {},
               "queryStringParameters": {}, "body": json.dumps(body) if body is not None else None,
               "headers": headers or {}, "requestContext": {}}
    if claims:
        payload["requestContext"]["authorizer"] = {"claims": claims}
    return payload


def claims(sub):
    return {"sub": sub, "email": f"{sub}@example.test", "cognito:username": sub}


def mongo(collections):
    db = MagicMock()
    db.__getitem__.side_effect = lambda name: collections[name]
    client = MagicMock()
    client.__getitem__.return_value = db
    client.__enter__.return_value = client
    client.__exit__.return_value = False
    return patch("api.handlers.application_handler._get_mongo", return_value=client)


def test_authenticated_candidate_creation_stores_verified_subject_for_each_tenant():
    jobs = MagicMock()
    jobs.find_one.side_effect = [
        {"_id": "job-a", "tenant_id": "tenant-a", "status": "OPEN"},
        {"_id": "job-b", "tenant_id": "tenant-b", "status": "OPEN"},
    ]
    apps = MagicMock()
    cols = {"jobs": jobs, "applications": apps}
    s3 = MagicMock()
    s3.generate_presigned_url.return_value = "https://example.test/upload"
    with mongo(cols), patch("api.handlers.application_handler.boto3.client", return_value=s3):
        first = lambda_handler(event("POST", "/candidate/jobs/{job_id}/applications", params={"job_id": "job-a"}, body={"candidate_name": "Candidate"}, claims=claims("candidate-a")), None)
        second = lambda_handler(event("POST", "/candidate/jobs/{job_id}/applications", params={"job_id": "job-b"}, body={"candidate_name": "Candidate"}, claims=claims("candidate-a")), None)
    assert first["statusCode"] == second["statusCode"] == 201
    inserted = [call.args[0] for call in apps.insert_one.call_args_list]
    assert {doc["tenant_id"] for doc in inserted} == {"tenant-a", "tenant-b"}
    assert all(doc["candidate_user_sub"] == "candidate-a" for doc in inserted)


def test_client_supplied_subject_cannot_override_verified_candidate_subject():
    jobs, apps = MagicMock(), MagicMock()
    jobs.find_one.return_value = {"_id": "job-a", "tenant_id": "tenant-a", "status": "OPEN"}
    with mongo({"jobs": jobs, "applications": apps}), patch("api.handlers.application_handler.boto3.client") as boto:
        boto.return_value.generate_presigned_url.return_value = "https://example.test/upload"
        response = lambda_handler(event("POST", "/candidate/jobs/{job_id}/applications", params={"job_id": "job-a"}, body={"candidate_name": "Candidate", "candidate_user_sub": "victim"}, claims=claims("candidate-a")), None)
    assert response["statusCode"] == 201
    assert apps.insert_one.call_args.args[0]["candidate_user_sub"] == "candidate-a"


def test_candidate_owned_read_and_feedback_hide_other_candidates():
    apps, jobs = MagicMock(), MagicMock()
    apps.find_one.return_value = None
    with mongo({"applications": apps, "jobs": jobs}):
        status = lambda_handler(event("GET", "/candidate/applications/{application_id}", params={"application_id": "app-b"}, claims=claims("candidate-a")), None)
        feedback = lambda_handler(event("GET", "/candidate/applications/{application_id}/feedback", params={"application_id": "app-b"}, claims=claims("candidate-a")), None)
    assert status["statusCode"] == feedback["statusCode"] == 404
    assert all(call.args[0]["candidate_user_sub"] == "candidate-a" for call in apps.find_one.call_args_list)


def test_legacy_status_requires_token_bound_to_specific_application():
    token = "legacy-secret"
    apps = MagicMock()
    apps.find_one.return_value = {"_id": "app-a", "job_id": "job-a", "candidate_access_token_hash": hashlib.sha256(token.encode()).hexdigest()}
    with mongo({"applications": apps}):
        denied = lambda_handler(event("GET", "/jobs/{job_id}/applications/{application_id}/status", params={"job_id": "job-a", "application_id": "app-a"}), None)
        allowed = lambda_handler(event("GET", "/jobs/{job_id}/applications/{application_id}/status", params={"job_id": "job-a", "application_id": "app-a"}, headers={"X-Application-Token": token}), None)
    assert denied["statusCode"] == 401
    assert allowed["statusCode"] == 200


def test_candidate_cannot_create_tenant_without_explicit_onboarding():
    users, memberships, tenants = MagicMock(), MagicMock(), MagicMock()
    users.find_one.return_value = {"principal_types": ["CANDIDATE"]}
    memberships.find_one.return_value = None
    with mongo({"users": users, "tenant_memberships": memberships, "tenants": tenants}):
        response = lambda_handler(event("POST", "/tenants", body={"name": "Bypass"}, claims=claims("candidate-a")), None)
    assert response["statusCode"] == 403
    assert json.loads(response["body"])["code"] == "RECRUITER_ONBOARDING_REQUIRED"
    tenants.insert_one.assert_not_called()
