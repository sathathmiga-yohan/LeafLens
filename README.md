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

## AI assessment limitations

Results are guidance and can be incomplete or incorrect. Similar symptoms can have different causes, and photo quality, lighting, and the observations supplied can affect the assessment. Seek advice from a qualified horticultural or agricultural professional when symptoms persist or the cause is uncertain, especially before choosing a treatment.
