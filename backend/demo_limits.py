import time

from collections import deque
from threading import Lock

from fastapi import HTTPException

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from models import (
    APIEndpoint,
    MonitoringLog,
    utc_now
)

import config


write_times = deque()

write_lock = Lock()


def limit_demo_writes():

    if not config.IS_PRODUCTION:
        yield
        return

    if not write_lock.acquire(blocking=False):
        raise HTTPException(
            status_code=429,
            detail="Another operation is running. Please try again."
        )

    try:
        now = time.monotonic()

        # Remove request timestamps older
        # than one minute.
        while write_times and now - write_times[0] >= 60:
            write_times.popleft()

        if len(write_times) >= config.MAX_WRITES_PER_MINUTE:
            raise HTTPException(
                status_code=429,
                detail="Demo request limit reached. Try again shortly."
            )

        write_times.append(now)

        yield

    finally:
        write_lock.release()


def validate_demo_configuration(
    db: Session,
    check_interval: int,
    creating: bool = False
):

    if not config.IS_PRODUCTION:
        return

    if check_interval < config.MIN_CHECK_INTERVAL:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Public demo requires a monitoring interval "
                f"of at least {config.MIN_CHECK_INTERVAL} seconds."
            )
        )

    if creating:

        total_apis = db.scalar(
            select(func.count(APIEndpoint.id))
        )

        if total_apis >= config.MAX_APIS:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Public demo supports a maximum "
                    f"of {config.MAX_APIS} registered APIs."
                )
            )


def validate_manual_check(
    api_id: int,
    db: Session
):

    if not config.IS_PRODUCTION:
        return

    last_checked = db.scalar(
        select(
            func.max(MonitoringLog.checked_at)
        ).where(
            MonitoringLog.api_id == api_id
        )
    )

    if last_checked is None:
        return

    elapsed = (
        utc_now() - last_checked
    ).total_seconds()

    if elapsed < config.MANUAL_CHECK_COOLDOWN:
        raise HTTPException(
            status_code=429,
            detail=(
                f"Please wait at least "
                f"{config.MANUAL_CHECK_COOLDOWN} seconds "
                f"between monitoring checks."
            )
        )