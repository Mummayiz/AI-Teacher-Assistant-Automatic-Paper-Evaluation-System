# PRD - AI Teacher Assistant

## Original Problem
Build a full-stack AI-powered web app for automatic paper evaluation. Teachers upload marking schemas + scanned answer sheets; system uses OCR + LLM semantic evaluation to grade and produce class analytics, with manual override.

## Architecture
- Backend: FastAPI + MongoDB (Motor) with JWT auth, file uploads in base64
- Frontend: React + react-router + Shadcn/UI + Recharts
- AI: emergentintegrations + Gemini 3 Flash (eval) + Gemini Vision (OCR)
- Plagiarism: Jaccard similarity over concatenated answers

## Personas
- Teacher: creates schemas, uploads sheets, reviews & overrides marks, exports
- Admin: extra audit/compliance access (same UI, role flag)

## Implemented (Feb 2026)
- JWT auth (register/login/me) — bcrypt + role
- Schemas CRUD with multi-question, keywords, step-marks, max/negative marks
- Evaluation creation, bulk file upload, async OCR + AI grade
- Per-question result with semantic + keyword scores, missing keywords, feedback
- Manual mark override with feedback
- Class analytics: toppers, weak topics, question-wise %, grade distribution
- Plagiarism / similarity detection (Jaccard ≥ 0.6 flag)
- Searchable student history
- Audit logs
- CSV export of evaluation results
- Beautiful Swiss/high-contrast UI with sidebar layout, Cabinet Grotesk + IBM Plex

## Backlog
P0: live progress polling polish, server-side PDF/Excel export
P1: email/share results, schema templates marketplace, notifications
P2: handwriting confidence display, advanced LMS integrations, mobile camera capture

## Next Tasks
- After user feedback, add PDF/Excel exports + email share + notifications
