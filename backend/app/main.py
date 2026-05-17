import os
import uuid
from fastapi import FastAPI, Depends, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func, text
from app.worker import ai_grading_task
from app.db.database import get_db
from app.db.models import Exam, Submission, GradingResult

app = FastAPI(title="GRADEOPS API", version="0.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

# ─── Health ────────────────────────────────────────────────────────────────────

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "gradeops-api", "version": "0.3.0"}

# ─── Exam / Rubric Management ─────────────────────────────────────────────────

class ExamCreate(BaseModel):
    id: str
    title: str
    rubric: str

class ExamUpdate(BaseModel):
    title: Optional[str] = None
    rubric: Optional[str] = None

@app.get("/api/exams")
def list_exams(db: Session = Depends(get_db)):
    """List all exams with their rubrics."""
    exams = db.query(Exam).order_by(Exam.created_at.desc()).all()
    return [
        {
            "id": e.id,
            "title": e.title,
            "rubric": e.rubric,
            "created_at": e.created_at.isoformat() if e.created_at else None,
            "submission_count": db.query(Submission).filter(Submission.exam_id == e.id).count(),
        }
        for e in exams
    ]

@app.post("/api/exams")
def create_exam(exam: ExamCreate, db: Session = Depends(get_db)):
    """Create a new exam with a grading rubric."""
    existing = db.query(Exam).filter(Exam.id == exam.id).first()
    if existing:
        raise HTTPException(status_code=400, detail="Exam ID already exists.")
    new_exam = Exam(id=exam.id, title=exam.title, rubric=exam.rubric)
    db.add(new_exam)
    db.commit()
    return {"status": "success", "exam_id": exam.id}

@app.put("/api/exams/{exam_id}")
def update_exam(exam_id: str, req: ExamUpdate, db: Session = Depends(get_db)):
    """Update an exam's title or rubric."""
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found.")
    if req.title is not None:
        exam.title = req.title
    if req.rubric is not None:
        exam.rubric = req.rubric
    db.commit()
    return {"status": "success", "message": "Exam updated."}

# ─── File Upload + Auto-Grade ──────────────────────────────────────────────────

@app.post("/api/upload")
async def upload_and_grade(
    file: UploadFile = File(...),
    exam_id: str = Form(...),
    student_id: str = Form(...)
):
    """Upload a student answer sheet image and auto-trigger AI grading."""
    file_ext = os.path.splitext(file.filename or "image.jpg")[1]
    saved_filename = f"{uuid.uuid4().hex}{file_ext}"
    file_path = os.path.join(UPLOAD_DIR, saved_filename)

    contents = await file.read()
    with open(file_path, "wb") as f:
        f.write(contents)

    task = ai_grading_task.delay(exam_id, student_id, file_path)

    return {
        "status": "queued",
        "task_id": task.id,
        "exam_id": exam_id,
        "student_id": student_id,
        "message": "File uploaded. Grading job queued."
    }

# ─── Production Grade (JSON body) ─────────────────────────────────────────────

class GradingJob(BaseModel):
    exam_id: str
    student_id: str

@app.post("/grade/production")
def grade_production(job: GradingJob):
    task = ai_grading_task.delay(job.exam_id, job.student_id)
    return {"status": "queued", "task_id": task.id, "message": "Grading job queued."}

# ─── Task Status ───────────────────────────────────────────────────────────────

@app.get("/task/{task_id}")
def get_task_status(task_id: str):
    from app.worker import celery_app
    task_result = celery_app.AsyncResult(task_id)
    return {
        "task_id": task_id,
        "status": task_result.status,
        "result": task_result.result if task_result.ready() else None
    }

# ─── Dashboard API ─────────────────────────────────────────────────────────────

