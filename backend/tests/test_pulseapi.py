import pytest
import httpx

from types import SimpleNamespace

from fastapi.testclient import TestClient

from sqlalchemy import (
    create_engine,
    event,
    select,
    func
)

from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from main import app
from database import Base, get_db
from models import APIEndpoint, MonitoringLog

import monitor
import scheduler


# Treat unexpected SQLAlchemy warnings
# as test failures.
pytestmark = pytest.mark.filterwarnings(
    "error::sqlalchemy.exc.SAWarning"
)


@pytest.fixture
def test_env():

    engine = create_engine(
        "sqlite://",
        connect_args={
            "check_same_thread": False
        },
        poolclass=StaticPool
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(
        dbapi_connection,
        connection_record
    ):
        cursor = dbapi_connection.cursor()

        cursor.execute(
            "PRAGMA foreign_keys=ON"
        )

        cursor.close()

    TestSession = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False
    )

    Base.metadata.create_all(bind=engine)

    def override_get_db():

        db = TestSession()

        try:
            yield db

        finally:
            db.close()

    app.dependency_overrides[get_db] = (
        override_get_db
    )

    # Avoid running the production lifespan,
    # which starts the real scheduler.
    client = TestClient(app)

    try:
        yield client, TestSession

    finally:

        client.close()

        app.dependency_overrides.pop(
            get_db,
            None
        )

        Base.metadata.drop_all(bind=engine)

        engine.dispose()
        
def api_payload(**overrides):

    payload = {
        "name": "Pytest API",
        "url": (
            "https://jsonplaceholder"
            ".typicode.com/posts/1"
        ),
        "expected_status": 200,
        "check_interval": 60,
        "timeout": 10,
        "is_active": True
    }

    payload.update(overrides)

    return payload


def create_test_api(client, **overrides):

    response = client.post(
        "/apis",
        json=api_payload(**overrides)
    )

    assert response.status_code == 201

    return response.json()


def mock_http_client(monkeypatch, handler):

    def create_mock_client(**kwargs):

        return httpx.Client(
            transport=httpx.MockTransport(handler),
            **kwargs
        )

    monkeypatch.setattr(
        monitor,
        "httpx",
        SimpleNamespace(
            Client=create_mock_client,
            TimeoutException=httpx.TimeoutException,
            ConnectError=httpx.ConnectError,
            RequestError=httpx.RequestError
        )
    )
    
def test_health(test_env):

    client, _ = test_env

    response = client.get("/health")

    assert response.status_code == 200
    
