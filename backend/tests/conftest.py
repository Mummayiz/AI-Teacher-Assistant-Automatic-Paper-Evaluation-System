"""Shared fixtures for backend tests."""
import os
import io
import time
import uuid
import base64
import pytest
import requests
from PIL import Image, ImageDraw, ImageFont

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fallback: read from frontend .env
    try:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
                    break
    except Exception:
        pass

API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def api_url():
    return API


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _register_or_login(s: requests.Session, email: str, password: str, name: str = "Test User"):
    # Try register
    r = s.post(f"{API}/auth/register", json={"name": name, "email": email, "password": password, "role": "teacher"})
    if r.status_code == 200:
        return r.json()
    # Try login
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    if r.status_code == 200:
        return r.json()
    raise RuntimeError(f"Auth failed: register={r.status_code} body={r.text[:200]}")


@pytest.fixture(scope="session")
def primary_user(session):
    """Primary test user (use seeded account if exists)."""
    email = f"TEST_primary_{uuid.uuid4().hex[:8]}@test.com"
    data = _register_or_login(session, email, "Test1234!", "Primary Teacher")
    return data


@pytest.fixture(scope="session")
def primary_token(primary_user):
    return primary_user["token"]


@pytest.fixture(scope="session")
def primary_headers(primary_token):
    return {"Authorization": f"Bearer {primary_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def secondary_user():
    """Second user for cross-tenant auth tests."""
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    email = f"TEST_secondary_{uuid.uuid4().hex[:8]}@test.com"
    data = _register_or_login(s, email, "Test1234!", "Secondary Teacher")
    return data


@pytest.fixture(scope="session")
def secondary_headers(secondary_user):
    return {"Authorization": f"Bearer {secondary_user['token']}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def sample_jpeg_b64():
    """Generate a JPEG containing typed answer text with real visual features."""
    img = Image.new("RGB", (900, 700), "white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
    except Exception:
        font = ImageFont.load_default()
    # Draw textured background lines for "real visual features"
    for y in range(0, 700, 40):
        draw.line([(0, y), (900, y)], fill=(230, 230, 230), width=1)
    draw.text((40, 40), "Student Answer Sheet - Sample", fill="black", font=font)
    draw.text((40, 120), "Q1: The capital of France is Paris.", fill="black", font=font)
    draw.text((40, 200), "It is located on the river Seine.", fill="black", font=font)
    draw.text((40, 300), "Q2: Water boils at 100 degrees Celsius", fill="black", font=font)
    draw.text((40, 360), "at standard atmospheric pressure.", fill="black", font=font)
    draw.rectangle([(30, 20), (870, 660)], outline="black", width=3)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


@pytest.fixture
def sample_schema_payload():
    return {
        "subject": "General Knowledge",
        "exam_name": "TEST_Sample Exam",
        "questions": [
            {
                "q_no": 1,
                "question": "What is the capital of France?",
                "expected_answer": "The capital of France is Paris.",
                "keywords": ["Paris", "France", "capital"],
                "step_marks": [],
                "max_marks": 5.0,
                "negative_marks": 0.0,
            },
            {
                "q_no": 2,
                "question": "At what temperature does water boil?",
                "expected_answer": "Water boils at 100 degrees Celsius at standard pressure.",
                "keywords": ["100", "Celsius", "boil"],
                "step_marks": [],
                "max_marks": 5.0,
                "negative_marks": 0.0,
            },
        ],
        "grading_mode": "moderate",
        "custom_rules": "",
        "is_template": False,
    }
