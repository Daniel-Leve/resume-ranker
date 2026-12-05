"""F1.1 contract parity and security tests; all dependencies are mocked."""
from __future__ import annotations

import ast
import json
import os
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
import yaml

os.environ.setdefault("S3_BUCKET_NAME", "test-screening-bucket")
os.environ.setdefault("MONGODB_URI", "mongodb://localhost:27017")

from api.handlers.application_handler import lambda_handler


ROOT = Path(__file__).resolve().parents[2]
HTTP_METHODS = {"get", "post", "patch", "delete", "put", "head", "options"}


class _SamLoader(yaml.SafeLoader):
    """Treat CloudFormation tags as their contained scalar/collection."""


def _construct_sam_tag(loader, _suffix, node):
    if isinstance(node, yaml.ScalarNode):
        return loader.construct_scalar(node)
    if isinstance(node, yaml.SequenceNode):
        return loader.construct_sequence(node)
    return loader.construct_mapping(node)


_SamLoader.add_multi_constructor("!", _construct_sam_tag)


class _UniqueKeyLoader(_SamLoader):
    """Reject duplicate mapping keys instead of silently retaining the last one."""

    def construct_mapping(self, node, deep=False):
        mapping = {}
        for key_node, value_node in node.value:
            key = self.construct_object(key_node, deep=deep)
            if key in mapping:
                raise yaml.constructor.ConstructorError(
                    "while constructing a mapping", node.start_mark,
                    f"duplicate key: {key!r}", key_node.start_mark,
                )
            mapping[key] = self.construct_object(value_node, deep=deep)
        return mapping


def _router_operations():
    module = ast.parse((ROOT / "api/handlers/application_handler.py").read_text(encoding="utf-8"))
    for node in ast.walk(module):
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == "_ROUTES" for target in node.targets
        ):
            return {
                tuple(element.value for element in key.elts)
                for key in node.value.keys
                if isinstance(key, ast.Tuple)
            }
    raise AssertionError("_ROUTES assignment was not found")


def _sam_operations():
    template = yaml.load((ROOT / "template.yaml").read_text(encoding="utf-8"), Loader=_UniqueKeyLoader)
    operations = set()
    for resource in template["Resources"].values():
        for event in resource.get("Properties", {}).get("Events", {}).values():
            if event.get("Type") != "Api":
                continue
            props = event["Properties"]
            operations.add((props["Method"].upper(), props["Path"]))
    return operations


def _openapi_document():
    return yaml.load((ROOT / "docs/openapi.yaml").read_text(encoding="utf-8"), Loader=_UniqueKeyLoader)


def _openapi_operations(document):
    return {
        (method.upper(), path)
        for path, path_item in document["paths"].items()
        for method in path_item
        if method.lower() in HTTP_METHODS
    }


def _event(method, resource, *, params=None, query=None, claims=None):
    event = {
        "httpMethod": method,
        "resource": resource,
        "pathParameters": params or {},
        "queryStringParameters": query or {},
        "requestContext": {},
    }
    if claims:
        event["requestContext"]["authorizer"] = {"claims": claims}
    return event


def _mongo_patch(collections):
    database = MagicMock()
    database.__getitem__.side_effect = lambda name: collections[name]
    client = MagicMock()
    client.__getitem__.return_value = database
    client.__enter__.return_value = client
    client.__exit__.return_value = False
    return patch("api.handlers.application_handler._get_mongo", return_value=client)


def _claims(sub="recruiter-1"):
    return {"sub": sub, "email": "recruiter@example.test", "cognito:username": "recruiter@example.test"}


def test_router_sam_and_openapi_operation_sets_are_exactly_equal():
    router = _router_operations()
    sam = _sam_operations()
    openapi = _openapi_operations(_openapi_document())
    assert router == sam, f"router/SAM mismatch: router-only={router - sam}; SAM-only={sam - router}"
    assert router == openapi, f"router/OpenAPI mismatch: router-only={router - openapi}; OpenAPI-only={openapi - router}"


def test_yaml_has_no_duplicate_mapping_keys_and_openapi_is_303():
    document = _openapi_document()
    assert document["openapi"] == "3.0.3"
    assert document["info"]["version"]
    assert document["paths"]


def test_critical_openapi_operations_have_success_schemas_and_security():
    paths = _openapi_document()["paths"]
    checks = [
        ("/jobs", "get", "200", False),
        ("/candidate/applications", "get", "200", True),
        ("/jobs/{job_id}/candidates/{candidate_id}/resume-url", "get", "200", True),
        ("/screening-runs/{screening_run_id}", "get", "200", True),
        ("/jobs/{job_id}/applications", "post", "201", False),
        ("/jobs/{job_id}/screening", "post", "202", True),
        ("/jobs/{job_id}/screening-results", "get", "200", True),
    ]
    for path, method, status, protected in checks:
        operation = paths[path][method]
        assert operation["responses"][status]["description"]
        if protected:
            assert operation.get("security") == [{"CognitoAuth": []}]


