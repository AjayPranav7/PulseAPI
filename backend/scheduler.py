
import logging

from apscheduler.schedulers.background import (
    BackgroundScheduler
)

from sqlalchemy import select, func

from database import SessionLocal

from models import (
    APIEndpoint,
    MonitoringLog,
    utc_now
)

from monitor import (
    check_api,
    validate_monitor_url
)
from datetime import datetime, timezone, timedelta
from sqlalchemy import delete

import config


logger = logging.getLogger("uvicorn.error")


# Check database configurations every 30 seconds
POLL_INTERVAL = 30


def monitor_active_apis():

    # Retrieve IDs of all active APIs
    try:

        with SessionLocal() as db:

            statement = select(
                APIEndpoint.id
            ).where(
                APIEndpoint.is_active.is_(True)
            )

            api_ids = db.scalars(
                statement
            ).all()

    except Exception:

        logger.exception(
            "Failed to retrieve active APIs"
        )

        return


    # Process each active API
    for api_id in api_ids:

        try:

            with SessionLocal() as db:

                api = db.get(
                    APIEndpoint,
                    api_id
                )

                # Skip deleted or paused APIs
                if api is None or not api.is_active:
                    continue

                # Skip unsupported destinations
                try:
                    validate_monitor_url(api.url)

                except ValueError:
                    logger.debug(
                        "Skipping unsupported API %s",
                        api_id
                    )
                    continue

                # Retrieve latest monitoring timestamp
                statement = select(
                    func.max(MonitoringLog.checked_at)
                ).where(
                    MonitoringLog.api_id == api_id
                )

                last_checked = db.scalar(statement)

                # Check whether monitoring is due
                if last_checked is not None:

                    elapsed_seconds = (
                        utc_now() - last_checked
                    ).total_seconds()

                    if elapsed_seconds < api.check_interval:
                        continue

                # Reuse existing monitoring engine
                log = check_api(api, db)

                logger.info(
                    "Automatic check: API %s | %s | %s ms",
                    api_id,
                    "UP" if log.is_up else "DOWN",
                    log.response_time_ms
                )

        except Exception:

            logger.exception(
                "Automatic monitoring failed for API %s",
                api_id
            )

def purge_old_logs():

    cutoff = utc_now() - timedelta(
        days=config.LOG_RETENTION_DAYS
    )

    try:
        with SessionLocal() as db:

            statement = delete(
                MonitoringLog
            ).where(
                MonitoringLog.checked_at < cutoff
            )

            result = db.execute(statement)

            db.commit()

            logger.info(
                "Log cleanup completed: %s records deleted",
                result.rowcount
            )

    except Exception:
        logger.exception(
            "Monitoring log cleanup failed"
        )

# Initialize and start APScheduler
def start_scheduler():

    scheduler = BackgroundScheduler(
        timezone="UTC"
    )

    scheduler.add_job(
        monitor_active_apis,
        trigger="interval",
        seconds=POLL_INTERVAL,
        id="monitor_active_apis",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=30
    )
    if config.IS_PRODUCTION:

        scheduler.add_job(
        purge_old_logs,
        trigger="interval",
        hours=24,
        id="purge_old_logs",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
        next_run_time=datetime.now(timezone.utc)
    )
    scheduler.start()

    logger.info(
        "PulseAPI scheduler started"
    )

    return scheduler
