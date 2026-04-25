# PRD - AI Teacher Assistant

## Original Problem
Build a full-stack AI-powered web app for automatic paper evaluation. Teachers upload marking schemas + scanned answer sheets; system uses OCR + LLM semantic evaluation to grade and produce class analytics, with manual override.

## Architecture
- Backend: FastAPI + MongoDB (Motor) with JWT auth, file uploads in base64
- Frontend: React + react-router + Shadcn/UI + Recharts
- AI: emergentintegrations + Gemini 3 Flash (eval) + Gemini Vision (OCR with confidence)
- Plagiarism: Jaccard similarity over concatenated answers
- Exports: openpyxl (Excel), reportlab (PDF), CSV

## Personas
- Teacher: creates schemas, uploads sheets, reviews & overrides marks, exports
- Admin: extra audit/compliance access (same UI, role flag)
- Public viewer (parent/student): views shared report via /r/:token (no auth)

## Implemented (Feb 2026)

### v1 (60/60 backend tests passing)
- JWT auth + bcrypt + role (teacher/admin)
- Schemas CRUD with multi-question, keywords, step-marks, max/negative, grading mode
- Async bulk OCR + AI eval, per-question feedback + missing keywords
- Manual mark override with auto recompute
- Class analytics: toppers, weak topics, question-wise %, grade distribution
- Plagiarism Jaccard ≥0.6 flag
- Searchable student history, audit logs
- CSV export
- Beautiful Swiss/high-contrast UI, sidebar layout

### v2 (P1 + P2 + Hardening)
- **Excel export** (.xlsx with Results + Summary sheets)
- **Per-student PDF report** (reportlab)
- **Google Classroom CSV** export (GC-ready columns)
- **Shareable result links** (`/r/:token` public viewer, no auth)
- **Schema templates marketplace** (`is_public` flag, browse + clone)
- **In-app notifications** (bell + unread count, auto on eval complete + plagiarism)
- **OCR confidence per question** (chip on result detail; avg per result)
- **Mobile camera capture** (`capture="environment"` on mobile)
- **MIME validation** (image/jpeg, png, webp, pdf only) + 15MB size cap
- **Regex escape** in student history search

## Backlog
P2 remaining: LMS OAuth (full Google Classroom posting), web push notifications, Resend email integration, share-link expiry/rate-limit
P3: handwriting confidence dashboard chart, multi-page PDF answer sheet handling, role-based admin dashboard, auto-grading nightly batch

## Next Tasks
- Optional: Resend integration if user wants real email
- Refactor server.py (729 LOC) into routers
- Add Whisper voice feedback per student (future)
