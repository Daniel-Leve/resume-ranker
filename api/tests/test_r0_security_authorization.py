"""R0 authorization containment tests. All storage and provider calls are mocked."""
from __future__ import annotations

import copy
import json
from io import StringIO
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from api.handlers.application_handler import lambda_handler


def _event(method: str, resource: str, *, params: dict | None = None, body: dict | None = None, claims: dict | None = None) -> dict:
    context = {"authorizer": {"claims": claims}} if claims else {}
    return {
        "httpMethod": method,
        "resource": resource,
        "path": resource,
        "pathParameters": params or {},
        "queryStringParameters": {},
        "body": json.dumps(body) if body is not None else None,
        "requestContext": context,
    }


def _claims(subject: str) -> dict:
    return {"sub": subject, "email": f"{subject}@example.test", "cognito:username": subject}


class _Cursor(list):
    def limit(self, count: int):
        return _Cursor(self[:count])


def _matches(document: dict, query: dict | None) -> bool:
    for key, expected in (query or {}).items():
        if key == "$or":
            if not any(_matches(document, branch) for branch in expected):
                return False
        elif isinstance(expected, dict) and "$ne" in expected:
            if document.get(key) == expected["$ne"]:
                return False
        elif document.get(key) != expected:
            return False
    return True


class _Collection:
    def __init__(self, documents: list[dict] | None = None):
        self.documents = copy.deepcopy(documents or [])
        self.update_calls = 0

    def find_one(self, query=None, projection=None, sort=None):
        documents = [document for document in self.documents if _matches(document, query)]
        if sort:
            field, direction = sort[0]
            documents.sort(key=lambda document: document.get(field, ""), reverse=direction == -1)
        return copy.deepcopy(documents[0]) if documents else None

    def find(self, query=None, projection=None):
        return _Cursor(copy.deepcopy([document for document in self.documents if _matches(document, query)]))

    def update_one(self, query, update):
        for document in self.documents:
            if _matches(document, query):
                document.update(update.get("$set", {}))
                self.update_calls += 1
                return MagicMock(matched_count=1, modified_count=1)
        return MagicMock(matched_count=0, modified_count=0)

    def update_many(self, query, update):
        matched = 0
        for document in self.documents:
            if _matches(document, query):
                document.update(update.get("$set", {}))
                matched += 1
        self.update_calls += matched
        return MagicMock(matched_count=matched, modified_count=matched)

    def insert_one(self, document):
        self.documents.append(copy.deepcopy(document))
        return MagicMock(inserted_id=document.get("_id"))


def _mongo_patch(collections: dict[str, _Collection]):
    database = MagicMock()
    database.__getitem__.side_effect = lambda name: collections.setdefault(name, _Collection())
    client = MagicMock()
    client.__getitem__.return_value = database
    client.__enter__.return_value = client
    client.__exit__.return_value = False
    return patch("api.handlers.application_handler._get_mongo", return_value=client)


def _report(job_id="job-a", application_id="app-a", candidate_id="candidate-a"):
    return {
        "job_id": job_id,
        "application_id": application_id,
        "candidate_id": candidate_id,
        "strengths": ["Verified experience"],
    }


def _report_collections(*, application=None, memberships=None, job=None, run=None):
    application = application or {"_id": "app-a", "application_id": "app-a", "candidate_id": "candidate-a", "job_id": "job-a", "tenant_id": "tenant-a"}
    return {
        "jobs": _Collection([job or {"_id": "job-a", "tenant_id": "tenant-a"}]),
        "tenant_memberships": _Collection(memberships if memberships is not None else [{"user_sub": "member-a", "tenant_id": "tenant-a", "role": "MEMBER"}]),
        "applications": _Collection([application]),
        "screening_runs": _Collection([run] if run else []),
    }


def _report_response(collections, *, identifier="app-a", claims=None):
    with _mongo_patch(collections):
        return lambda_handler(_event("GET", "/jobs/{job_id}/candidates/{candidate_id}/report", params={"job_id": "job-a", "candidate_id": identifier}, claims=claims or _claims("member-a")), None)


def test_candidate_report_authorizes_before_local_file_access():
    local_path = MagicMock()
    local_path.is_file.return_value = True
    with patch("api.handlers.application_handler._legacy_report_path", return_value=local_path), \
         patch("builtins.open", return_value=StringIO(json.dumps(_report()))):
        allowed = _report_response(_report_collections())
    assert allowed["statusCode"] == 200
    assert json.loads(allowed["body"])["strengths"] == ["Verified experience"]

    for caller in ("other-tenant-recruiter", "candidate-without-membership"):
        with patch("api.handlers.application_handler._legacy_report_path") as local_path_builder:
            denied = _report_response(_report_collections(), claims=_claims(caller))
        assert denied["statusCode"] == 403
        local_path_builder.assert_not_called()

    assert lambda_handler(_event("GET", "/jobs/{job_id}/candidates/{candidate_id}/report", params={"job_id": "job-a", "candidate_id": "app-a"}), None)["statusCode"] == 401


def test_candidate_report_rejects_missing_job_cross_job_and_ambiguous_legacy_identifier():
    missing_job = _report_collections(job={"_id": "different-job", "tenant_id": "tenant-a"})
    assert _report_response(missing_job)["statusCode"] == 404

    cross_job = _report_collections(application={"_id": "app-other", "application_id": "app-other", "candidate_id": "candidate-a", "job_id": "job-other", "tenant_id": "tenant-a"})
    assert _report_response(cross_job, identifier="app-other")["statusCode"] == 404

    ambiguous = _report_collections(application={"_id": "app-one", "application_id": "app-one", "candidate_id": "legacy-name", "job_id": "job-a", "tenant_id": "tenant-a"})
    ambiguous["applications"].documents.append({"_id": "app-two", "application_id": "app-two", "candidate_id": "legacy-name", "job_id": "job-a", "tenant_id": "tenant-a"})
    response = _report_response(ambiguous, identifier="legacy-name")
    assert response["statusCode"] == 409
    assert json.loads(response["body"])["code"] == "AMBIGUOUS_CANDIDATE_ID"


