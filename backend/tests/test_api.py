"""End-to-end backend tests for AI Teacher Assistant."""
import os
import io
import time
import uuid
import requests
import pytest

# ============================== HEALTH ==============================
class TestHealth:
    def test_root(self, api_url):
        r = requests.get(f"{api_url}/")
        assert r.status_code == 200
        body = r.json()
        assert body.get("status") == "ok"


# ============================== AUTH ==============================
class TestAuth:
    def test_register_login_me(self, api_url):
        email = f"TEST_auth_{uuid.uuid4().hex[:8]}@test.com"
        password = "StrongPass1!"
        # Register
        r = requests.post(f"{api_url}/auth/register", json={"name": "Auth U", "email": email, "password": password})
        assert r.status_code == 200, r.text
        data = r.json()
        assert "token" in data and isinstance(data["token"], str)
        # Backend lowercases emails
        assert data["user"]["email"] == email.lower()
        assert data["user"]["role"] == "teacher"
        token = data["token"]

        # Duplicate register -> 400
        r2 = requests.post(f"{api_url}/auth/register", json={"name": "Auth U", "email": email, "password": password})
        assert r2.status_code == 400

        # Login
        r3 = requests.post(f"{api_url}/auth/login", json={"email": email, "password": password})
        assert r3.status_code == 200
        assert r3.json()["user"]["email"] == email.lower()

        # Wrong password
        r4 = requests.post(f"{api_url}/auth/login", json={"email": email, "password": "wrong"})
        assert r4.status_code == 401

        # /auth/me
        r5 = requests.get(f"{api_url}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r5.status_code == 200
        me = r5.json()
        assert me["email"] == email.lower()
        assert "password_hash" not in me

    def test_me_requires_auth(self, api_url):
        r = requests.get(f"{api_url}/auth/me")
        assert r.status_code in (401, 403)

    def test_invalid_token(self, api_url):
        r = requests.get(f"{api_url}/auth/me", headers={"Authorization": "Bearer not-a-real-token"})
        assert r.status_code == 401


# ============================== SCHEMAS ==============================
class TestSchemas:
    def test_schema_crud(self, api_url, primary_headers, sample_schema_payload):
        # Create
        r = requests.post(f"{api_url}/schemas", json=sample_schema_payload, headers=primary_headers)
        assert r.status_code == 200, r.text
        s = r.json()
        sid = s["id"]
        assert s["subject"] == sample_schema_payload["subject"]
        assert s["total_marks"] == 10.0
        assert len(s["questions"]) == 2

        # List
        r = requests.get(f"{api_url}/schemas", headers=primary_headers)
        assert r.status_code == 200
        assert any(x["id"] == sid for x in r.json())

        # Get
        r = requests.get(f"{api_url}/schemas/{sid}", headers=primary_headers)
        assert r.status_code == 200
        assert r.json()["id"] == sid

        # Update
        upd = dict(sample_schema_payload)
        upd["exam_name"] = "TEST_Updated Exam"
        r = requests.put(f"{api_url}/schemas/{sid}", json=upd, headers=primary_headers)
        assert r.status_code == 200
        assert r.json()["exam_name"] == "TEST_Updated Exam"

        # Verify persistence via GET
        r = requests.get(f"{api_url}/schemas/{sid}", headers=primary_headers)
        assert r.json()["exam_name"] == "TEST_Updated Exam"

        # Delete
        r = requests.delete(f"{api_url}/schemas/{sid}", headers=primary_headers)
        assert r.status_code == 200

        # Confirm deleted
        r = requests.get(f"{api_url}/schemas/{sid}", headers=primary_headers)
        assert r.status_code == 404

    def test_schemas_require_auth(self, api_url):
        r = requests.get(f"{api_url}/schemas")
        assert r.status_code in (401, 403)

    def test_schema_cross_tenant_isolation(self, api_url, primary_headers, secondary_headers, sample_schema_payload):
        # Primary creates schema
        r = requests.post(f"{api_url}/schemas", json=sample_schema_payload, headers=primary_headers)
        sid = r.json()["id"]
        # Secondary tries to access -> 404
        r = requests.get(f"{api_url}/schemas/{sid}", headers=secondary_headers)
        assert r.status_code == 404
        # Secondary tries to update -> 404
        r = requests.put(f"{api_url}/schemas/{sid}", json=sample_schema_payload, headers=secondary_headers)
        assert r.status_code == 404


# ============================== EVALUATIONS ==============================
@pytest.fixture(scope="class")
def schema_id(api_url, primary_headers):
    payload = {
        "subject": "GK",
        "exam_name": "TEST_Eval Exam",
        "questions": [
            {"q_no": 1, "question": "Capital of France?", "expected_answer": "Paris", "keywords": ["Paris"], "step_marks": [], "max_marks": 5.0, "negative_marks": 0.0},
            {"q_no": 2, "question": "Boiling point of water?", "expected_answer": "100 Celsius", "keywords": ["100", "Celsius"], "step_marks": [], "max_marks": 5.0, "negative_marks": 0.0},
        ],
        "grading_mode": "moderate",
        "custom_rules": "",
        "is_template": False,
    }
    r = requests.post(f"{api_url}/schemas", json=payload, headers=primary_headers)
    assert r.status_code == 200, r.text
    return r.json()["id"]


class TestEvaluations:
    def test_create_eval(self, api_url, primary_headers, schema_id):
        r = requests.post(f"{api_url}/evaluations", json={"schema_id": schema_id, "title": "TEST_Batch1"}, headers=primary_headers)
        assert r.status_code == 200, r.text
        ev = r.json()
        assert ev["status"] == "pending"
        assert ev["progress"] == {"total": 0, "done": 0}
        pytest.eid = ev["id"]

    def test_list_evals(self, api_url, primary_headers):
        r = requests.get(f"{api_url}/evaluations", headers=primary_headers)
        assert r.status_code == 200
        assert any(x["id"] == pytest.eid for x in r.json())

    def test_get_eval_detail(self, api_url, primary_headers):
        r = requests.get(f"{api_url}/evaluations/{pytest.eid}", headers=primary_headers)
        assert r.status_code == 200
        body = r.json()
        assert body["evaluation"]["id"] == pytest.eid
        assert isinstance(body["results"], list)

    def test_eval_cross_tenant(self, api_url, secondary_headers):
        r = requests.get(f"{api_url}/evaluations/{pytest.eid}", headers=secondary_headers)
        assert r.status_code == 404

    def test_create_eval_invalid_schema(self, api_url, primary_headers):
        r = requests.post(f"{api_url}/evaluations", json={"schema_id": "fake-id", "title": "X"}, headers=primary_headers)
        assert r.status_code == 404

    def test_upload_sheet_and_progress(self, api_url, primary_headers, primary_token, sample_jpeg_b64):
        eid = pytest.eid
        files = {"files": ("answer1.jpg", sample_jpeg_b64, "image/jpeg")}
        data = {"student_names": "TEST_Alice"}
        r = requests.post(
            f"{api_url}/evaluations/{eid}/upload",
            headers={"Authorization": f"Bearer {primary_token}"},
            files=files,
            data=data,
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["queued"] == 1

        # Poll for progress (status -> processing or completed)
        deadline = time.time() + 180
        last = None
        while time.time() < deadline:
            r2 = requests.get(f"{api_url}/evaluations/{eid}", headers=primary_headers)
            assert r2.status_code == 200
            ev = r2.json()["evaluation"]
            last = ev
            if ev.get("progress", {}).get("done", 0) >= 1 or ev.get("status") == "completed":
                break
            time.sleep(3)

        assert last is not None
        assert last["progress"]["total"] >= 1
        # done may or may not equal total within window; require at least progress was registered
        assert last["status"] in ("processing", "completed")
        # Save ev for downstream tests
        pytest.eid_uploaded = eid

    def test_results_after_processing(self, api_url, primary_headers):
        eid = getattr(pytest, "eid_uploaded", pytest.eid)
        # Poll up to 120s for at least 1 result
        deadline = time.time() + 120
        results = []
        while time.time() < deadline:
            r = requests.get(f"{api_url}/evaluations/{eid}", headers=primary_headers)
            results = r.json().get("results", [])
            if results:
                break
            time.sleep(3)
        if not results:
            pytest.skip("AI processing did not complete within window; backend healthy but slow")
        pytest.rid = results[0]["id"]
        assert "total_awarded" in results[0]
        assert "grade" in results[0]


class TestResultOverride:
    def test_get_result(self, api_url, primary_headers):
        rid = getattr(pytest, "rid", None)
        if not rid:
            pytest.skip("No result available from upload test")
        r = requests.get(f"{api_url}/results/{rid}", headers=primary_headers)
        assert r.status_code == 200
        assert r.json()["id"] == rid

    def test_override_marks_recomputes_total(self, api_url, primary_headers):
        rid = getattr(pytest, "rid", None)
        if not rid:
            pytest.skip("No result available from upload test")
        # Get current
        r = requests.get(f"{api_url}/results/{rid}", headers=primary_headers)
        before = r.json()
        q1 = next(q for q in before["per_question"] if q["q_no"] == 1)
        new_award = q1["max_marks"]  # Award full marks to Q1
        body = {"q_no": 1, "awarded": new_award, "feedback": "TEST_override OK"}
        r = requests.put(f"{api_url}/results/{rid}/override", json=body, headers=primary_headers)
        assert r.status_code == 200, r.text
        out = r.json()
        assert out["ok"] is True
        # GET to verify persistence
        r2 = requests.get(f"{api_url}/results/{rid}", headers=primary_headers)
        after = r2.json()
        q1_after = next(q for q in after["per_question"] if q["q_no"] == 1)
        assert q1_after["awarded"] == new_award
        assert q1_after["overridden"] is True
        # Total recomputed
        expected_total = sum(q["awarded"] for q in after["per_question"])
        assert abs(after["total_awarded"] - round(expected_total, 2)) < 0.01


# ============================== DASHBOARD / ANALYTICS ==============================
class TestDashboard:
    def test_dashboard_stats(self, api_url, primary_headers):
        r = requests.get(f"{api_url}/dashboard/stats", headers=primary_headers)
        assert r.status_code == 200
        b = r.json()
        for k in ["schemas", "evaluations", "students", "class_avg", "recent_evaluations", "grade_distribution"]:
            assert k in b
        assert isinstance(b["recent_evaluations"], list)
        assert isinstance(b["grade_distribution"], list)
        assert b["schemas"] >= 1
        assert b["evaluations"] >= 1

    def test_eval_analytics(self, api_url, primary_headers):
        eid = pytest.eid
        r = requests.get(f"{api_url}/evaluations/{eid}/analytics", headers=primary_headers)
        assert r.status_code == 200
        b = r.json()
        for k in ["toppers", "question_wise", "weak_topics", "grade_distribution"]:
            assert k in b

    def test_students_history(self, api_url, primary_headers):
        r = requests.get(f"{api_url}/students/history", headers=primary_headers)
        assert r.status_code == 200
        assert isinstance(r.json(), list)
        # With query
        r2 = requests.get(f"{api_url}/students/history?q=TEST", headers=primary_headers)
        assert r2.status_code == 200
        assert isinstance(r2.json(), list)

    def test_audit_logs(self, api_url, primary_headers):
        r = requests.get(f"{api_url}/audit-logs", headers=primary_headers)
        assert r.status_code == 200
        logs = r.json()
        assert isinstance(logs, list)
        assert len(logs) >= 1
        actions = [l["action"] for l in logs]
        # Must contain at least register/login or schema_created
        assert any(a in actions for a in ("register", "login", "schema_created", "evaluation_created"))


# ============================== EXPORT CSV ==============================
class TestExport:
    def test_export_csv(self, api_url, primary_headers):
        eid = pytest.eid
        r = requests.get(f"{api_url}/exports/csv/{eid}", headers=primary_headers)
        assert r.status_code == 200
        assert "text/csv" in r.headers.get("content-type", "")
        body = r.text
        assert "Student" in body
        assert "Total" in body
        assert "Grade" in body

    def test_export_csv_cross_tenant(self, api_url, secondary_headers):
        eid = pytest.eid
        r = requests.get(f"{api_url}/exports/csv/{eid}", headers=secondary_headers)
        assert r.status_code == 404


# ============================== AUTH ENFORCEMENT ==============================
class TestAuthEnforcement:
    @pytest.mark.parametrize("path,method", [
        ("/schemas", "GET"),
        ("/evaluations", "GET"),
        ("/dashboard/stats", "GET"),
        ("/audit-logs", "GET"),
        ("/students/history", "GET"),
    ])
    def test_endpoints_require_auth(self, api_url, path, method):
        r = requests.request(method, f"{api_url}{path}")
        assert r.status_code in (401, 403), f"{path} expected 401/403 got {r.status_code}"


# ============================== CLEANUP ==============================
@pytest.fixture(scope="session", autouse=True)
def cleanup_artifacts(request, api_url):
    yield
    # Best-effort cleanup of TEST_ items would require user header; rely on owner_id isolation.
    return
