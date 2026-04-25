"""AI Teacher Assistant - main FastAPI server."""
from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.responses import StreamingResponse, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import io
import re
import csv
import base64
import uuid
import asyncio
import logging
import secrets
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, EmailStr

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from auth import (
    hash_password, verify_password, create_access_token,
    get_current_user, require_admin,
)
from ai_service import (
    ocr_extract, evaluate_answer, jaccard_similarity, grade_from_pct,
)
from exports import build_excel, build_pdf_report, build_google_classroom_csv

ALLOWED_MIMES = {"image/jpeg", "image/png", "image/webp", "application/pdf"}
MAX_UPLOAD_MB = 15

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

app = FastAPI(title="AI Teacher Assistant")
api = APIRouter(prefix="/api")
log = logging.getLogger("ai-teacher")

# ============================== MODELS ==============================
class RegisterReq(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str = "teacher"  # teacher | admin

class LoginReq(BaseModel):
    email: EmailStr
    password: str

class StepMark(BaseModel):
    step: str
    marks: float

class Question(BaseModel):
    q_no: int
    question: str
    expected_answer: str
    keywords: List[str] = []
    step_marks: List[StepMark] = []
    max_marks: float
    negative_marks: float = 0.0

class SchemaCreate(BaseModel):
    subject: str
    exam_name: str
    questions: List[Question]
    grading_mode: str = "moderate"  # strict | moderate | lenient
    custom_rules: str = ""
    is_template: bool = False
    is_public: bool = False

class SchemaUpdate(SchemaCreate):
    pass

class EvaluationCreate(BaseModel):
    schema_id: str
    title: str

class OverrideReq(BaseModel):
    q_no: int
    awarded: float
    feedback: Optional[str] = None

# ============================== HELPERS ==============================
async def audit(user_id: str, action: str, target: str = "", meta: dict = None):
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "action": action,
        "target": target,
        "meta": meta or {},
        "ts": datetime.now(timezone.utc).isoformat(),
    })


async def _notify(user_id: str, kind: str, message: str, target: str = ""):
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "kind": kind,
        "message": message,
        "target": target,
        "read": False,
        "ts": datetime.now(timezone.utc).isoformat(),
    })



def clean_doc(d: dict) -> dict:
    if d and "_id" in d:
        d.pop("_id", None)
    return d

