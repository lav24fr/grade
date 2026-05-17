from sqlalchemy import Column, Integer, String, Text, ForeignKey, DateTime, Float
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.database import Base
from pgvector.sqlalchemy import Vector

class Exam(Base):
    __tablename__ = "exams"

    id = Column(String, primary_key=True, index=True)
    title = Column(String, index=True)
    rubric = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    submissions = relationship("Submission", back_populates="exam")

class Submission(Base):
    __tablename__ = "submissions"

    id = Column(String, primary_key=True, index=True)
    exam_id = Column(String, ForeignKey("exams.id"))
    student_id = Column(String, index=True)
    image_url = Column(String)
    ocr_markdown = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # We add a vector column for similarity clustering (1536 dim for standard OpenAI embedding, 
    # but let's use 768 for generic embeddings like nomic or all-MiniLM)
    embedding = Column(Vector(768), nullable=True)

    exam = relationship("Exam", back_populates="submissions")
    grading_result = relationship("GradingResult", back_populates="submission", uselist=False)

class GradingResult(Base):
    __tablename__ = "grading_results"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    submission_id = Column(String, ForeignKey("submissions.id"), unique=True)
    final_score = Column(Float)
    final_justification = Column(Text)
    status = Column(String, default="pending_review") # pending_review, approved, overridden
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    submission = relationship("Submission", back_populates="grading_result")
