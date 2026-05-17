from celery import Celery
import time
import os
from app.services.vision import extract_handwriting_with_vlm
from app.services.grading_agent import app as grading_agent_app
from app.db.database import SessionLocal
from app.db.models import Exam, Submission, GradingResult

# Initialize Celery
# Redis acts as both the "broker" (the queue holding pending jobs)
# and the "backend" (where results/status are stored).
celery_app = Celery(
    "gradeops_worker",
    broker=os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/0"),
    backend=os.getenv("CELERY_RESULT_BACKEND", "redis://localhost:6379/0")
)

celery_app.conf.update(
    task_track_started=True,
    task_acks_late=True,
)

@celery_app.task(name="gradeops.tasks.ai_grading", bind=True, max_retries=3)
def ai_grading_task(self, exam_id: str, student_id: str, image_path: str = None):
    """
    Background task that runs the AI Grading Pipeline and saves to Postgres.
    """
    print(f"[CELERY WORKER] Starting grading pipeline for Student {student_id} on Exam {exam_id}...")
    
    # In a real scenario, we would download the image from S3 based on the submission ID.
    # For now, we use a local mock image if none is provided.
    if not image_path:
        image_path = "/Users/shaliniaggarwal/Downloads/20231106_203329.jpg"
        
    try:
        db = SessionLocal()
        
        # Step 1: Vision VLM extracts handwritten text
        print("[CELERY WORKER] Phase 1: Running Vision OCR...")
        extracted_markdown = extract_handwriting_with_vlm(image_path)
        
        # Step 2: Agentic Workflow evaluates, criticizes, and revises
        print("[CELERY WORKER] Phase 2: Running LangGraph Agent...")
        
        # Fetch the rubric from the database (if the instructor defined one)
        exam = db.query(Exam).filter(Exam.id == exam_id).first()
        rubric_text = (exam.rubric if exam and exam.rubric else
            "100 points for full cellular respiration equation. "
            "80 points if ATP is present but incomplete. 0 points otherwise.")
        
        initial_state = {
            "student_answer": extracted_markdown,
            "rubric": rubric_text,
            "revision_count": 0
        }
        
        # We invoke the LangGraph agent and get the final state
        final_state = grading_agent_app.invoke(initial_state)
        
        print(f"[CELERY WORKER] Grading Complete! Final Score: {final_state.get('final_score')}")
        
        # Step 3: Save results to PostgreSQL Database
        print("[CELERY WORKER] Phase 3: Saving result to PostgreSQL...")
        
        # Mock UUID for testing
        submission_id = f"sub_{student_id}_{exam_id}"
        submission = db.query(Submission).filter(Submission.id == submission_id).first()
        if not submission:
            # Ensure the Exam row exists (FK constraint)
            exam = db.query(Exam).filter(Exam.id == exam_id).first()
            if not exam:
                exam = Exam(id=exam_id, title=f"Exam {exam_id}")
                db.add(exam)
                db.commit()
            
            submission = Submission(
                id=submission_id,
                exam_id=exam_id,
                student_id=student_id,
                ocr_markdown=extracted_markdown
            )
            db.add(submission)
            db.commit()
            
        # Create or update grading result
        grading_result = db.query(GradingResult).filter(GradingResult.submission_id == submission_id).first()
        if not grading_result:
            grading_result = GradingResult(submission_id=submission_id)
            db.add(grading_result)
            
        grading_result.final_score = final_state.get("final_score")
        grading_result.final_justification = final_state.get("final_justification")
        grading_result.status = "pending_review"
        
        db.commit()
        db.close()
        
        return {
            "status": "success",
            "exam_id": exam_id,
            "student_id": student_id,
            "final_score": final_state.get("final_score"),
            "db_submission_id": submission_id
        }
        
    except Exception as exc:
        print(f"[CELERY WORKER] Error during grading: {exc}")
        # Automatically retry the task if it fails (e.g., API timeout)
        raise self.retry(exc=exc, countdown=10)
