
from contextlib import asynccontextmanager

from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError
from routes import router as api_router,analytics_router
from database import engine, Base, get_db
from scheduler import start_scheduler
from fastapi.middleware.cors import CORSMiddleware
from config import CORS_ORIGINS
import models



# Application startup and shutdown

@asynccontextmanager
async def lifespan(app: FastAPI):

    scheduler = None

    try:

        # Initialize database tables
        Base.metadata.create_all(bind=engine)

        # Start automatic monitoring
        scheduler = start_scheduler()

        # Application runs here
        yield

    finally:

        # Stop automatic monitoring
        try:

            if scheduler is not None:

                scheduler.shutdown(wait=True)

        finally:

            # Release database connections
            engine.dispose()



# Initialize FastAPI
app = FastAPI(
    title="PulseAPI",
    description="API Monitoring and Uptime Tracking System",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=[
        "GET", "POST", "PUT", "DELETE"
    ],
    allow_headers=["Content-Type"]
)

app.include_router(api_router)
app.include_router(analytics_router)

@app.get("/")
def root():
    return {
        "message": "Welcome to PulseAPI"
    }


@app.get("/health")
def health_check():
    return {
        "status": "UP",
        "service": "PulseAPI Backend"
    }


@app.get("/health/database")
def database_health(db: Session = Depends(get_db)):

    try:
        db.execute(text("SELECT 1"))

        return {
            "status": "UP",
            "database": "MySQL",
            "message": "Database connection successful"
        }

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )
