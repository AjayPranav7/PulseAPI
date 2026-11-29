
import time

import httpx

from urllib.parse import urlsplit
from sqlalchemy.orm import Session

from models import APIEndpoint, MonitoringLog


# Approved destinations for our local MVP
ALLOWED_HOSTS = {
    "jsonplaceholder.typicode.com",  # Sample REST API
    "api.github.com",              # GitHub
    "httpbin.org",                 # HTTP testing
    "api.open-meteo.com",           # Weather
    "dummyjson.com",               # Sample product data
    "restcountries.com",           # Country information
    "pokeapi.co",                  # Pokémon data
    "dog.ceo",                     # Dog images
    "catfact.ninja",               # Cat facts
    "api.tvmaze.com",              # Television shows
    "api.openbrewerydb.org",        # Brewery information
    "api.artic.edu",               # Art and museum data
    "api.frankfurter.dev",          # Currency exchange rates
    "api.worldbank.org",            # Global economic data
    "date.nager.at"                # Public holidays
}

def validate_monitor_url(url: str):

    parsed = urlsplit(url)

    if (
        parsed.scheme != "https"
        or parsed.hostname not in ALLOWED_HOSTS
        or parsed.username is not None
        or parsed.password is not None
        or parsed.port not in (None, 443)
    ):
        raise ValueError(
            "Monitoring URL is not an approved destination"
        )


def check_api(
    api: APIEndpoint,
    db: Session
) -> MonitoringLog:

    # Validate the monitoring destination
    validate_monitor_url(api.url)

    status_code = None
    response_time_ms = None
    is_up = False
    error_message = None

    start_time = time.perf_counter()

    try:

        with httpx.Client(
            timeout=api.timeout,
            follow_redirects=False,
            trust_env=False
        ) as client:

            with client.stream(
                "GET",
                api.url
            ) as response:

                response_time_ms = round(
                    (time.perf_counter() - start_time)
                    * 1000,
                    2
                )

                status_code = response.status_code

                is_up = (
                    status_code == api.expected_status
                )

                if not is_up:
                    error_message = (
                        f"Expected status "
                        f"{api.expected_status}, "
                        f"received {status_code}"
                    )

    except httpx.TimeoutException:

        error_message = "Request timed out"

    except httpx.ConnectError:

        error_message = "Connection failed"

    except httpx.RequestError:

        error_message = "HTTP request failed"

    # Create a monitoring log
    log = MonitoringLog(
        api_id=api.id,
        status_code=status_code,
        response_time_ms=response_time_ms,
        is_up=is_up,
        error_message=error_message
    )

    db.add(log)

    try:

        db.commit()

    except Exception:

        db.rollback()
        raise

    db.refresh(log)

    return log
