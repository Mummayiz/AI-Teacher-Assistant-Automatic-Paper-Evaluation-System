"""Iteration 2 tests: exports (xlsx/pdf/google-classroom), public share, templates,
notifications, MIME validation, regex-escape on student search, OCR confidence."""
import os
import time
import uuid
import requests
import pytest

# ---- Reuse session-scoped fixtures from conftest (api_url, primary_headers, secondary_headers, sample_jpeg_b64)


# ============================== HELPERS / SHARED EVAL FIXTURE ==============================
@pytest.fixture(scope="module")
def eval_with_result(api_url, primary_headers, primary_token, sample_jpeg_b64):
    """Create schema, evaluation, upload one sheet, wait until a result is produced."""
    payload = {
        "subject": "GK",
        "exam_name": "TEST_v2 Exam",
        "questions": [
            {"q_no": 1, "question": "Capital of France?", "expected_answer": "Paris",
             "keywords": ["Paris"], "step_marks": [], "max_marks": 5.0, "negative_marks": 0.0},
            {"q_no": 2, "question": "Boiling point of water?", "expected_answer": "100 Celsius",
             "keywords": ["100", "Celsius"], "step_marks": [], "max_marks": 5.0, "negative_marks": 0.0},
        ],
        "grading_mode": "moderate", "custom_rules": "", "is_template": False, "is_public": False,
    }
    r = requests.post(f"{api_url}/schemas", json=payload, headers=primary_headers)
    assert r.status_code == 200, r.text
    sid = r.json()["id"]

    r = requests.post(f"{api_url}/evaluations",
                      json={"schema_id": sid, "title": "TEST_v2_Batch"},
                      headers=primary_headers)
    assert r.status_code == 200, r.text
    eid = r.json()["id"]

    files = {"files": ("answer.jpg", sample_jpeg_b64, "image/jpeg")}
    data = {"student_names": "TEST_Bob"}
    r = requests.post(f"{api_url}/evaluations/{eid}/upload",
                      headers={"Authorization": f"Bearer {primary_token}"},
                      files=files, data=data)
    assert r.status_code == 200, r.text

    # Poll for result up to 180s
    rid = None
    deadline = time.time() + 180
    while time.time() < deadline:
        r = requests.get(f"{api_url}/evaluations/{eid}", headers=primary_headers)
        results = r.json().get("results", [])
        if results:
            rid = results[0]["id"]
            break
        time.sleep(3)
    if not rid:
        pytest.skip("AI processing did not finish within 180s; skipping dependent tests")
    return {"sid": sid, "eid": eid, "rid": rid}


