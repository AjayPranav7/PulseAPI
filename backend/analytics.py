from sqlalchemy import select, func, case, and_
from sqlalchemy.orm import Session
from models import APIEndpoint, MonitoringLog
from schemas import (
    OverviewAnalyticsResponse,
    APIAnalyticsResponse
)


def stats_columns():
    return (
        func.count(MonitoringLog.id).label(
            "total_checks"
        ),

        func.coalesce(
            func.sum(
                case(
                    (MonitoringLog.is_up.is_(True), 1),
                    else_=0
                )
            ),
            0
        ).label("successful_checks"),

        func.avg(MonitoringLog.response_time_ms).label(
            "avg_response_time_ms"
        ),

        func.min(MonitoringLog.response_time_ms).label(
            "min_response_time_ms"
        ),

        func.max(MonitoringLog.response_time_ms).label(
            "max_response_time_ms"
        )
    )
    
def round_or_none(value):
    return round(float(value), 2) if value is not None else None


def format_stats(row):
    total = int(row["total_checks"] or 0)
    successful = int(row["successful_checks"] or 0)

    return {
        "total_checks": total,

        "successful_checks": successful,

        "failed_checks": total - successful,

        "uptime_percentage": (
            round(successful / total * 100, 2)
            if total else None
        ),

        "avg_response_time_ms": round_or_none(
            row["avg_response_time_ms"]
        ),

        "min_response_time_ms": round_or_none(
            row["min_response_time_ms"]
        ),

        "max_response_time_ms": round_or_none(
            row["max_response_time_ms"]
        )
    }
    
def get_overview(db: Session) -> OverviewAnalyticsResponse:

    counts = db.execute(
        select(
            func.count(APIEndpoint.id).label("total_apis"),

            func.count(
                case(
                    (APIEndpoint.is_active.is_(True), 1)
                )
            ).label("active_apis")
        )
    ).mappings().one()

    stats = db.execute(
        select(*stats_columns())
    ).mappings().one()

    return OverviewAnalyticsResponse(
        total_apis=counts["total_apis"],

        active_apis=counts["active_apis"],

        paused_apis=(
            counts["total_apis"] - counts["active_apis"]
        ),

        **format_stats(stats)
    )

def get_api_analytics(
    db: Session,
    api_id: int | None = None
) -> list[APIAnalyticsResponse]:

    stats = (
        select(
            MonitoringLog.api_id,
            *stats_columns()
        )
        .group_by(MonitoringLog.api_id)
        .subquery()
    )

    latest = (
    select(
        MonitoringLog.api_id,
        MonitoringLog.is_up,
        MonitoringLog.checked_at,
        func.row_number().over(
            partition_by=MonitoringLog.api_id,
            order_by=(
                MonitoringLog.checked_at.desc(),
                MonitoringLog.id.desc()
            )
        ).label("row_num")
    )
    .subquery()
)

    statement = (
        select(
            APIEndpoint.id.label("api_id"),
            APIEndpoint.name,
            APIEndpoint.url,
            APIEndpoint.is_active,

            stats.c.total_checks,
            stats.c.successful_checks,
            stats.c.avg_response_time_ms,
            stats.c.min_response_time_ms,
            stats.c.max_response_time_ms,

            latest.c.is_up.label("latest_is_up"),
            latest.c.checked_at.label("latest_checked_at")
        )
        .select_from(APIEndpoint)
        .outerjoin(
            stats,
            stats.c.api_id == APIEndpoint.id
        )
        .outerjoin(
            latest,
            and_(
                latest.c.api_id == APIEndpoint.id,
                latest.c.row_num == 1
            )
        )
        .order_by(APIEndpoint.id)
    )

    if api_id is not None:
        statement = statement.where(
            APIEndpoint.id == api_id
        )

    rows = db.execute(statement).mappings().all()

    results = []

    for row in rows:

        latest_status = (
            "UNKNOWN"
            if row["latest_is_up"] is None
            else ("UP" if row["latest_is_up"] else "DOWN")
        )

        results.append(
            APIAnalyticsResponse(
                api_id=row["api_id"],
                name=row["name"],
                url=row["url"],
                is_active=row["is_active"],
                latest_status=latest_status,
                latest_checked_at=row["latest_checked_at"],
                **format_stats(row)
            )
        )

    return results