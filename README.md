# Staff Absence Management

Dashboard for tracking employee absences.

- **frontend/**: Vue 3 + Vite + Vue Router
- **backend/**: Node.js + Express REST API with validation and business rules

## Run it

Use two terminals.

```bash
cd backend && npm install && npm run dev      # API on http://localhost:3000/api
```

```bash
cd frontend && npm install && npm run dev     # UI on http://localhost:5173
```

The Vite dev server forwards `/api` requests to port 3000.

Data is stored in `backend/data/db.json`, which is created with sample data on first start. To reset it, run `npm run seed` in `backend/`, then restart the API. To use a real database, replace `backend/src/db.js`; the services only call its `all / findById / insert / update / remove` functions.

Run the API tests:

```bash
cd backend && npm test
```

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
