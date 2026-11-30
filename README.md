# PulseAPI

A full-stack API monitoring and uptime tracking dashboard built with FastAPI, React, and MySQL. PulseAPI periodically checks approved public HTTP APIs, records their availability and response latency, and visualizes monitoring history in an interactive dashboard.

## Features

- Register, edit, delete, pause, and resume API monitors.
- Configure expected HTTP status codes, monitoring intervals, and request timeouts.
- Run automatic health checks with APScheduler or trigger manual checks.
- Track observed uptime, successful and failed checks, and response latency.
- Explore individual endpoint analytics, charts, and recent monitoring logs.
- Automatically refresh dashboard data, with loading and error states.
- Validate monitoring destinations against an allowlist of 15 public API hosts.
- Limit resource consumption in public demo mode through write throttling, monitoring limits, and automatic history cleanup.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, Recharts, Lucide React |
| Backend | Python, FastAPI, Uvicorn, Pydantic |
| Database | MySQL, SQLAlchemy, PyMySQL |
| Monitoring | HTTPX, APScheduler |
| Testing | Pytest, FastAPI TestClient, SQLite, ESLint |

## Architecture

```mermaid
flowchart LR
    UI[React dashboard] -->|REST API| API[FastAPI routes]
    API -->|CRUD and analytics| DB[(MySQL)]
    API -->|Manual check| M[Monitoring engine]
    S[APScheduler] -->|Scheduled check| M
    M -->|HTTPS GET| E[Approved external APIs]
    M -->|Monitoring results| DB
    S -->|History cleanup in production| DB
```

The frontend requests endpoint configurations and aggregated analytics from the REST API. The monitoring engine measures HTTP response latency and compares the returned status with the configured expected status. The scheduler periodically identifies active monitors that are due for a check. Monitoring results are persisted in the database and used to calculate dashboard statistics.

## Database design

- `api_endpoints`: monitor configuration, expected status, interval, timeout, active state, and creation timestamp.
- `monitoring_logs`: endpoint reference, HTTP status, response latency, success state, error message, and check timestamp.
- One endpoint can have many monitoring logs. Foreign-key cascade deletion removes related logs when an endpoint is deleted.
- A composite index on `(api_id, checked_at)` supports endpoint-specific history queries.

## REST API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Application health |
| GET | `/health/database` | Database connectivity |
| GET | `/apis` | List monitors |
| POST | `/apis` | Create a monitor |
| GET | `/apis/{api_id}` | Retrieve a monitor |
| PUT | `/apis/{api_id}` | Update or pause/resume a monitor |
| DELETE | `/apis/{api_id}` | Delete a monitor and its history |
| POST | `/apis/{api_id}/check` | Trigger a manual check |
| GET | `/apis/{api_id}/logs` | Retrieve monitoring history |
| GET | `/analytics/overview` | Dashboard-wide statistics |
| GET | `/analytics/apis` | Analytics for all monitors |
| GET | `/analytics/apis/{api_id}` | Analytics for one monitor |

Interactive API documentation is available at `http://127.0.0.1:8000/docs` when running locally.

## Getting started

### Prerequisites

- Python 3.13 (development version: 3.13.1)
- Node.js 22 (development version: 22.14.0)
- npm and Git
- MySQL 8.0

### 1. Clone the repository

```powershell
git clone https://github.com/AjayPranav7/PulseAPI.git
cd PulseAPI
```

### 2. Configure MySQL

Using a MySQL administrator account, create a database and dedicated local application user. Replace the example password with your own password.

```sql
CREATE DATABASE pulseapi;
CREATE USER 'pulseapi_app'@'localhost' IDENTIFIED BY 'replace_with_your_password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX
ON pulseapi.* TO 'pulseapi_app'@'localhost';
```

If using an existing database or user, configure its credentials instead. Ensure the MySQL account permits connections from the configured local host. The application creates its tables at startup.

