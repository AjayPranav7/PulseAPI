
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    Float,
    Text,
    DateTime,
    ForeignKey,
    Index
)

from sqlalchemy.orm import relationship

from database import Base


# Store timestamps consistently in UTC
def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


# API Endpoints Table
class APIEndpoint(Base):

    __tablename__ = "api_endpoints"

    id = Column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    name = Column(String(100), nullable=False)

    url = Column(String(2048), nullable=False)

    expected_status = Column(
        Integer,
        default=200,
        nullable=False
    )

    check_interval = Column(
        Integer,
        default=60,
        nullable=False
    )

    timeout = Column(
        Integer,
        default=10,
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at = Column(
        DateTime,
        default=utc_now,
        nullable=False
    )

    logs = relationship(
        "MonitoringLog",
        back_populates="endpoint",
        cascade="all, delete-orphan",
        passive_deletes=True
    )


# Monitoring Logs Table
class MonitoringLog(Base):

    __tablename__ = "monitoring_logs"

    id = Column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    api_id = Column(
        Integer,
        ForeignKey(
            "api_endpoints.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    status_code = Column(Integer, nullable=True)

    response_time_ms = Column(Float, nullable=True)

    is_up = Column(Boolean, nullable=False)

    error_message = Column(Text, nullable=True)

    checked_at = Column(
        DateTime,
        default=utc_now,
        nullable=False
    )

    endpoint = relationship(
        "APIEndpoint",
        back_populates="logs"
    )

    __table_args__ = (
        Index(
            "ix_logs_api_checked",
            "api_id",
            "checked_at"
        ),
    )
