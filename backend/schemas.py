
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, HttpUrl


# Schema for registering and updating APIs
class APIEndpointCreate(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    name: str = Field(
        min_length=1,
        max_length=100
    )

    url: HttpUrl

    expected_status: int = Field(
        default=200,
        ge=100,
        le=599
    )

    check_interval: int = Field(
        default=60,
        ge=30,
        le=86400
    )

    timeout: int = Field(
        default=10,
        ge=1,
        le=30
    )

    is_active: bool = True


# Schema for API responses
class APIEndpointResponse(APIEndpointCreate):

    model_config = ConfigDict(
        from_attributes=True
    )

    id: int

    created_at: datetime



# Schema for monitoring results
class MonitoringLogResponse(BaseModel):

    model_config = ConfigDict(
        from_attributes=True
    )

    id: int

    api_id: int

    status_code: int | None

    response_time_ms: float | None

    is_up: bool

    error_message: str | None

    checked_at: datetime
class AnalyticsStats(BaseModel):
    total_checks: int
    successful_checks: int
    failed_checks: int
    uptime_percentage: float | None
    avg_response_time_ms: float | None
    min_response_time_ms: float | None
    max_response_time_ms: float | None


class OverviewAnalyticsResponse(AnalyticsStats):
    total_apis: int
    active_apis: int
    paused_apis: int


class APIAnalyticsResponse(AnalyticsStats):
    api_id: int
    name: str
    url: str
    is_active: bool
    latest_status: Literal["UP", "DOWN", "UNKNOWN"]
    latest_checked_at: datetime | None