# ============================== AUTH ==============================
@api.post("/auth/register")
async def register(req: RegisterReq):
    existing = await db.users.find_one({"email": req.email.lower()})
    if existing:
        raise HTTPException(400, "Email already registered")
    user_id = str(uuid.uuid4())
    role = req.role if req.role in ("teacher", "admin") else "teacher"
    await db.users.insert_one({
        "id": user_id,
        "name": req.name,
        "email": req.email.lower(),
        "password_hash": hash_password(req.password),
        "role": role,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    token = create_access_token(user_id, req.email.lower(), role)
    await audit(user_id, "register")
    return {"token": token, "user": {"id": user_id, "name": req.name, "email": req.email.lower(), "role": role}}

@api.post("/auth/login")
async def login(req: LoginReq):
    u = await db.users.find_one({"email": req.email.lower()}, {"_id": 0})
    if not u or not verify_password(req.password, u["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = create_access_token(u["id"], u["email"], u["role"])
    await audit(u["id"], "login")
    return {"token": token, "user": {"id": u["id"], "name": u["name"], "email": u["email"], "role": u["role"]}}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    if not u:
        raise HTTPException(404, "User not found")
    return u

# ============================== SCHEMAS ==============================
@api.post("/schemas")
async def create_schema(req: SchemaCreate, user: dict = Depends(get_current_user)):
    sid = str(uuid.uuid4())
    doc = {
        "id": sid,
        "owner_id": user["id"],
        "subject": req.subject,
        "exam_name": req.exam_name,
        "questions": [q.model_dump() for q in req.questions],
        "grading_mode": req.grading_mode,
        "custom_rules": req.custom_rules,
        "is_template": req.is_template,
        "is_public": req.is_public,
        "total_marks": sum(q.max_marks for q in req.questions),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.schemas.insert_one(doc)
    await audit(user["id"], "schema_created", sid)
    return clean_doc(doc)

@api.get("/schemas")
async def list_schemas(user: dict = Depends(get_current_user)):
    docs = await db.schemas.find({"owner_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return docs

@api.get("/schemas/{sid}")
async def get_schema(sid: str, user: dict = Depends(get_current_user)):
    doc = await db.schemas.find_one({"id": sid, "owner_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Schema not found")
    return doc

@api.put("/schemas/{sid}")
async def update_schema(sid: str, req: SchemaUpdate, user: dict = Depends(get_current_user)):
    res = await db.schemas.update_one(
        {"id": sid, "owner_id": user["id"]},
        {"$set": {
            "subject": req.subject,
            "exam_name": req.exam_name,
            "questions": [q.model_dump() for q in req.questions],
            "grading_mode": req.grading_mode,
            "custom_rules": req.custom_rules,
            "is_template": req.is_template,
            "is_public": req.is_public,
            "total_marks": sum(q.max_marks for q in req.questions),
        }}
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Schema not found")
    await audit(user["id"], "schema_updated", sid)
    doc = await db.schemas.find_one({"id": sid}, {"_id": 0})
    return doc

@api.delete("/schemas/{sid}")
async def delete_schema(sid: str, user: dict = Depends(get_current_user)):
    await db.schemas.delete_one({"id": sid, "owner_id": user["id"]})
    await audit(user["id"], "schema_deleted", sid)
    return {"ok": True}

# ============================== EVALUATIONS ==============================
@api.post("/evaluations")
async def create_eval(req: EvaluationCreate, user: dict = Depends(get_current_user)):
    schema = await db.schemas.find_one({"id": req.schema_id, "owner_id": user["id"]}, {"_id": 0})
    if not schema:
        raise HTTPException(404, "Schema not found")
    eid = str(uuid.uuid4())
    doc = {
        "id": eid,
        "owner_id": user["id"],
        "title": req.title,
        "schema_id": req.schema_id,
        "schema_snapshot": schema,
        "status": "pending",  # pending | processing | completed
        "progress": {"total": 0, "done": 0},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.evaluations.insert_one(doc)
    await audit(user["id"], "evaluation_created", eid)
    return clean_doc(doc)

@api.get("/evaluations")
async def list_evals(user: dict = Depends(get_current_user)):
    docs = await db.evaluations.find({"owner_id": user["id"]}, {"_id": 0, "schema_snapshot": 0}).sort("created_at", -1).to_list(500)
    # Attach result count
    for d in docs:
        d["result_count"] = await db.results.count_documents({"evaluation_id": d["id"]})
    return docs

@api.get("/evaluations/{eid}")
async def get_eval(eid: str, user: dict = Depends(get_current_user)):
    doc = await db.evaluations.find_one({"id": eid, "owner_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Evaluation not found")
    results = await db.results.find({"evaluation_id": eid}, {"_id": 0, "file_b64": 0}).sort("total_awarded", -1).to_list(1000)
    return {"evaluation": doc, "results": results}

@api.delete("/evaluations/{eid}")
async def delete_eval(eid: str, user: dict = Depends(get_current_user)):
    await db.evaluations.delete_one({"id": eid, "owner_id": user["id"]})
    await db.results.delete_many({"evaluation_id": eid})
    await audit(user["id"], "evaluation_deleted", eid)
    return {"ok": True}


async def _process_sheet(eval_id: str, owner_id: str, schema: dict, student_name: str, file_b64: str, mime: str):
    """Background task: OCR + evaluate one sheet."""
    try:
        questions = schema["questions"]
        n = len(questions)
        ocr_map = await ocr_extract(file_b64, mime, n)

        per_q = []
        total = 0.0
        max_total = 0.0
        confidences = []
        for q in questions:
            q_no = q["q_no"]
            ocr_item = ocr_map.get(q_no, {"text": "", "confidence": 0.0})
            student_ans = ocr_item["text"]
            confidence = ocr_item.get("confidence", 0.0)
            confidences.append(confidence)
            ev = await evaluate_answer(
                question=q["question"],
                expected_answer=q["expected_answer"],
                keywords=q.get("keywords", []),
                student_answer=student_ans,
                max_marks=q["max_marks"],
                step_marks=q.get("step_marks", []),
                negative_marks=q.get("negative_marks", 0),
                mode=schema.get("grading_mode", "moderate"),
            )
            per_q.append({
                "q_no": q_no,
                "question": q["question"],
                "student_answer": student_ans,
                "ocr_confidence": round(confidence, 2),
                "max_marks": q["max_marks"],
                "awarded": ev["awarded"],
                "semantic_score": ev["semantic_score"],
                "keyword_score": ev["keyword_score"],
                "missing_keywords": ev["missing_keywords"],
                "incorrect_steps": ev["incorrect_steps"],
                "feedback": ev["feedback"],
                "overridden": False,
            })
            total += ev["awarded"]
            max_total += q["max_marks"]

        pct = (total / max_total * 100) if max_total > 0 else 0
        avg_conf = (sum(confidences) / len(confidences)) if confidences else 0.0
        result_id = str(uuid.uuid4())
        await db.results.insert_one({
            "id": result_id,
            "evaluation_id": eval_id,
            "owner_id": owner_id,
            "student_name": student_name,
            "file_b64": file_b64,
            "mime": mime,
            "per_question": per_q,
            "total_awarded": round(total, 2),
            "total_max": max_total,
            "percentage": round(pct, 2),
            "grade": grade_from_pct(pct),
            "ocr_confidence_avg": round(avg_conf, 2),
            "plagiarism": [],
            "share_token": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

        await db.evaluations.update_one(
            {"id": eval_id},
            {"$inc": {"progress.done": 1}}
        )
    except Exception as e:
        log.exception("sheet processing failed: %s", e)
        await db.evaluations.update_one(
            {"id": eval_id},
            {"$inc": {"progress.done": 1}, "$push": {"errors": str(e)}}
        )


@api.post("/evaluations/{eid}/upload")
async def upload_sheets(
    eid: str,
    files: List[UploadFile] = File(...),
    student_names: str = Form(""),  # comma-separated
    user: dict = Depends(get_current_user),
):
    ev = await db.evaluations.find_one({"id": eid, "owner_id": user["id"]}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Evaluation not found")

    names = [n.strip() for n in student_names.split(",")] if student_names else []
    schema = ev["schema_snapshot"]

    # Validate + read all files
    sheets = []
    for i, f in enumerate(files):
        mime = (f.content_type or "image/jpeg").lower()
        if mime not in ALLOWED_MIMES:
            raise HTTPException(400, f"Unsupported file type: {mime}. Allowed: jpeg, png, webp, pdf.")
        content = await f.read()
        if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
            raise HTTPException(413, f"File '{f.filename}' exceeds {MAX_UPLOAD_MB}MB limit")
        b64 = base64.b64encode(content).decode("utf-8")
        sname = names[i] if i < len(names) and names[i] else f.filename or f"Student {i+1}"
        sheets.append((sname, b64, mime))

    await db.evaluations.update_one(
        {"id": eid},
        {"$set": {"status": "processing"}, "$inc": {"progress.total": len(sheets)}}
    )

    async def runner():
        await asyncio.gather(*[
            _process_sheet(eid, user["id"], schema, sn, b, m) for sn, b, m in sheets
        ])
        await _detect_plagiarism(eid, user["id"], ev.get("title", "Evaluation"))
        await db.evaluations.update_one({"id": eid}, {"$set": {"status": "completed"}})
        await _notify(user["id"], "evaluation_completed", f"'{ev.get('title', 'Evaluation')}' completed.", eid)

    asyncio.create_task(runner())
    await audit(user["id"], "sheets_uploaded", eid, {"count": len(sheets)})
    return {"ok": True, "queued": len(sheets)}


async def _detect_plagiarism(eval_id: str, owner_id: str, eval_title: str):
    """Detect duplicate / similar answers across results."""
    results = await db.results.find({"evaluation_id": eval_id}, {"_id": 0}).to_list(2000)
    flagged_count = 0
    for i, a in enumerate(results):
        flagged = []
        for j, b in enumerate(results):
            if i == j:
                continue
            ta = " ".join(p.get("student_answer", "") for p in a["per_question"])
            tb = " ".join(p.get("student_answer", "") for p in b["per_question"])
            sim = jaccard_similarity(ta, tb)
            if sim >= 0.6:
                flagged.append({"student": b["student_name"], "similarity": round(sim, 2)})
        if flagged:
            flagged_count += 1
            await db.results.update_one({"id": a["id"]}, {"$set": {"plagiarism": flagged}})
    if flagged_count:
        await _notify(owner_id, "plagiarism_detected", f"{flagged_count} similar answer sheet(s) flagged in '{eval_title}'.", eval_id)


@api.get("/results/{rid}")
async def get_result(rid: str, user: dict = Depends(get_current_user)):
    r = await db.results.find_one({"id": rid, "owner_id": user["id"]}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Result not found")
    return r


@api.put("/results/{rid}/override")
async def override_marks(rid: str, req: OverrideReq, user: dict = Depends(get_current_user)):
    r = await db.results.find_one({"id": rid, "owner_id": user["id"]}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Result not found")
    new_q = []
    new_total = 0.0
    for q in r["per_question"]:
        if q["q_no"] == req.q_no:
            q["awarded"] = req.awarded
            q["overridden"] = True
            if req.feedback:
                q["feedback"] = req.feedback
        new_total += q["awarded"]
        new_q.append(q)
    pct = (new_total / r["total_max"] * 100) if r["total_max"] > 0 else 0
    await db.results.update_one(
        {"id": rid},
        {"$set": {
            "per_question": new_q,
            "total_awarded": round(new_total, 2),
            "percentage": round(pct, 2),
            "grade": grade_from_pct(pct),
        }}
    )
    await audit(user["id"], "marks_overridden", rid, {"q_no": req.q_no, "awarded": req.awarded})
    return {"ok": True, "total_awarded": round(new_total, 2), "percentage": round(pct, 2)}


# ============================== DASHBOARD / ANALYTICS ==============================
@api.get("/dashboard/stats")
async def dashboard_stats(user: dict = Depends(get_current_user)):
    schemas_count = await db.schemas.count_documents({"owner_id": user["id"]})
    evals_count = await db.evaluations.count_documents({"owner_id": user["id"]})
    results_count = await db.results.count_documents({"owner_id": user["id"]})

    # Class average across all results
    pipeline = [
        {"$match": {"owner_id": user["id"]}},
        {"$group": {"_id": None, "avg": {"$avg": "$percentage"}}},
    ]
    avg_cur = db.results.aggregate(pipeline)
    avg = 0
    async for d in avg_cur:
        avg = d.get("avg", 0) or 0

    # Recent evaluations
    recent = await db.evaluations.find(
        {"owner_id": user["id"]}, {"_id": 0, "schema_snapshot": 0}
    ).sort("created_at", -1).limit(5).to_list(5)

    # Grade distribution
    grade_pipeline = [
        {"$match": {"owner_id": user["id"]}},
        {"$group": {"_id": "$grade", "count": {"$sum": 1}}},
    ]
    grades = []
    async for d in db.results.aggregate(grade_pipeline):
        grades.append({"grade": d["_id"], "count": d["count"]})

    return {
        "schemas": schemas_count,
        "evaluations": evals_count,
        "students": results_count,
        "class_avg": round(avg, 2),
        "recent_evaluations": recent,
        "grade_distribution": grades,
    }


@api.get("/evaluations/{eid}/analytics")
async def eval_analytics(eid: str, user: dict = Depends(get_current_user)):
    ev = await db.evaluations.find_one({"id": eid, "owner_id": user["id"]}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Evaluation not found")
    results = await db.results.find({"evaluation_id": eid}, {"_id": 0, "file_b64": 0}).to_list(2000)
    if not results:
        return {"toppers": [], "avg": 0, "question_wise": [], "weak_topics": [], "grade_distribution": []}

    sorted_r = sorted(results, key=lambda r: r["total_awarded"], reverse=True)
    toppers = [{"student_name": r["student_name"], "total_awarded": r["total_awarded"], "percentage": r["percentage"], "grade": r["grade"]} for r in sorted_r[:5]]
    avg = sum(r["percentage"] for r in results) / len(results)

    # Question-wise performance
    q_data: Dict[int, Dict[str, Any]] = {}
    for r in results:
        for pq in r["per_question"]:
            qn = pq["q_no"]
            d = q_data.setdefault(qn, {"q_no": qn, "question": pq["question"], "total_awarded": 0, "max_total": 0, "count": 0, "missing_keywords": {}})
            d["total_awarded"] += pq["awarded"]
            d["max_total"] += pq["max_marks"]
            d["count"] += 1
            for k in pq.get("missing_keywords", []):
                d["missing_keywords"][k] = d["missing_keywords"].get(k, 0) + 1
    qw = []
    for qn, d in sorted(q_data.items()):
        avg_pct = (d["total_awarded"] / d["max_total"] * 100) if d["max_total"] else 0
        qw.append({
            "q_no": qn,
            "question": d["question"][:80],
            "avg_pct": round(avg_pct, 1),
            "avg_marks": round(d["total_awarded"] / d["count"], 2) if d["count"] else 0,
            "max_marks": d["max_total"] / d["count"] if d["count"] else 0,
        })

    # Weak topics = top missing keywords
    all_missing: Dict[str, int] = {}
    for d in q_data.values():
        for k, c in d["missing_keywords"].items():
            all_missing[k] = all_missing.get(k, 0) + c
    weak = sorted([{"keyword": k, "count": c} for k, c in all_missing.items()], key=lambda x: x["count"], reverse=True)[:8]

    # Grade distribution
    gd: Dict[str, int] = {}
    for r in results:
        gd[r["grade"]] = gd.get(r["grade"], 0) + 1
    grade_dist = [{"grade": k, "count": v} for k, v in gd.items()]

    return {
        "toppers": toppers,
        "avg": round(avg, 2),
        "question_wise": qw,
        "weak_topics": weak,
        "grade_distribution": grade_dist,
    }


@api.get("/students/history")
async def student_history(q: str = "", user: dict = Depends(get_current_user)):
    query = {"owner_id": user["id"]}
    if q:
        query["student_name"] = {"$regex": re.escape(q), "$options": "i"}
    docs = await db.results.find(query, {"_id": 0, "file_b64": 0, "per_question": 0}).sort("created_at", -1).limit(200).to_list(200)
    return docs


@api.get("/audit-logs")
async def get_audit_logs(user: dict = Depends(get_current_user)):
    docs = await db.audit_logs.find({"user_id": user["id"]}, {"_id": 0}).sort("ts", -1).limit(100).to_list(100)
    return docs


# ============================== EXPORTS ==============================
@api.get("/exports/csv/{eid}")
async def export_csv(eid: str, user: dict = Depends(get_current_user)):
    ev = await db.evaluations.find_one({"id": eid, "owner_id": user["id"]}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Evaluation not found")
    results = await db.results.find({"evaluation_id": eid}, {"_id": 0, "file_b64": 0}).to_list(2000)

    buf = io.StringIO()
    w = csv.writer(buf)
    schema = ev["schema_snapshot"]
    qcols = [f"Q{q['q_no']} ({q['max_marks']})" for q in schema["questions"]]
    w.writerow(["Student", "Total", "Max", "Percentage", "Grade"] + qcols)
    for r in results:
        row = [r["student_name"], r["total_awarded"], r["total_max"], r["percentage"], r["grade"]]
        per = {p["q_no"]: p["awarded"] for p in r["per_question"]}
        for q in schema["questions"]:
            row.append(per.get(q["q_no"], 0))
        w.writerow(row)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{ev["title"]}_results.csv"'},
    )


# ============================== TEMPLATES (PUBLIC SCHEMAS) ==============================
@api.get("/templates")
async def list_templates(user: dict = Depends(get_current_user)):
    docs = await db.schemas.find({"is_public": True}, {"_id": 0}).sort("created_at", -1).limit(200).to_list(200)
    # Attach owner display
    owner_ids = list({d["owner_id"] for d in docs})
    if owner_ids:
        owners = await db.users.find({"id": {"$in": owner_ids}}, {"_id": 0, "id": 1, "name": 1}).to_list(500)
        owner_map = {o["id"]: o["name"] for o in owners}
        for d in docs:
            d["owner_name"] = owner_map.get(d["owner_id"], "Unknown")
            d["is_mine"] = d["owner_id"] == user["id"]
    return docs


@api.post("/templates/{sid}/clone")
async def clone_template(sid: str, user: dict = Depends(get_current_user)):
    src = await db.schemas.find_one({"id": sid, "is_public": True}, {"_id": 0})
    if not src:
        raise HTTPException(404, "Template not found or not public")
    new_id = str(uuid.uuid4())
    src["id"] = new_id
    src["owner_id"] = user["id"]
    src["is_public"] = False
    src["cloned_from"] = sid
    src["created_at"] = datetime.now(timezone.utc).isoformat()
    await db.schemas.insert_one(src)
    await audit(user["id"], "template_cloned", new_id, {"source": sid})
    return clean_doc(src)


# ============================== SHARE / PUBLIC RESULT ==============================
@api.post("/results/{rid}/share")
async def create_share(rid: str, user: dict = Depends(get_current_user)):
    r = await db.results.find_one({"id": rid, "owner_id": user["id"]}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Result not found")
    token = r.get("share_token") or secrets.token_urlsafe(16)
    await db.results.update_one({"id": rid}, {"$set": {"share_token": token}})
    await audit(user["id"], "result_shared", rid)
    return {"share_token": token}


@api.delete("/results/{rid}/share")
async def revoke_share(rid: str, user: dict = Depends(get_current_user)):
    await db.results.update_one({"id": rid, "owner_id": user["id"]}, {"$set": {"share_token": None}})
    await audit(user["id"], "result_share_revoked", rid)
    return {"ok": True}


@api.get("/public/results/{token}")
async def public_result(token: str):
    r = await db.results.find_one({"share_token": token}, {"_id": 0, "owner_id": 0})
    if not r:
        raise HTTPException(404, "Shared result not found or revoked")
    ev = await db.evaluations.find_one({"id": r["evaluation_id"]}, {"_id": 0, "owner_id": 0})
    return {"result": r, "evaluation_title": ev.get("title") if ev else "", "subject": ev.get("schema_snapshot", {}).get("subject", "") if ev else "", "exam_name": ev.get("schema_snapshot", {}).get("exam_name", "") if ev else ""}


# ============================== NOTIFICATIONS ==============================
@api.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    docs = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("ts", -1).limit(50).to_list(50)
    return docs


@api.get("/notifications/unread-count")
async def unread_count(user: dict = Depends(get_current_user)):
    n = await db.notifications.count_documents({"user_id": user["id"], "read": False})
    return {"count": n}


@api.post("/notifications/{nid}/read")
async def mark_read(nid: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": nid, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}


@api.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}


# ============================== ADDITIONAL EXPORTS ==============================
@api.get("/exports/excel/{eid}")
async def export_excel(eid: str, user: dict = Depends(get_current_user)):
    ev = await db.evaluations.find_one({"id": eid, "owner_id": user["id"]}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Evaluation not found")
    results = await db.results.find({"evaluation_id": eid}, {"_id": 0, "file_b64": 0}).to_list(2000)
    data = build_excel(ev, results)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{ev["title"]}_results.xlsx"'},
    )


@api.get("/exports/pdf/{rid}")
async def export_pdf(rid: str, user: dict = Depends(get_current_user)):
    r = await db.results.find_one({"id": rid, "owner_id": user["id"]}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Result not found")
    ev = await db.evaluations.find_one({"id": r["evaluation_id"]}, {"_id": 0})
    data = build_pdf_report(r, ev or {})
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{r["student_name"]}_report.pdf"'},
    )


@api.get("/exports/google-classroom/{eid}")
async def export_gc(eid: str, user: dict = Depends(get_current_user)):
    ev = await db.evaluations.find_one({"id": eid, "owner_id": user["id"]}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Evaluation not found")
    results = await db.results.find({"evaluation_id": eid}, {"_id": 0, "file_b64": 0}).to_list(2000)
    csv_text = build_google_classroom_csv(ev, results)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{ev["title"]}_google_classroom.csv"'},
    )


# ============================== ROOT ==============================
@api.get("/")
async def root():
    return {"name": "AI Teacher Assistant API", "status": "ok"}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


@app.on_event("shutdown")
async def shutdown_db():
    client.close()
