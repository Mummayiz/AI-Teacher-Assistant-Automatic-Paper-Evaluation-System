"""AI service: Gemini Vision for OCR + Gemini 3 Flash for evaluation."""
import os
import json
import base64
import re
import uuid
import tempfile
from typing import List, Dict, Any
from emergentintegrations.llm.chat import LlmChat, UserMessage, FileContentWithMimeType

EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
MODEL_PROVIDER = "gemini"
MODEL_NAME = "gemini-3-flash-preview"


def _new_chat(system_message: str) -> LlmChat:
    return LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=str(uuid.uuid4()),
        system_message=system_message,
    ).with_model(MODEL_PROVIDER, MODEL_NAME)


def _save_temp(file_b64: str, mime: str) -> str:
    """Save base64 file to temp path. Returns path."""
    suffix = ".pdf" if "pdf" in mime else (".png" if "png" in mime else ".jpg")
    fd, path = tempfile.mkstemp(suffix=suffix)
    with os.fdopen(fd, "wb") as f:
        f.write(base64.b64decode(file_b64))
    return path


async def ocr_extract(file_b64: str, mime: str, num_questions: int) -> Dict[int, Dict[str, Any]]:
    """OCR an answer sheet via Gemini Vision. Returns mapping {q_no: {text, confidence}}."""
    path = _save_temp(file_b64, mime)
    try:
        chat = _new_chat(
            "You are an expert OCR system for handwritten and typed student answer sheets. "
            "Extract every question number and its corresponding answer from the page. "
            "Estimate handwriting recognition confidence per question (0.0-1.0). "
            "Return STRICT JSON only — no commentary, no markdown fences."
        )
        prompt = (
            f"This answer sheet contains responses to up to {num_questions} numbered questions.\n"
            "Extract each question's answer text. Be tolerant of handwriting variations, "
            "spelling, and grammar. Preserve mathematical notation and steps as written.\n"
            "Estimate confidence: 1.0 = perfectly clear, 0.5 = partially legible, 0.2 = mostly unreadable.\n\n"
            'Return JSON in this exact shape: {"answers": [{"q": 1, "text": "...", "confidence": 0.9}, ...]}'
        )
        msg = UserMessage(
            text=prompt,
            file_contents=[FileContentWithMimeType(file_path=path, mime_type=mime)],
        )
        resp = await chat.send_message(msg)
        return _parse_answers(resp)
    finally:
        try:
            os.remove(path)
        except Exception:
            pass


def _parse_answers(text: str) -> Dict[int, Dict[str, Any]]:
    """Parse JSON answers (with confidence) from LLM response."""
    cleaned = re.sub(r"```(?:json)?", "", text).replace("```", "").strip()
    try:
        data = json.loads(cleaned)
        result = {}
        for item in data.get("answers", []):
            q = int(item.get("q", 0))
            if q > 0:
                result[q] = {
                    "text": str(item.get("text", "")).strip(),
                    "confidence": float(item.get("confidence", 0.8)),
                }
        return result
    except Exception:
        result = {}
        for m in re.finditer(r"(?:Q|Question)\s*(\d+)[:.\)]\s*(.+?)(?=(?:Q|Question)\s*\d+[:.\)]|$)", text, re.IGNORECASE | re.DOTALL):
            result[int(m.group(1))] = {"text": m.group(2).strip(), "confidence": 0.6}
        return result


async def evaluate_answer(
    question: str,
    expected_answer: str,
    keywords: List[str],
    student_answer: str,
    max_marks: float,
    step_marks: List[Dict[str, Any]],
    negative_marks: float,
    mode: str = "moderate",
) -> Dict[str, Any]:
    """Evaluate a single answer using Gemini. Returns marks + feedback."""
    if not student_answer or not student_answer.strip():
        return {
            "awarded": 0.0,
            "max": max_marks,
            "missing_keywords": keywords,
            "incorrect_steps": [],
            "feedback": "No answer provided.",
            "semantic_score": 0.0,
            "keyword_score": 0.0,
        }

    strictness = {
        "strict": "Be strict. Penalize any deviation from the expected answer or missing key concepts.",
        "moderate": "Be fair. Reward semantic correctness even with different wording. Tolerate minor grammar/spelling errors.",
        "lenient": "Be lenient. Award partial marks generously for any correct concept or attempt.",
    }.get(mode, "Be fair and balanced.")

    steps_str = json.dumps(step_marks) if step_marks else "[]"
    keywords_str = ", ".join(keywords) if keywords else "(none)"

    chat = _new_chat(
        "You are an expert exam evaluator. Evaluate student answers using semantic understanding "
        "(not just keyword matching), step marking, and rubric rules. Always return STRICT JSON."
    )
    prompt = f"""Evaluate this student answer.

QUESTION: {question}
EXPECTED ANSWER: {expected_answer}
KEYWORDS: {keywords_str}
STEP MARKING: {steps_str}
MAX MARKS: {max_marks}
NEGATIVE MARKS (if completely wrong): {negative_marks}
GRADING MODE: {mode} — {strictness}

STUDENT ANSWER: {student_answer}

Evaluate by combining: (1) semantic similarity to expected answer, (2) keyword/concept coverage, (3) step-wise marking if applicable, (4) rubric rules.

Return JSON ONLY in this exact shape:
{{
  "awarded": <float marks awarded between -{negative_marks} and {max_marks}>,
  "semantic_score": <float 0-1>,
  "keyword_score": <float 0-1>,
  "missing_keywords": [<list of keywords missing>],
  "incorrect_steps": [<list of incorrect or missing steps>],
  "feedback": "<2-3 sentence feedback with improvement suggestions>"
}}"""

    resp = await chat.send_message(UserMessage(text=prompt))
    return _parse_eval(resp, max_marks, negative_marks, keywords)


def _parse_eval(text: str, max_marks: float, neg: float, keywords: List[str]) -> Dict[str, Any]:
    cleaned = re.sub(r"```(?:json)?", "", text).replace("```", "").strip()
    try:
        d = json.loads(cleaned)
        awarded = float(d.get("awarded", 0))
        awarded = max(-abs(neg), min(max_marks, awarded))
        return {
            "awarded": round(awarded, 2),
            "max": max_marks,
            "semantic_score": float(d.get("semantic_score", 0)),
            "keyword_score": float(d.get("keyword_score", 0)),
            "missing_keywords": d.get("missing_keywords", []),
            "incorrect_steps": d.get("incorrect_steps", []),
            "feedback": d.get("feedback", ""),
        }
    except Exception:
        return {
            "awarded": 0.0,
            "max": max_marks,
            "semantic_score": 0.0,
            "keyword_score": 0.0,
            "missing_keywords": keywords,
            "incorrect_steps": [],
            "feedback": "Evaluation parsing failed. Please retry or override manually.",
        }


def jaccard_similarity(a: str, b: str) -> float:
    """Simple Jaccard similarity for plagiarism detection between two answer texts."""
    if not a or not b:
        return 0.0
    sa = set(re.findall(r"\w+", a.lower()))
    sb = set(re.findall(r"\w+", b.lower()))
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / len(sa | sb)


def grade_from_pct(pct: float) -> str:
    if pct >= 90:
        return "A+"
    if pct >= 80:
        return "A"
    if pct >= 70:
        return "B"
    if pct >= 60:
        return "C"
    if pct >= 50:
        return "D"
    if pct >= 40:
        return "E"
    return "F"