def test_public_marketplace_is_bounded_and_allowlisted():
    jobs = MagicMock()
    cursor = MagicMock()
    cursor.sort.return_value = cursor
    cursor.skip.return_value = cursor
    cursor.limit.return_value = [{
        "_id": "job-1", "title": "Data Engineer", "description": "Python and SQL",
        "status": "OPEN", "tenant_id": "tenant-a", "application_count": 999,
    }]
    jobs.count_documents.return_value = 2
    jobs.find.return_value = cursor
    tenants = MagicMock()
    tenants.find_one.return_value = {"name": "Acme"}
    with _mongo_patch({"jobs": jobs, "tenants": tenants}):
        response = lambda_handler(_event("GET", "/jobs", query={"q": "Python", "limit": "1", "skip": "0"}), None)

    assert response["statusCode"] == 200
    body = json.loads(response["body"])
    assert body["total"] == 2 and body["limit"] == 1 and body["skip"] == 0
    assert set(body["jobs"][0]) == {"job_id", "title", "description", "location", "status", "created_at", "tenant_name"}
    query = jobs.count_documents.call_args.args[0]
    assert query["status"] == "OPEN" and "$or" in query


def test_public_marketplace_rejects_invalid_pagination_before_database_access():
    response = lambda_handler(_event("GET", "/jobs", query={"limit": "bad"}), None)
    assert response["statusCode"] == 400


def test_candidate_listing_requires_verified_claims():
    response = lambda_handler(_event("GET", "/candidate/applications"), None)
    assert response["statusCode"] == 401


def test_resume_url_denies_non_member_before_s3_access():
    jobs = MagicMock()
    jobs.find_one.return_value = {"tenant_id": "tenant-a"}
    memberships = MagicMock()
    memberships.find_one.return_value = None
    with _mongo_patch({"jobs": jobs, "tenant_memberships": memberships, "applications": MagicMock()}), patch("api.handlers.application_handler.boto3.client") as s3:
        response = lambda_handler(_event(
            "GET", "/jobs/{job_id}/candidates/{candidate_id}/resume-url",
            params={"job_id": "job-1", "candidate_id": "app-1"}, claims=_claims(),
        ), None)
    assert response["statusCode"] == 403
    s3.assert_not_called()


def test_resume_url_uses_scoped_application_and_short_expiry():
    jobs = MagicMock()
    jobs.find_one.return_value = {"tenant_id": "tenant-a"}
    memberships = MagicMock()
    memberships.find_one.return_value = {"user_sub": "recruiter-1", "tenant_id": "tenant-a", "role": "MEMBER"}
    applications = MagicMock()
    applications.find_one.return_value = {
        "_id": "app-1", "application_id": "app-1", "s3_resume_key": "incoming/tenant-a/job-1/app-1.pdf", "current_resume_version": 2,
    }
    s3 = MagicMock()
    s3.generate_presigned_url.return_value = "https://example.test/signed"
    with _mongo_patch({"jobs": jobs, "tenant_memberships": memberships, "applications": applications}), patch("api.handlers.application_handler.boto3.client", return_value=s3):
        response = lambda_handler(_event(
            "GET", "/jobs/{job_id}/candidates/{candidate_id}/resume-url",
            params={"job_id": "job-1", "candidate_id": "app-1"}, claims=_claims(),
        ), None)
    assert response["statusCode"] == 200
    body = json.loads(response["body"])
    assert body["application_id"] == "app-1" and body["resume_version"] == 2
    assert body["expires_in_seconds"] == 900
    assert s3.generate_presigned_url.call_args.kwargs["ExpiresIn"] == 900


def test_resume_url_rejects_ambiguous_legacy_candidate_id():
    jobs = MagicMock()
    jobs.find_one.return_value = {"tenant_id": "tenant-a"}
    memberships = MagicMock()
    memberships.find_one.return_value = {"user_sub": "recruiter-1", "tenant_id": "tenant-a", "role": "MEMBER"}
    applications = MagicMock()
    applications.find_one.return_value = None
    cursor = MagicMock()
    cursor.limit.return_value = [{"_id": "app-1"}, {"_id": "app-2"}]
    applications.find.return_value = cursor
    with _mongo_patch({"jobs": jobs, "tenant_memberships": memberships, "applications": applications}):
        response = lambda_handler(_event(
            "GET", "/jobs/{job_id}/candidates/{candidate_id}/resume-url",
            params={"job_id": "job-1", "candidate_id": "legacy-name"}, claims=_claims(),
        ), None)
    assert response["statusCode"] == 409
    assert json.loads(response["body"])["code"] == "AMBIGUOUS_CANDIDATE_ID"
