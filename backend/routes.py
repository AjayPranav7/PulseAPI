from fastapi import Query

from models import MonitoringLog

from schemas import MonitoringLogResponse

from monitor import (
    check_api,
    validate_monitor_url)

import logging

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
    status
)

from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from database import get_db
from models import APIEndpoint

from schemas import (
    APIEndpointCreate,
    APIEndpointResponse
)
from analytics import get_overview, get_api_analytics

from schemas import (
    OverviewAnalyticsResponse,
    APIAnalyticsResponse
)
from demo_limits import (
    limit_demo_writes,
    validate_demo_configuration,
    validate_manual_check
)

logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/apis",
    tags=["API Management"]
)


# Handle database transactions
def commit_changes(db: Session):

    try:
        db.commit()

    except SQLAlchemyError:
        db.rollback()

        logger.exception("Database transaction failed")

        raise HTTPException(
            status_code=500,
            detail="Database operation failed"
        )

# Find an API or return 404
def get_api_or_404(api_id: int, db: Session):

    api = db.get(APIEndpoint, api_id)

    if api is None:
        raise HTTPException(
            status_code=404,
            detail="API not found"
        )

    return api

def ensure_monitor_url(url: str) -> None:

    try:
        validate_monitor_url(url)

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        ) from exc

# CREATE - Register a new API
@router.post(
    "",
    response_model=APIEndpointResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit_demo_writes)]
)
def create_api(
    api: APIEndpointCreate,
    db: Session = Depends(get_db)
):

    ensure_monitor_url(str(api.url))

    validate_demo_configuration(
        db,
        api.check_interval,
        creating=True
    )

    new_api = APIEndpoint(
        **api.model_dump(mode="json")
    )

    db.add(new_api)

    commit_changes(db)

    db.refresh(new_api)

    return new_api


# READ - Retrieve all APIs
@router.get(
    "",
    response_model=list[APIEndpointResponse]
)
def get_all_apis(
    db: Session = Depends(get_db)
):

    statement = select(APIEndpoint).order_by(
        APIEndpoint.id
    )

    return db.scalars(statement).all()


# READ - Retrieve a specific API
@router.get(
    "/{api_id}",
    response_model=APIEndpointResponse
)
def get_api(
    api_id: int,
    db: Session = Depends(get_db)
):

    return get_api_or_404(api_id, db)


# UPDATE - Update API configuration
@router.put(
    "/{api_id}",
    response_model=APIEndpointResponse,
    dependencies=[Depends(limit_demo_writes)]
)
def update_api(
    api_id: int,
    updated_api: APIEndpointCreate,
    db: Session = Depends(get_db)
):

    api = get_api_or_404(api_id, db)

    ensure_monitor_url(str(updated_api.url))

    validate_demo_configuration(
        db,
        updated_api.check_interval
    )

    updated_data = updated_api.model_dump(
        mode="json"
    )

    for key, value in updated_data.items():
        setattr(api, key, value)

    commit_changes(db)

    db.refresh(api)

    return api


# DELETE - Delete an API
@router.delete(
    "/{api_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(limit_demo_writes)]
)
def delete_api(
    api_id: int,
    db: Session = Depends(get_db)
):

    api = get_api_or_404(api_id, db)

    db.delete(api)

    commit_changes(db)

    return Response(
        status_code=status.HTTP_204_NO_CONTENT
    )



# Manually check a registered API
@router.post(
    "/{api_id}/check",
    response_model=MonitoringLogResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit_demo_writes)]
)
def manual_check(
    api_id: int,
    db: Session = Depends(get_db)
):

    api = get_api_or_404(api_id, db)
    validate_manual_check(api_id, db)

    try:

        return check_api(api, db)

    except ValueError as exc:

        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )

    except SQLAlchemyError:

        db.rollback()

        logger.exception(
            "Failed to save monitoring result"
        )

        raise HTTPException(
            status_code=500,
            detail="Monitoring operation failed"
        )



# Retrieve monitoring history
@router.get(
    "/{api_id}/logs",
    response_model=list[MonitoringLogResponse]
)
def get_monitoring_logs(
    api_id: int,
    limit: int = Query(
        default=50,
        ge=1,
        le=500
    ),
    db: Session = Depends(get_db)
):

    get_api_or_404(api_id, db)

    statement = (
        select(MonitoringLog)
        .where(
            MonitoringLog.api_id == api_id
        )
        .order_by(
            MonitoringLog.checked_at.desc(),
            MonitoringLog.id.desc()
        )
        .limit(limit)
    )

    return db.scalars(statement).all()


analytics_router = APIRouter(
    prefix="/analytics",
    tags=["Analytics"]
)


@analytics_router.get(
    "/overview",
    response_model=OverviewAnalyticsResponse
)
def overview(db: Session = Depends(get_db)):
    return get_overview(db)


@analytics_router.get(
    "/apis",
    response_model=list[APIAnalyticsResponse]
)
def all_api_analytics(db: Session = Depends(get_db)):
    return get_api_analytics(db)


@analytics_router.get(
    "/apis/{api_id}",
    response_model=APIAnalyticsResponse
)
def individual_api_analytics(
    api_id: int,
    db: Session = Depends(get_db)
):
    results = get_api_analytics(db, api_id)

    if not results:
        raise HTTPException(
            status_code=404,
            detail="API not found"
        )

    return results[0]