def test_api_crud(test_env):

    client, _ = test_env

    # CREATE
    created = create_test_api(client)

    api_id = created["id"]

    # READ
    response = client.get(
        f"/apis/{api_id}"
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Pytest API"

    # READ ALL
    response = client.get("/apis")

    assert response.status_code == 200
    assert len(response.json()) == 1

    # UPDATE
    response = client.put(
        f"/apis/{api_id}",
        json=api_payload(
            name="Updated Pytest API",
            check_interval=120,
            is_active=False
        )
    )

    assert response.status_code == 200

    updated = response.json()

    assert updated["name"] == "Updated Pytest API"
    assert updated["check_interval"] == 120
    assert updated["is_active"] is False

    # DELETE
    response = client.delete(
        f"/apis/{api_id}"
    )

    assert response.status_code == 204

    # VERIFY DELETION
    response = client.get(
        f"/apis/{api_id}"
    )

    assert response.status_code == 404
    
def test_input_validation(test_env):

    client, TestSession = test_env

    invalid_payloads = [
        api_payload(name=""),
        api_payload(url="invalid-url"),
        api_payload(expected_status=999),
        api_payload(check_interval=5),
        api_payload(timeout=0)
    ]

    for payload in invalid_payloads:

        response = client.post(
            "/apis",
            json=payload
        )

        assert response.status_code == 422

    # Unsupported monitoring destinations.
    invalid_urls = [
        "https://example.com/",
        "http://api.github.com/",
        "https://localhost/",
        "https://127.0.0.1/",
        "https://api.github.com:8080/",
        "https://user:password@api.github.com/"
    ]

    for url in invalid_urls:

        response = client.post(
            "/apis",
            json=api_payload(url=url)
        )

        assert response.status_code == 400

    # Verify invalid requests created no records.
    assert client.get("/apis").json() == []

    # Create a valid API.
    created = create_test_api(client)

    api_id = created["id"]

    # Attempt an invalid update.
    response = client.put(
        f"/apis/{api_id}",
        json=api_payload(
            name="Invalid Update",
            url="https://example.com/"
        )
    )

    assert response.status_code == 400

    # Original configuration must be unchanged.
    saved = client.get(
        f"/apis/{api_id}"
    ).json()

    assert saved["url"] == created["url"]
    assert saved["name"] == created["name"]

    # Simulate a legacy invalid record directly
    # in the temporary test database.
    with TestSession() as db:

        api = db.get(APIEndpoint, api_id)

        api.url = "https://example.com/"

        db.commit()

    # A valid incoming URL must repair it.
    response = client.put(
        f"/apis/{api_id}",
        json=api_payload(
            url="https://api.github.com/"
        )
    )

    assert response.status_code == 200

    assert response.json()["url"] == (
        "https://api.github.com/"
    )
    
def test_empty_analytics(test_env):

    client, _ = test_env

    response = client.get(
        "/analytics/overview"
    )

    assert response.status_code == 200

    result = response.json()

    assert result["total_apis"] == 0
    assert result["total_checks"] == 0
    assert result["uptime_percentage"] is None

    assert result["avg_response_time_ms"] is None

    # API registered but never monitored.
    created = create_test_api(
        client,
        is_active=False
    )

    response = client.get(
        f"/analytics/apis/{created['id']}"
    )

    assert response.status_code == 200

    result = response.json()

    assert result["total_checks"] == 0
    assert result["latest_status"] == "UNKNOWN"
    assert result["is_active"] is False
    assert result["uptime_percentage"] is None
    
    
def test_monitoring_and_analytics(
    test_env,
    monkeypatch
):

    client, _ = test_env

    outcomes = iter([
        200,
        500,
        "timeout"
    ])

    def handler(request):

        outcome = next(outcomes)

        if outcome == "timeout":

            raise httpx.ReadTimeout(
                "Simulated timeout",
                request=request
            )

        return httpx.Response(outcome)

    mock_http_client(
        monkeypatch,
        handler
    )

    created = create_test_api(client)

    api_id = created["id"]

    results = []

    # Execute three monitoring checks.
    for _ in range(3):

        response = client.post(
            f"/apis/{api_id}/check"
        )

        assert response.status_code == 201

        results.append(response.json())

    # SUCCESSFUL CHECK
    assert results[0]["is_up"] is True
    assert results[0]["status_code"] == 200

    # FAILED CHECK
    assert results[1]["is_up"] is False
    assert results[1]["status_code"] == 500

    assert results[1]["response_time_ms"] is not None

    # TIMEOUT CHECK
    assert results[2]["is_up"] is False
    assert results[2]["status_code"] is None
    assert results[2]["response_time_ms"] is None

    assert results[2]["error_message"] == (
        "Request timed out"
    )

    # VERIFY ANALYTICS
    response = client.get(
        f"/analytics/apis/{api_id}"
    )

    assert response.status_code == 200

    analytics = response.json()

    assert analytics["total_checks"] == 3
    assert analytics["successful_checks"] == 1
    assert analytics["failed_checks"] == 2

    assert analytics["uptime_percentage"] == (
        pytest.approx(33.33)
    )

    assert analytics["latest_status"] == "DOWN"

    # VERIFY GLOBAL ANALYTICS
    overview = client.get(
        "/analytics/overview"
    ).json()

    assert overview["total_apis"] == 1
    assert overview["total_checks"] == 3
    assert overview["successful_checks"] == 1

    # VERIFY MONITORING HISTORY
    logs = client.get(
        f"/apis/{api_id}/logs"
    ).json()

    assert len(logs) == 3

    assert logs[0]["id"] == results[2]["id"]

    # VERIFY HISTORY LIMIT
    logs = client.get(
        f"/apis/{api_id}/logs?limit=1"
    ).json()

    assert len(logs) == 1

    response = client.get(
        f"/apis/{api_id}/logs?limit=0"
    )

    assert response.status_code == 422
    
def test_scheduler(
    test_env,
    monkeypatch
):

    client, TestSession = test_env

    def handler(request):

        return httpx.Response(200)

    mock_http_client(
        monkeypatch,
        handler
    )

    # Redirect scheduler database access
    # to the isolated test database.
    monkeypatch.setattr(
        scheduler,
        "SessionLocal",
        TestSession
    )

    active_api = create_test_api(
        client,
        name="Active API"
    )

    paused_api = create_test_api(
        client,
        name="Paused API",
        is_active=False
    )

    # Execute a scheduler cycle directly.
    scheduler.monitor_active_apis()

    active_logs = client.get(
        f"/apis/{active_api['id']}/logs"
    ).json()

    paused_logs = client.get(
        f"/apis/{paused_api['id']}/logs"
    ).json()

    assert len(active_logs) == 1
    assert len(paused_logs) == 0

    # Execute another cycle immediately.
    scheduler.monitor_active_apis()

    active_logs = client.get(
        f"/apis/{active_api['id']}/logs"
    ).json()

    # The API is not due for another check.
    assert len(active_logs) == 1
    
def test_cascade_delete(
    test_env,
    monkeypatch
):

    client, TestSession = test_env

    def handler(request):

        return httpx.Response(200)

    mock_http_client(
        monkeypatch,
        handler
    )

    created = create_test_api(client)

    api_id = created["id"]

    response = client.post(
        f"/apis/{api_id}/check"
    )

    assert response.status_code == 201

    # Verify one monitoring record exists.
    with TestSession() as db:

        count = db.scalar(
            select(
                func.count(MonitoringLog.id)
            )
        )

        assert count == 1

    # Delete the parent API.
    response = client.delete(
        f"/apis/{api_id}"
    )

    assert response.status_code == 204

    # Verify the related log was deleted.
    with TestSession() as db:

        count = db.scalar(
            select(
                func.count(MonitoringLog.id)
            )
        )

        assert count == 0
        
def test_public_demo_limits(
    test_env,
    monkeypatch
):

    import config
    import demo_limits

    from collections import deque

    client, _ = test_env

    monkeypatch.setattr(
        config, "IS_PRODUCTION", True
    )

    monkeypatch.setattr(
        config, "MAX_APIS", 1
    )

    monkeypatch.setattr(
        demo_limits, "write_times", deque()
    )

    # Reject short monitoring intervals.
    response = client.post(
        "/apis",
        json=api_payload(check_interval=60)
    )

    assert response.status_code == 400

    # Accept a valid monitoring interval.
    created = create_test_api(
        client,
        check_interval=300
    )

    api_id = created["id"]

    # Reject API creation above the limit.
    response = client.post(
        "/apis",
        json=api_payload(check_interval=300)
    )

    assert response.status_code == 409

    # Reject invalid interval updates.
    response = client.put(
        f"/apis/{api_id}",
        json=api_payload(check_interval=60)
    )

    assert response.status_code == 400

    # Simulate a successful external API.
    def handler(request):
        return httpx.Response(200)

    mock_http_client(
        monkeypatch,
        handler
    )

    # First manual check succeeds.
    response = client.post(
        f"/apis/{api_id}/check"
    )

    assert response.status_code == 201

    # Immediate repeated check is rejected.
    response = client.post(
        f"/apis/{api_id}/check"
    )

    assert response.status_code == 429

    # Public deletion remains available.
    response = client.delete(
        f"/apis/{api_id}"
    )

    assert response.status_code == 204

def test_public_write_limit(
    test_env,
    monkeypatch
):

    import config
    import demo_limits

    from collections import deque

    client, _ = test_env

    monkeypatch.setattr(
        config, "IS_PRODUCTION", True
    )

    monkeypatch.setattr(
        config, "MAX_WRITES_PER_MINUTE", 2
    )

    monkeypatch.setattr(
        demo_limits, "write_times", deque()
    )

    create_test_api(
        client,
        check_interval=300
    )

    create_test_api(
        client,
        check_interval=300
    )

    response = client.post(
        "/apis",
        json=api_payload(check_interval=300)
    )

    assert response.status_code == 429

    # Public read requests remain available.
    response = client.get("/apis")

    assert response.status_code == 200

    assert len(response.json()) == 2
    
def test_log_retention(
    test_env,
    monkeypatch
):

    from datetime import timedelta
    from models import utc_now

    client, TestSession = test_env

    created = create_test_api(client)

    api_id = created["id"]

    monkeypatch.setattr(
        scheduler,
        "SessionLocal",
        TestSession
    )

    with TestSession() as db:

        db.add_all([
            MonitoringLog(
                api_id=api_id,
                status_code=200,
                response_time_ms=100,
                is_up=True,
                checked_at=utc_now() - timedelta(days=31)
            ),

            MonitoringLog(
                api_id=api_id,
                status_code=200,
                response_time_ms=150,
                is_up=True,
                checked_at=utc_now()
            )
        ])

        db.commit()

    scheduler.purge_old_logs()

    with TestSession() as db:

        logs = db.scalars(
            select(MonitoringLog)
        ).all()

        assert len(logs) == 1

        assert logs[0].response_time_ms == 150