### 3. Start the backend

From the repository root, using Windows PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
cd backend
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` to match your local database credentials. Example configuration:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=pulseapi_app
DB_PASSWORD=replace_with_your_password
DB_NAME=pulseapi
APP_ENV=local
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Start a single backend worker:

```powershell
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

### 4. Start the frontend

Open a second PowerShell terminal from the repository root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

The frontend environment should contain:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_MIN_CHECK_INTERVAL=30
```

Open `http://localhost:5173`. Add an API monitor using a sample URL below.

## Example monitoring destinations

| Endpoint | Expected status | Purpose |
| --- | --- | --- |
| `https://jsonplaceholder.typicode.com/posts/1` | 200 | Normal HTTP response |
| `https://api.github.com/` | 200 | Public API monitoring |
| `https://dummyjson.com/products/1` | 200 | Sample product data |
| `https://api.open-meteo.com/v1/forecast?latitude=12.97&longitude=77.59&current=temperature_2m` | 200 | Weather data |
| `https://httpbin.org/status/500` | 200 | Intentional status mismatch |

Use an interval of 300 seconds or longer for demo monitoring. External API availability and response times may vary.

## Testing

Run the backend test suite from `backend/` with the virtual environment activated:

```powershell
python -m pytest -v
```

The 10 passing automated tests reported during development cover health endpoints, CRUD, input validation, empty analytics, mocked HTTP monitoring results, scheduler behavior, cascade deletion, public demo limits, write throttling, and log retention. Tests use an isolated SQLite database and mocked external HTTP requests where appropriate.

From `frontend/`:

```powershell
npm run lint
npm run build
npm run preview
```

## Engineering decisions and demo limitations

- URL approval is enforced by the backend. The monitor accepts HTTPS destinations on an explicit hostname allowlist and does not follow redirects.
- Public demo mode permits shared CRUD and manual checks without authentication. It limits registered monitors to 20, requires automatic intervals of at least 300 seconds, applies a 30-second check cooldown and a global write limit of 12 requests per minute, and schedules removal of logs older than 30 days.
- The write limiter is in memory and intended for a single backend process. It resets on restart and does not guarantee protection against all abuse or quota exhaustion.
- Uptime is the percentage of successful recorded checks, not a continuous availability measurement. Response latency measures time to HTTP response headers. Production analytics reflect retained history.
- The individual API details view is lazy-loaded to reduce the initial frontend JavaScript bundle.
- The scheduler runs within the backend process. Monitoring pauses if the hosting service sleeps or stops; historical checks are not backfilled.
- Database credentials are kept in backend environment variables. Actual `.env` files must not be committed.

## Project structure

```text
PulseAPI/
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── database.py
│   ├── models.py
│   ├── schemas.py
│   ├── routes.py
│   ├── monitor.py
│   ├── scheduler.py
│   ├── analytics.py
│   ├── demo_limits.py
│   ├── requirements.txt
│   ├── .env.example
│   └── tests/
├── frontend/
│   ├── src/
│   ├── package.json
│   ├── package-lock.json
│   └── .env.example
├── .gitignore
└── README.md
```

## Deployment status

Source code published on GitHub. Cloud deployment and live demonstration are in preparation.

## Live Demo

- [Launch PulseAPI](https://pulseapi-gamma.vercel.app/)
- [REST API Documentation](https://pulseapi-backend-qwip.onrender.com/docs)

> The backend uses Render's free hosting tier.
> Initial requests may take longer after inactivity.

## Cloud Deployment

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | TiDB Cloud (MySQL-compatible) |
| Version Control | GitHub |

## Application Screenshots

### Monitoring Dashboard
![Dashboard](screenshots/dashboard.png)

### Performance Analytics
![Analytics](screenshots/analytics.png)

### API Management
![API Management](screenshots/api-management.png)

### REST API Documentation
![Swagger](screenshots/swagger.png)