def test_candidate_report_returns_only_scoped_mongo_report_and_fails_closed_for_unsafe_path(monkeypatch):
    from phase4 import config
    from api.handlers.application_handler import _legacy_report_path

    monkeypatch.setattr(config, "REPORTS_DIR", Path("reports"))
    application = {"_id": "app-a", "application_id": "app-a", "candidate_id": "candidate-a", "job_id": "job-a", "tenant_id": "tenant-a", "hr_report": _report()}
    mongo_response = _report_response(_report_collections(application=application))
    assert mongo_response["statusCode"] == 200
    assert json.loads(mongo_response["body"])["application_id"] == "app-a"

    unsafe_application = {"_id": "app-unsafe", "application_id": "app-unsafe", "candidate_id": "../outside", "job_id": "job-a", "tenant_id": "tenant-a"}
    unsafe_response = _report_response(_report_collections(application=unsafe_application), identifier="app-unsafe")
    assert unsafe_response["statusCode"] == 404
    assert _legacy_report_path("job-a", "../outside") is None

    missing_response = _report_response(_report_collections())
    assert missing_response["statusCode"] == 404


def _review_item():
    return {
        "_id": "tenant-a:job-a:candidate-a",
        "resume_id": "candidate-a",
        "candidate_id": "candidate-a",
        "job_id": "job-a",
        "tenant_id": "tenant-a",
        "status": "NEEDS_REVIEW",
        "flag_reasons": ["ambiguous_evidence"],
        "weighted_score": 0.5,
    }


def _review_collections(role="ADMIN"):
    return {
        "jobs": _Collection([{"_id": "job-a", "tenant_id": "tenant-a"}]),
        "tenant_memberships": _Collection([{"user_sub": "recruiter-a", "tenant_id": "tenant-a", "role": role}]),
        "applications": _Collection([{"_id": "app-a", "candidate_id": "candidate-a", "job_id": "job-a", "tenant_id": "tenant-a", "decision": "UNDECIDED", "pending_candidate_feedback": {"summary": "Existing candidate-safe feedback"}}]),
        "phase4_review_queue": _Collection([_review_item()]),
        "phase4_review_history": _Collection(),
    }


@pytest.mark.parametrize("action, expected_decision", [("promote", "SHORTLISTED"), ("confirm_reject", "REJECTED")])
def test_review_decisions_require_admin_and_member_denial_has_no_side_effects(action, expected_decision):
    collections = _review_collections(role="MEMBER")
    before_queue = copy.deepcopy(collections["phase4_review_queue"].documents)
    before_applications = copy.deepcopy(collections["applications"].documents)
    with _mongo_patch(collections):
        denied = lambda_handler(_event("POST", "/jobs/{job_id}/review-queue/{candidate_id}/action", params={"job_id": "job-a", "candidate_id": "candidate-a"}, body={"action": action}, claims=_claims("recruiter-a")), None)
    assert denied["statusCode"] == 403
    assert collections["phase4_review_queue"].documents == before_queue
    assert collections["applications"].documents == before_applications
    assert collections["phase4_review_history"].documents == []

    admin_collections = _review_collections(role="ADMIN")
    with _mongo_patch(admin_collections):
        allowed = lambda_handler(_event("POST", "/jobs/{job_id}/review-queue/{candidate_id}/action", params={"job_id": "job-a", "candidate_id": "candidate-a"}, body={"action": action}, claims=_claims("recruiter-a")), None)
    assert allowed["statusCode"] == 200
    assert admin_collections["applications"].documents[0]["decision"] == expected_decision
    assert len(admin_collections["phase4_review_history"].documents) == 1


def test_member_can_mark_rubric_follow_up_without_recording_final_decision():
    collections = _review_collections(role="MEMBER")
    with _mongo_patch(collections):
        response = lambda_handler(_event("POST", "/jobs/{job_id}/review-queue/{candidate_id}/action", params={"job_id": "job-a", "candidate_id": "candidate-a"}, body={"action": "fix_rubric"}, claims=_claims("recruiter-a")), None)
    assert response["statusCode"] == 200
    assert collections["applications"].documents[0]["decision"] == "UNDECIDED"
    assert collections["phase4_review_queue"].documents[0]["status"] == "RUBRIC_FIX"


class _BrokenMongoContext:
    def __enter__(self):
        raise RuntimeError("simulated datastore failure")

    def __exit__(self, *_args):
        return False


def test_review_queue_datastore_failure_does_not_expose_or_mutate_global_fallback():
    with patch("api.handlers.application_handler._get_mongo", return_value=_BrokenMongoContext()), \
         patch("phase4.review_queue.GLOBAL_REVIEW_QUEUE.list_items") as fallback_list, \
         patch("phase4.review_queue.GLOBAL_REVIEW_QUEUE.resolve") as fallback_resolve:
        listed = lambda_handler(_event("GET", "/jobs/{job_id}/review-queue", params={"job_id": "job-a"}, claims=_claims("recruiter-a")), None)
        actioned = lambda_handler(_event("POST", "/jobs/{job_id}/review-queue/{candidate_id}/action", params={"job_id": "job-a", "candidate_id": "candidate-a"}, body={"action": "promote"}, claims=_claims("recruiter-a")), None)

    assert listed["statusCode"] == 503
    assert actioned["statusCode"] == 503
    fallback_list.assert_not_called()
    fallback_resolve.assert_not_called()
