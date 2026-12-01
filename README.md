# LeafLens

LeafLens is a plant-care journal that helps you manage a plant collection and investigate symptoms with Gemini-assisted analysis.

## Features

- Public landing page and account registration, sign-in, and sign-out.
- A private My Garden collection with plant records, optional profile photos, and a health log for each plant.
- Profile photo upload, drag-and-drop, preview, replacement, and removal. JPEG, PNG, and WebP files up to 5 MB are accepted.
- Symptom-based analysis with an optional, separate plant or leaf image. The result includes possible issues, an explanation, care suggestions, and an indication of whether expert advice is recommended.
- Per-plant analysis history.

## Stack and architecture

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | React, Vite, React Router, Axios | Landing page, account screens, collection, and health logs |
| API | Python, FastAPI, Pydantic | Authentication, owner-scoped plant operations, photo validation, and analysis |
| Database | MySQL, SQLAlchemy, Alembic | Users, plants, analysis history, and a separate table for profile photos |
| AI | Google Gemini | Generates plant health assessments from observations and optional analysis images |

The browser sends authenticated requests to FastAPI. The API stores plant records, profile photos, and analysis results in MySQL. Optional analysis images are passed to Gemini for the analysis request. Profile photos are stored separately and retrieved through authenticated plant endpoints.

## Local setup

### Prerequisites

- Python 3.14, the version used in the local development environment
- Node.js 24 with npm, as used for the production build
- MySQL 8 running locally, an empty database for a new installation, and a database account authorized to migrate and use it
- A Gemini API key for live analysis

### Backend

From the project root in PowerShell:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

Create a private `backend/.env` and set the required variables below. Keep database credentials, the JWT signing secret, and the Gemini API key out of Git.

| Variable | Purpose |
| --- | --- |
| `DATABASE_HOST` | MySQL hostname |
| `DATABASE_PORT` | MySQL port; optional |
| `DATABASE_USER` | MySQL application account |
| `DATABASE_PASSWORD` | MySQL account password |
| `DATABASE_NAME` | MySQL database name |
| `JWT_SECRET_KEY` | Private signing secret for access tokens |
| `JWT_ALGORITHM` | JWT signing algorithm; optional |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access-token lifetime; optional |
| `GEMINI_API_KEY` | Gemini API credential |
| `GEMINI_MODEL` | Gemini model override; optional |
| `CORS_ALLOWED_ORIGINS` | JSON array of exact frontend origins; optional for local development |

Run migrations from `backend/`. Back up an existing database before migrating it. The migration for profile photos adds a separate table and requires no backfill.

```powershell
.\venv\Scripts\python.exe -m alembic upgrade head
.\venv\Scripts\python.exe -m alembic check
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`. Interactive API documentation is available at `/docs`.

### Frontend

Open a second terminal at the project root:

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173`. The frontend defaults to the local API above. To point it at another API address, set `VITE_API_BASE_URL` in a local frontend environment file. Vite exposes that value to the browser, so it must contain only an API address.

To create a production build:

```powershell
npm run build
```

## Production hosting

Use separate LeafLens projects and services on Railway and Vercel. Provision a fresh Railway MySQL database in the same environment as the LeafLens API. Keep the database on Railway's private network with a persistent volume. Leave the public TCP proxy disabled and keep local database dumps and records out of production.

### Railway backend

Use the LeafLens GitHub repository with root directory `/backend` and the Railpack builder. Set `RAILPACK_PYTHON_VERSION` to `3.14`. Configure this start command and set the health check path to `/health/database`. Railway supplies `PORT`.

```sh
python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
```

Configure these service variables. The references assume the database service is named `MySQL`.

| Variable | Production value |
| --- | --- |
| `DATABASE_HOST` | `${{MySQL.MYSQLHOST}}` |
| `DATABASE_PORT` | `${{MySQL.MYSQLPORT}}` |
| `DATABASE_USER` | `${{MySQL.MYSQLUSER}}` |
| `DATABASE_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` |
| `DATABASE_NAME` | `${{MySQL.MYSQLDATABASE}}` |
| `JWT_SECRET_KEY` | A production signing secret, kept stable across deployments |
| `GEMINI_API_KEY` | The server-side Gemini key for LeafLens |
| `CORS_ALLOWED_ORIGINS` | JSON array of approved frontend origins, for example `["https://example-leaflens.vercel.app"]` |
| `GEMINI_MODEL` | Optional model override. Use only an approved model. |
| `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | Optional. Omit to use the application defaults. |

Use the exact Vercel production origin, including its scheme and without a path, trailing slash, or wildcard. The production list replaces the defaults. When the variable is unset, the API allows `http://localhost:5173` and `http://127.0.0.1:5173` for local development.

After confirming the connection points to the fresh LeafLens production database, configure the approved Railway pre-deploy command:

```sh
python -m alembic upgrade head && python -m alembic check
```

Confirm the database reaches revision `b45df1ac902e` and that the API root and database health endpoint both return HTTP 200 over HTTPS. The health endpoint checks connectivity and Alembic checks schema consistency.

### Vercel frontend

Import the LeafLens repository with root directory `frontend`, framework preset **Vite**, and Node.js **24.x**. Set the install command to `npm ci`, the build command to `npm run build`, and the output directory to `dist`. The SPA rewrite in `frontend/vercel.json` supports direct links and refreshes on client routes.

Set `VITE_API_BASE_URL` in the Vercel Production environment to the Railway API's public HTTPS origin. Vite includes this value in the browser build, so rebuild after changing it. Keep the database credentials, JWT signing secret, and Gemini key on Railway.

Before launch, use disposable test accounts to check direct links, registration, sign-in, sign-out, plant and photo management, and analysis history. Verify that an unauthenticated request and a request from another account cannot access a plant's private data. Run a live Gemini smoke test only after the model and test are approved.

## AI assessment limitations

Results are guidance and can be incomplete or incorrect. Similar symptoms can have different causes, and photo quality, lighting, and the observations supplied can affect the assessment. Seek advice from a qualified horticultural or agricultural professional when symptoms persist or the cause is uncertain, especially before choosing a treatment.