# ============================== SCHEMAS: is_public flag persists ==============================
class TestSchemaIsPublic:
    def test_is_public_persists_create_and_update(self, api_url, primary_headers):
        payload = {
            "subject": "Math", "exam_name": "TEST_pub_schema",
            "questions": [
                {"q_no": 1, "question": "2+2?", "expected_answer": "4",
                 "keywords": ["4"], "step_marks": [], "max_marks": 5.0, "negative_marks": 0.0}
            ],
            "grading_mode": "moderate", "custom_rules": "", "is_template": False, "is_public": True,
        }
        r = requests.post(f"{api_url}/schemas", json=payload, headers=primary_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        sid = body["id"]
        assert body["is_public"] is True

        # GET to verify persistence
        r = requests.get(f"{api_url}/schemas/{sid}", headers=primary_headers)
        assert r.status_code == 200
        assert r.json()["is_public"] is True

        # Toggle off via PUT
        payload["is_public"] = False
        r = requests.put(f"{api_url}/schemas/{sid}", json=payload, headers=primary_headers)
        assert r.status_code == 200
        assert r.json()["is_public"] is False
        # GET verify
        r = requests.get(f"{api_url}/schemas/{sid}", headers=primary_headers)
        assert r.json()["is_public"] is False


# ============================== TEMPLATES MARKETPLACE ==============================
class TestTemplates:
    def test_templates_only_public_and_clone(self, api_url, primary_headers, secondary_headers):
        # Primary creates a public schema
        public_payload = {
            "subject": "Science", "exam_name": "TEST_public_template",
            "questions": [
                {"q_no": 1, "question": "Sun is a?", "expected_answer": "star",
                 "keywords": ["star"], "step_marks": [], "max_marks": 5.0, "negative_marks": 0.0}
            ],
            "grading_mode": "moderate", "custom_rules": "", "is_template": True, "is_public": True,
        }
        r = requests.post(f"{api_url}/schemas", json=public_payload, headers=primary_headers)
        assert r.status_code == 200
        public_sid = r.json()["id"]

        # Primary creates a private schema (must NOT appear in templates)
        priv_payload = dict(public_payload)
        priv_payload["exam_name"] = "TEST_private_template"
        priv_payload["is_public"] = False
        r = requests.post(f"{api_url}/schemas", json=priv_payload, headers=primary_headers)
        assert r.status_code == 200
        priv_sid = r.json()["id"]

        # Secondary lists templates -> sees only public, with owner_name + is_mine=False
        r = requests.get(f"{api_url}/templates", headers=secondary_headers)
        assert r.status_code == 200
        items = r.json()
        ids = {x["id"] for x in items}
        assert public_sid in ids, "public schema should appear in templates"
        assert priv_sid not in ids, "private schema must NOT appear in templates"
        for it in items:
            assert "owner_name" in it
            assert "is_mine" in it
            assert it["is_public"] is True
        mine = next(x for x in items if x["id"] == public_sid)
        assert mine["is_mine"] is False  # owned by primary

        # Primary listing -> is_mine True for own public schema
        r = requests.get(f"{api_url}/templates", headers=primary_headers)
        own = next(x for x in r.json() if x["id"] == public_sid)
        assert own["is_mine"] is True

        # Secondary clones
        r = requests.post(f"{api_url}/templates/{public_sid}/clone", headers=secondary_headers)
        assert r.status_code == 200, r.text
        clone = r.json()
        assert clone["id"] != public_sid
        assert clone["is_public"] is False
        assert clone["cloned_from"] == public_sid
        # Clone is in secondary's own schemas
        r = requests.get(f"{api_url}/schemas/{clone['id']}", headers=secondary_headers)
        assert r.status_code == 200
        assert r.json()["owner_id"] == clone["owner_id"]

        # Cloning a non-public schema must 404
        r = requests.post(f"{api_url}/templates/{priv_sid}/clone", headers=secondary_headers)
        assert r.status_code == 404

    def test_templates_requires_auth(self, api_url):
        assert requests.get(f"{api_url}/templates").status_code in (401, 403)
        assert requests.post(f"{api_url}/templates/anything/clone").status_code in (401, 403)


# ============================== SHARE / PUBLIC RESULTS ==============================
class TestShare:
    def test_share_create_get_revoke(self, api_url, primary_headers, eval_with_result):
        rid = eval_with_result["rid"]
        # Create share
        r = requests.post(f"{api_url}/results/{rid}/share", headers=primary_headers)
        assert r.status_code == 200, r.text
        token = r.json().get("share_token")
        assert isinstance(token, str) and len(token) >= 8

        # Public GET (no auth)
        r = requests.get(f"{api_url}/public/results/{token}")
        assert r.status_code == 200, r.text
        body = r.json()
        assert "result" in body
        assert body["result"]["id"] == rid
        assert "evaluation_title" in body
        assert body["evaluation_title"] == "TEST_v2_Batch"
        # owner_id excluded for privacy
        assert "owner_id" not in body["result"]

        # Revoke
        r = requests.delete(f"{api_url}/results/{rid}/share", headers=primary_headers)
        assert r.status_code == 200

        # Public GET now 404
        r = requests.get(f"{api_url}/public/results/{token}")
        assert r.status_code == 404

    def test_share_requires_auth(self, api_url, eval_with_result):
        rid = eval_with_result["rid"]
        r = requests.post(f"{api_url}/results/{rid}/share")
        assert r.status_code in (401, 403)
        r = requests.delete(f"{api_url}/results/{rid}/share")
        assert r.status_code in (401, 403)


# ============================== NOTIFICATIONS ==============================
class TestNotifications:
    def test_notifications_flow(self, api_url, primary_headers, eval_with_result):
        # eval_with_result has finished -> notification should exist
        # Give the runner a moment to insert notification
        time.sleep(2)
        r = requests.get(f"{api_url}/notifications", headers=primary_headers)
        assert r.status_code == 200
        notes = r.json()
        assert isinstance(notes, list)
        assert len(notes) >= 1
        kinds = [n.get("kind") for n in notes]
        assert "evaluation_completed" in kinds, f"expected evaluation_completed in {kinds}"

        # Unread count
        r = requests.get(f"{api_url}/notifications/unread-count", headers=primary_headers)
        assert r.status_code == 200
        c = r.json().get("count")
        assert isinstance(c, int)
        assert c >= 1

        # Mark single as read
        nid = notes[0]["id"]
        r = requests.post(f"{api_url}/notifications/{nid}/read", headers=primary_headers)
        assert r.status_code == 200

        # Mark all read -> count becomes 0
        r = requests.post(f"{api_url}/notifications/read-all", headers=primary_headers)
        assert r.status_code == 200
        r = requests.get(f"{api_url}/notifications/unread-count", headers=primary_headers)
        assert r.json()["count"] == 0

    def test_notifications_require_auth(self, api_url):
        for path in ["/notifications", "/notifications/unread-count"]:
            assert requests.get(f"{api_url}{path}").status_code in (401, 403)
        assert requests.post(f"{api_url}/notifications/read-all").status_code in (401, 403)


# ============================== EXPORTS (xlsx / pdf / google-classroom) ==============================
class TestExportsV2:
    def test_export_excel(self, api_url, primary_headers, eval_with_result):
        eid = eval_with_result["eid"]
        r = requests.get(f"{api_url}/exports/excel/{eid}", headers=primary_headers)
        assert r.status_code == 200, r.text
        ct = r.headers.get("content-type", "")
        assert "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" in ct
        # xlsx is a zip -> magic bytes PK\x03\x04
        assert r.content[:2] == b"PK", "xlsx body must be a ZIP container"

    def test_export_pdf(self, api_url, primary_headers, eval_with_result):
        rid = eval_with_result["rid"]
        r = requests.get(f"{api_url}/exports/pdf/{rid}", headers=primary_headers)
        assert r.status_code == 200, r.text
        assert "application/pdf" in r.headers.get("content-type", "")
        assert r.content[:4] == b"%PDF", "PDF body must start with %PDF"

    def test_export_google_classroom(self, api_url, primary_headers, eval_with_result):
        eid = eval_with_result["eid"]
        r = requests.get(f"{api_url}/exports/google-classroom/{eid}", headers=primary_headers)
        assert r.status_code == 200, r.text
        assert "text/csv" in r.headers.get("content-type", "")
        text = r.text
        # First row must contain exact headers
        first_line = text.splitlines()[0]
        for h in ["Student Name", "Email", "Score", "Max Score", "Grade", "Feedback"]:
            assert h in first_line, f"missing header '{h}' in csv: {first_line}"

    def test_exports_require_auth(self, api_url, eval_with_result):
        eid = eval_with_result["eid"]
        rid = eval_with_result["rid"]
        for path in [f"/exports/excel/{eid}", f"/exports/pdf/{rid}", f"/exports/google-classroom/{eid}"]:
            r = requests.get(f"{api_url}{path}")
            assert r.status_code in (401, 403), f"{path} should require auth"

    def test_exports_cross_tenant(self, api_url, secondary_headers, eval_with_result):
        eid = eval_with_result["eid"]
        rid = eval_with_result["rid"]
        assert requests.get(f"{api_url}/exports/excel/{eid}", headers=secondary_headers).status_code == 404
        assert requests.get(f"{api_url}/exports/pdf/{rid}", headers=secondary_headers).status_code == 404
        assert requests.get(f"{api_url}/exports/google-classroom/{eid}", headers=secondary_headers).status_code == 404


# ============================== MIME / SIZE VALIDATION ==============================
class TestUploadValidation:
    def test_reject_text_plain_mime(self, api_url, primary_headers, primary_token):
        # Create fresh eval
        sch = {
            "subject": "X", "exam_name": "TEST_mime",
            "questions": [{"q_no": 1, "question": "?", "expected_answer": "y",
                           "keywords": [], "step_marks": [], "max_marks": 1.0, "negative_marks": 0.0}],
            "grading_mode": "moderate", "custom_rules": "", "is_template": False, "is_public": False,
        }
        r = requests.post(f"{api_url}/schemas", json=sch, headers=primary_headers)
        sid = r.json()["id"]
        r = requests.post(f"{api_url}/evaluations", json={"schema_id": sid, "title": "TEST_mime"},
                          headers=primary_headers)
        eid = r.json()["id"]

        files = {"files": ("note.txt", b"hello world", "text/plain")}
        r = requests.post(f"{api_url}/evaluations/{eid}/upload",
                          headers={"Authorization": f"Bearer {primary_token}"},
                          files=files, data={"student_names": "TEST_X"})
        assert r.status_code == 400, f"expected 400 got {r.status_code}: {r.text}"

    def test_reject_oversize_file(self, api_url, primary_headers, primary_token):
        sch = {
            "subject": "X", "exam_name": "TEST_size",
            "questions": [{"q_no": 1, "question": "?", "expected_answer": "y",
                           "keywords": [], "step_marks": [], "max_marks": 1.0, "negative_marks": 0.0}],
            "grading_mode": "moderate", "custom_rules": "", "is_template": False, "is_public": False,
        }
        sid = requests.post(f"{api_url}/schemas", json=sch, headers=primary_headers).json()["id"]
        eid = requests.post(f"{api_url}/evaluations", json={"schema_id": sid, "title": "TEST_size"},
                            headers=primary_headers).json()["id"]

        # 16 MB JPEG-mime payload (just bytes, mime is allowed but size exceeds)
        big = b"\xff\xd8\xff\xe0" + b"0" * (16 * 1024 * 1024)
        files = {"files": ("big.jpg", big, "image/jpeg")}
        r = requests.post(f"{api_url}/evaluations/{eid}/upload",
                          headers={"Authorization": f"Bearer {primary_token}"},
                          files=files, data={"student_names": "TEST_Big"})
        assert r.status_code == 413, f"expected 413 got {r.status_code}: {r.text[:200]}"


# ============================== STUDENT SEARCH REGEX ESCAPE ==============================
class TestStudentSearchRegex:
    @pytest.mark.parametrize("q", ["[", "(", "*", "+", "?", "(unclosed", "a[b", ".*"])
    def test_special_chars_no_500(self, api_url, primary_headers, q):
        r = requests.get(f"{api_url}/students/history", params={"q": q}, headers=primary_headers)
        assert r.status_code == 200, f"q={q!r} returned {r.status_code}: {r.text[:200]}"
        assert isinstance(r.json(), list)


# ============================== OCR CONFIDENCE ==============================
class TestOCRConfidence:
    def test_result_has_ocr_confidence_fields(self, api_url, primary_headers, eval_with_result):
        rid = eval_with_result["rid"]
        r = requests.get(f"{api_url}/results/{rid}", headers=primary_headers)
        assert r.status_code == 200
        body = r.json()
        # Per-question confidence
        assert "per_question" in body and len(body["per_question"]) >= 1
        for q in body["per_question"]:
            assert "ocr_confidence" in q, f"per_question missing ocr_confidence: {q.keys()}"
            c = q["ocr_confidence"]
            assert isinstance(c, (int, float))
            assert 0.0 <= float(c) <= 1.0
        # Aggregate average
        assert "ocr_confidence_avg" in body
        avg = body["ocr_confidence_avg"]
        assert isinstance(avg, (int, float))
        assert 0.0 <= float(avg) <= 1.0


# ============================== AUTH ENFORCEMENT FOR NEW ENDPOINTS ==============================
class TestAuthEnforcementV2:
    @pytest.mark.parametrize("path,method", [
        ("/templates", "GET"),
        ("/notifications", "GET"),
        ("/notifications/unread-count", "GET"),
        ("/notifications/read-all", "POST"),
        ("/exports/excel/some-id", "GET"),
        ("/exports/pdf/some-id", "GET"),
        ("/exports/google-classroom/some-id", "GET"),
        ("/results/some-id/share", "POST"),
        ("/results/some-id/share", "DELETE"),
    ])
    def test_requires_auth(self, api_url, path, method):
        r = requests.request(method, f"{api_url}{path}")
        assert r.status_code in (401, 403), f"{method} {path} expected 401/403 got {r.status_code}"

    def test_public_results_does_not_require_auth(self, api_url):
        # Bogus token -> 404 (NOT 401), proving endpoint is publicly reachable
        r = requests.get(f"{api_url}/public/results/non-existent-token-xyz")
        assert r.status_code == 404
