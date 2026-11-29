import os

from pathlib import Path
from dotenv import load_dotenv


load_dotenv(
    Path(__file__).resolve().parent / ".env"
)


APP_ENV = os.getenv(
    "APP_ENV", "production"
).strip().lower()


if APP_ENV not in ("local", "production"):
    raise RuntimeError("Invalid APP_ENV")


IS_PRODUCTION = APP_ENV == "production"


CORS_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "CORS_ORIGINS", ""
    ).split(",")
    if origin.strip()
]


if IS_PRODUCTION:
    if not CORS_ORIGINS or "*" in CORS_ORIGINS:
        raise RuntimeError(
            "Configure explicit production CORS origins"
        )


MAX_APIS = 20

MIN_CHECK_INTERVAL = 300

MANUAL_CHECK_COOLDOWN = 30

MAX_WRITES_PER_MINUTE = 12

LOG_RETENTION_DAYS = 30