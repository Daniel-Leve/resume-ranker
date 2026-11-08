import json
from unittest.mock import patch, MagicMock
from api.handlers.application_handler import lambda_handler

def test_get_public_jobs():
    mock_jobs = [
        {"_id": "job-1", "job_id": "job-1", "title": "Data Engineer", "description": "Python, SQL", "status": "OPEN", "tenant_id": "t-1", "created_at": "2026-10-24T00:00:00Z"},
        {"_id": "job-2", "job_id": "job-2", "title": "Draft Role", "description": "Closed", "status": "CLOSED", "tenant_id": "t-1", "created_at": "2026-10-24T00:00:00Z"},
    ]
    mock_db = {
        "jobs": MagicMock(find=MagicMock(return_value=MagicMock(sort=MagicMock(return_value=[mock_jobs[0]])))),
        "tenants": MagicMock(find_one=MagicMock(return_value={"name": "Acme Corp"})),
    }
    mock_client = MagicMock()
    mock_client.__enter__.return_value = {"resume_screening": mock_db}

    event = {
        "httpMethod": "GET",
        "resource": "/jobs",
        "queryStringParameters": None,
    }

    with patch("api.handlers.application_handler._get_mongo", return_value=mock_client):
        resp = lambda_handler(event, None)
        assert resp["statusCode"] == 200
        data = json.loads(resp["body"])
        assert data["total"] == 1
        assert data["jobs"][0]["job_id"] == "job-1"
        assert data["jobs"][0]["tenant_name"] == "Acme Corp"

def test_candidate_applications_scoped_to_sub():
    mock_apps = [
        {"_id": "app-1", "application_id": "app-1", "job_id": "job-1", "candidate_user_sub": "sub-123", "status": "INDEXED", "created_at": "2026-10-24T00:00:00Z"}
    ]
    mock_db = {
        "applications": MagicMock(find=MagicMock(return_value=MagicMock(sort=MagicMock(return_value=mock_apps)))),
        "jobs": MagicMock(find_one=MagicMock(return_value={"title": "Data Engineer", "tenant_id": "t-1"})),
        "tenants": MagicMock(find_one=MagicMock(return_value={"name": "Acme Corp"})),
    }
    mock_client = MagicMock()
    mock_client.__enter__.return_value = {"resume_screening": mock_db}

    event = {
        "httpMethod": "GET",
        "resource": "/candidate/applications",
        "requestContext": {
            "authorizer": {
                "claims": {
                    "sub": "sub-123",
                    "email": "candidate@example.com",
                    "cognito:username": "candidate@example.com",
                }
            }
        }
    }

    with patch("api.handlers.application_handler._get_mongo", return_value=mock_client):
        resp = lambda_handler(event, None)
        assert resp["statusCode"] == 200
        data = json.loads(resp["body"])
        assert data["total"] == 1
        assert data["applications"][0]["job_title"] == "Data Engineer"
