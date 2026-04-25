"""Export utilities: Excel, PDF, Google Classroom CSV."""
import io
import csv
from typing import Dict, Any
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle


# =================== EXCEL ===================
def build_excel(eval_doc: Dict[str, Any], results: list) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Results"

    schema = eval_doc["schema_snapshot"]
    qcols = [f"Q{q['q_no']} ({q['max_marks']})" for q in schema["questions"]]
    headers = ["Student", "Total", "Max", "Percentage", "Grade"] + qcols

    header_font = Font(bold=True, color="FFFFFF", size=11)
    header_fill = PatternFill("solid", fgColor="4F46E5")
    border = Border(left=Side(style="thin", color="E5E5E5"),
                    right=Side(style="thin", color="E5E5E5"),
                    top=Side(style="thin", color="E5E5E5"),
                    bottom=Side(style="thin", color="E5E5E5"))

    for col, h in enumerate(headers, 1):
        c = ws.cell(row=1, column=col, value=h)
        c.font = header_font
        c.fill = header_fill
        c.alignment = Alignment(horizontal="center")
        c.border = border

    for row_idx, r in enumerate(results, 2):
        per = {p["q_no"]: p["awarded"] for p in r["per_question"]}
        row = [r["student_name"], r["total_awarded"], r["total_max"], r["percentage"], r["grade"]]
        for q in schema["questions"]:
            row.append(per.get(q["q_no"], 0))
        for col, val in enumerate(row, 1):
            c = ws.cell(row=row_idx, column=col, value=val)
            c.border = border
            if col >= 2:
                c.alignment = Alignment(horizontal="right")

    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = 16
    ws.column_dimensions["A"].width = 24

    # Summary sheet
    summary = wb.create_sheet("Summary")
    summary["A1"] = "Evaluation"
    summary["B1"] = eval_doc.get("title", "")
    summary["A2"] = "Subject"
    summary["B2"] = schema.get("subject", "")
    summary["A3"] = "Exam"
    summary["B3"] = schema.get("exam_name", "")
    summary["A4"] = "Total marks"
    summary["B4"] = schema.get("total_marks", 0)
    summary["A5"] = "Total students"
    summary["B5"] = len(results)
    if results:
        summary["A6"] = "Class average %"
        summary["B6"] = round(sum(r["percentage"] for r in results) / len(results), 2)
    for r in range(1, 7):
        summary.cell(row=r, column=1).font = Font(bold=True)

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.getvalue()


# =================== PDF (per-student report) ===================
def build_pdf_report(result: Dict[str, Any], eval_doc: Dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2 * cm, bottomMargin=2 * cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("title", parent=styles["Heading1"], fontSize=22, textColor=colors.HexColor("#111111"), spaceAfter=4)
    sub_style = ParagraphStyle("sub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#6B7280"), spaceAfter=14, alignment=0)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], fontSize=12, textColor=colors.HexColor("#111111"), spaceBefore=10, spaceAfter=6)
    body = ParagraphStyle("body", parent=styles["Normal"], fontSize=9.5, leading=13, textColor=colors.HexColor("#111111"))
    label = ParagraphStyle("label", parent=styles["Normal"], fontSize=7.5, textColor=colors.HexColor("#6B7280"), spaceAfter=2)

    schema = eval_doc.get("schema_snapshot", {})
    story = []
    story.append(Paragraph(f"Evaluation Report — {result['student_name']}", title_style))
    story.append(Paragraph(
        f"{schema.get('subject', '')} · {schema.get('exam_name', '')} · {eval_doc.get('title', '')}",
        sub_style,
    ))

    # Summary table
    summary_data = [
        ["Total Awarded", "Total Max", "Percentage", "Grade"],
        [
            f"{result['total_awarded']}",
            f"{result['total_max']}",
            f"{result['percentage']}%",
            result["grade"],
        ],
    ]
    t = Table(summary_data, colWidths=[4 * cm] * 4)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4F46E5")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, 1), [colors.HexColor("#F9FAFB")]),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E5E5")),
        ("FONTSIZE", (0, 1), (-1, 1), 14),
        ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(t)
    story.append(Spacer(1, 14))

    # Per-question
    story.append(Paragraph("Question-wise Evaluation", h2))
    for pq in result["per_question"]:
        story.append(Spacer(1, 4))
        q_header = f"<b>Q{pq['q_no']}.</b> {pq['question']} <font color='#6B7280'>({pq['awarded']}/{pq['max_marks']})</font>"
        story.append(Paragraph(q_header, body))
        story.append(Paragraph("Student answer:", label))
        ans = (pq.get("student_answer") or "(no answer detected)").replace("\n", "<br/>")
        story.append(Paragraph(f"<font color='#374151'>{ans[:1500]}</font>", body))
        if pq.get("missing_keywords"):
            story.append(Paragraph("Missing keywords:", label))
            story.append(Paragraph(", ".join(pq["missing_keywords"]), body))
        if pq.get("feedback"):
            story.append(Paragraph("Feedback:", label))
            story.append(Paragraph(pq["feedback"], body))
        story.append(Spacer(1, 6))

    if result.get("plagiarism"):
        story.append(Spacer(1, 6))
        story.append(Paragraph("Similarity Flags", h2))
        rows = [["Compared with", "Similarity"]] + [[p["student"], f"{int(p['similarity']*100)}%"] for p in result["plagiarism"]]
        t = Table(rows, colWidths=[10 * cm, 4 * cm])
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#FEE2E2")),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E5E5")),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
        ]))
        story.append(t)

    doc.build(story)
    buf.seek(0)
    return buf.getvalue()


# =================== Google Classroom CSV ===================
def build_google_classroom_csv(eval_doc: Dict[str, Any], results: list) -> str:
    """Google Classroom-ready CSV: Student name, Email, Score, Max, Comment."""
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Student Name", "Email", "Score", "Max Score", "Grade", "Feedback"])
    for r in results:
        feedback_lines = []
        for pq in r["per_question"][:3]:
            if pq.get("feedback"):
                feedback_lines.append(f"Q{pq['q_no']}: {pq['feedback']}")
        comment = " | ".join(feedback_lines)[:500]
        w.writerow([
            r["student_name"], "",
            r["total_awarded"], r["total_max"], r["grade"],
            comment,
        ])
    return buf.getvalue()
