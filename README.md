# Staff Absence Management

Dashboard for tracking employee absences.

- **frontend/**: Vue 3 + Vite + Vue Router
- **backend/**: Node.js + Express REST API with validation and business rules
- **PostgreSQL 17**: runs in Docker (`docker-compose.yml`) on port **5444**

## Run it

You need Node.js 18 or newer and Docker Desktop.

**1. Start the database** (from the project folder):

```bash
docker compose up -d
```

**2. Set up the backend** (first time only). This creates `.env`, creates the tables and loads sample data:

```bash
cd backend && npm install && cp .env.example .env && npm run setup
```

**3. Start the API and the UI** in two terminals:

```bash
cd backend && npm run dev      # API on http://localhost:3000/api
```

```bash
cd frontend && npm install && npm run dev     # UI on http://localhost:5173
```

The Vite dev server forwards `/api` requests to port 3000.

### Database commands (run in `backend/`)

| Command | What it does |
|---|---|
| `npm run migrate` | Applies new SQL files from `db/migrations/` (each runs once) |
| `npm run seed` | **Replaces all data** with the sample data |
| `npm run import-json [file]` | **Replaces all data** with the contents of an old `data/db.json` file |
| `npm test` | Runs the API tests against a separate `staff_absence_test` database |

To open a SQL shell: `docker exec -it staff-absence-db psql -U staff -d staff_absence`

The connection string is `DATABASE_URL` in `backend/.env`. To use another PostgreSQL server (for example a hosted one), change it there and run `npm run migrate`.

To change the schema, add a new file such as `db/migrations/002_add_manager.sql` and run `npm run migrate`. Don't edit files that have already been applied.

### Database schema

- **employees**: `code` and `lower(email)` are unique. CHECK constraints cover the status and leave quota.
- **absences**: `employee_id` references employees with `ON DELETE RESTRICT`. CHECK constraints cover type, status, end ≥ start, and half day only on single-day requests.
- An exclusion constraint (`absences_no_overlap`) stops the database from storing two pending or approved absences for the same employee on overlapping dates.
- Absence requests lock the employee row while they are checked, so two requests sent at the same moment can't both pass the overlap or leave-balance checks.

## Deploy online (free)

| Part | Host | Address |
|---|---|---|
| Frontend (Vue) | GitHub Pages | https://khievpov.github.io/staff-absence-employeesdashboard/ |
| API (Express) | Render free web service | `https://staff-absence-api.onrender.com` (or similar) |
| Database | Render free PostgreSQL 17 | created by the same Blueprint |

### 1–2. Database and API: Render Blueprint

1. Sign up at https://render.com with GitHub.
2. Choose **New + → Blueprint**, then pick this repository. Render reads [`render.yaml`](render.yaml) and lists **staff-absence-db** (PostgreSQL) and **staff-absence-api** (web service), both Free.
3. Click **Deploy Blueprint**. Render creates the database, sets the API's `DATABASE_URL` automatically, and starts the API.
4. On every start, `npm start` creates or updates the tables. On the very first start it also loads sample data (`SEED_IF_EMPTY=true`).
5. Open `https://<your-service>.onrender.com/api/health`. It should show `{"ok":true,"database":"up"}`.

The free web service sleeps after 15 minutes without traffic, so the first request after that takes about 30–60 seconds. **Render's free database expires 30 days after creation** unless you upgrade it. To switch to Neon later, which is free with no expiry, set the API's `DATABASE_URL` to the Neon connection string in Render → Environment.

**To copy your local data to Render's database** (this replaces the sample data), open the database in Render → **Connect** → copy the **External Database URL**. Then run from `backend/`, adding `?sslmode=require` to the end of the URL:

```bash
npm run copy-data -- "postgresql://staff:...@....render.com/staff_absence?sslmode=require"
```

### 3. Frontend: GitHub Pages

```bash
cd frontend
cp .env.production.example .env.production   # set VITE_API_URL=https://<your-service>.onrender.com
npm run deploy
```

`npm run deploy` builds the app for the `/staff-absence-employeesdashboard/` path and pushes `dist/` to the `gh-pages` branch. GitHub updates the site within a minute or two. The build also creates `404.html`, so links like `/absences` work after a page refresh.

`CORS_ORIGIN` in `render.yaml` allows only the Pages site to call the API. Separate several sites with commas.

## Features

- **Dashboard**: active staff, who is out today, pending requests, approved days this year, upcoming absences, monthly trend, and breakdowns by type and department.
- **Absences**: a table with search, filters (type, status, department, date range), sortable columns and pagination. You can create, edit and delete requests, and approve, reject or cancel them.
- **Employees**: a table with search, filters, sorting and pagination. You can create, edit and delete employees.

## Business rules (enforced by the API, mirrored in the forms)

| Rule | Response |
|---|---|
| Required fields, formats (email, phone, `EMP-001` code, ISO dates), enum values | 422 with errors for each field |
| Employee code and email must be unique; hire date cannot be in the future | 422 |
| Absence days = working days (Mon–Fri). A half day counts as 0.5 and is only allowed on single-day requests | 422 |
| End date must not be before start date; the request must cover at least one working day; maximum 120 calendar days | 422 |
| Request cannot start before the hire date, or more than 30 days in the past | 422 |
| Inactive employees cannot request absences | 422 |
| Sick leave over 2 working days requires a medical certificate | 422 |
| Annual leave (approved + pending) must fit the employee's yearly quota and cannot span two years | 422 |
| No overlap with another pending or approved absence for the same employee | 409 |
| Status flow: Pending → Approved / Rejected / Cancelled; Approved → Cancelled. Rejecting requires a comment. An absence that has already ended cannot be cancelled | 409 / 422 |
| Only Pending requests can be edited. Approved requests cannot be deleted (cancel them first) | 409 |
| Employees with absence history cannot be deleted (set them to Inactive). Employees with pending requests cannot be deactivated | 409 |

## API

| Method | Path | |
|---|---|---|
| GET | `/api/dashboard` | Dashboard statistics |
| GET | `/api/meta` | Departments, types, statuses, rule limits |
| GET | `/api/employees?search=&department=&status=&sortBy=&order=&page=&limit=` | List employees |
| GET | `/api/employees/next-code` | Suggests the next employee code |
| GET | `/api/employees/:id` · `/api/employees/:id/balance?year=` | One employee · leave balance |
| POST / PUT / DELETE | `/api/employees[/:id]` | Create / update / delete an employee |
| GET | `/api/absences?search=&type=&status=&department=&employeeId=&from=&to=&sortBy=&order=&page=&limit=` | List absences |
| POST / PUT / DELETE | `/api/absences[/:id]` | Create / update / delete an absence |
| PATCH | `/api/absences/:id/status` `{ status, comment }` | Approve / reject / cancel |

Errors use the shape `{ "error": "message", "details": { "field": "message" } | null }`.