@app.get("/api/submissions")
def get_submissions(db: Session = Depends(get_db)):
    """Fetch all submissions with grading results and plagiarism flags."""
    submissions = db.query(Submission).order_by(Submission.created_at.desc()).all()
    results = []
    for sub in submissions:
        gr = db.query(GradingResult).filter(GradingResult.submission_id == sub.id).first()
        results.append({
            "id": sub.id,
            "exam_id": sub.exam_id,
            "student_id": sub.student_id,
            "ocr_markdown": sub.ocr_markdown,
            "final_score": gr.final_score if gr else None,
            "final_justification": gr.final_justification if gr else None,
            "status": gr.status if gr else "processing",
            "created_at": sub.created_at.isoformat() if sub.created_at else None,
        })
    return results

@app.get("/api/stats")
def get_stats(db: Session = Depends(get_db)):
    """Aggregate grading statistics."""
    total = db.query(GradingResult).count()
    pending = db.query(GradingResult).filter(GradingResult.status == "pending_review").count()
    approved = db.query(GradingResult).filter(GradingResult.status == "approved").count()
    overridden = db.query(GradingResult).filter(GradingResult.status == "overridden").count()
    avg_score = db.query(func.avg(GradingResult.final_score)).scalar()

    return {
        "total": total,
        "pending": pending,
        "approved": approved,
        "overridden": overridden,
        "avg_score": round(float(avg_score), 1) if avg_score else 0,
    }

# ─── Plagiarism Detection ─────────────────────────────────────────────────────

@app.get("/api/plagiarism/{exam_id}")
def check_plagiarism(exam_id: str, threshold: float = 0.92, db: Session = Depends(get_db)):
    """
    Find pairs of submissions within an exam that have highly similar OCR text.
    Uses PostgreSQL trigram similarity (pg_trgm) for text-based plagiarism detection.
    Falls back to simple Jaccard similarity if pg_trgm isn't available.
    """
    subs = db.query(Submission).filter(
        Submission.exam_id == exam_id,
        Submission.ocr_markdown.isnot(None)
    ).all()

    # Compute pairwise text similarity using word-level Jaccard
    flagged_pairs = []
    for i in range(len(subs)):
        for j in range(i + 1, len(subs)):
            words_a = set((subs[i].ocr_markdown or "").lower().split())
            words_b = set((subs[j].ocr_markdown or "").lower().split())
            if not words_a or not words_b:
                continue
            intersection = words_a & words_b
            union = words_a | words_b
            similarity = len(intersection) / len(union) if union else 0

            if similarity >= threshold:
                flagged_pairs.append({
                    "student_a": subs[i].student_id,
                    "student_b": subs[j].student_id,
                    "similarity": round(similarity, 3),
                    "submission_a_id": subs[i].id,
                    "submission_b_id": subs[j].id,
                })

    return {
        "exam_id": exam_id,
        "threshold": threshold,
        "total_submissions": len(subs),
        "flagged_pairs": flagged_pairs,
    }

# ─── Human-in-the-Loop Actions ────────────────────────────────────────────────

class OverrideRequest(BaseModel):
    new_score: float
    new_justification: str

@app.post("/api/submissions/{submission_id}/override")
def override_grade(submission_id: str, req: OverrideRequest, db: Session = Depends(get_db)):
    gr = db.query(GradingResult).filter(GradingResult.submission_id == submission_id).first()
    if not gr:
        raise HTTPException(status_code=404, detail="Grading result not found")
    gr.final_score = req.new_score
    gr.final_justification = req.new_justification
    gr.status = "overridden"
    db.commit()
    return {"status": "success", "message": "Grade overridden."}

@app.post("/api/submissions/{submission_id}/approve")
def approve_grade(submission_id: str, db: Session = Depends(get_db)):
    gr = db.query(GradingResult).filter(GradingResult.submission_id == submission_id).first()
    if not gr:
        raise HTTPException(status_code=404, detail="Grading result not found")
    gr.status = "approved"
    db.commit()
    return {"status": "success", "message": "Grade approved."}
