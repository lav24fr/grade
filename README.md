GRADEOPS — AI-assisted grading pipeline
=====================================

Quick start (using Docker Compose):

1. Copy the example env file and set keys:

   cp .env.example .env

2. Build and run services:

   docker compose up --build

Services:
- Postgres with pgvector (port 5432)
- Redis (port 6379)
- Backend API (port 8000)
- Celery worker (background grading tasks)
- Frontend dev server (port 5173)

Notes:
- The backend currently uses mock Vision/LLM calls when API keys are not set. Provide `GROQ_API_KEY` or other provider keys to enable real inference.
- To run locally without Docker, activate your Python venv in `/backend` and run `uvicorn app.main:app --reload`.
