# CareerTrack

CareerTrack is a MERN-stack job application tracker being developed as a technical assessment. Its backend provides JWT-based registration and login, user-owned job application management, search and pagination, and dashboard statistics. The React frontend is in progress: its current source includes the Vite starter screen and initial API/session-authentication groundwork, but the complete dashboard and application pages described as future work below are not yet implemented.

## Objectives

- Provide a secure API for users to track job applications through Applied, Interview, Offer, and Rejected stages.
- Keep each user's job records and statistics isolated from other users.
- Offer a responsive React interface for managing applications and monitoring progress.
- Demonstrate validation, automated tests, and clear separation between client, API, and persistence layers.

## Implemented features

### Backend API

- User registration and login with normalized email addresses and bcrypt password hashing.
- HS256 JWT signing and Bearer-token verification.
- Authentication request rate limiting.
- User-scoped job application create, list, detail, update, and delete operations.
- Per-user dashboard totals and status counts.
- Search across company, job title, and location; status, job-type, location, and application-date filters; allowlisted sorting; and bounded pagination.
- Input, date, URL, status, and MongoDB ObjectId validation.
- Owner-scoped database operations and write-field allowlisting to prevent mass assignment.
- Helmet, CORS configuration, bounded JSON parsing, malformed-request handling, and sanitized API errors.

### Frontend status

The frontend currently has its Vite starter page and foundational Axios API, session-authentication, and protected-route modules. The completed login/register screens, responsive dashboard, charts, job-management views, and associated user workflows are **not yet present**. These planned features must not be mistaken for implemented functionality.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, Vite 7, `@vitejs/plugin-react` 5, React Router 7, Axios, Lucide React, Recharts |
| Backend | Node.js, Express 5, Mongoose 9, MongoDB |
| Authentication and security | `jsonwebtoken`, `bcryptjs`, Helmet, CORS, `express-rate-limit` |
| Tests and lint | Node.js built-in test runner, Supertest, Oxlint |

The current frontend dependency manifest uses Vite `^7.3.8` with React plugin `^5.2.0`. Keep that compatibility when developing the client.

## Architecture

The React/Vite client calls the Express API over HTTP using JSON and a Bearer JWT for protected job endpoints. Express validates the token and request, while Mongoose operations scope every job read or write to the authenticated user. MongoDB persists users and job applications.

```text
Browser
  └── React + Vite frontend
       └── Axios API service
            └── Express API
                 ├── /api/auth
                 ├── /api/jobs (HS256 Bearer authentication)
                 └── Mongoose
                      └── MongoDB
```

### Relevant folder structure

```text
CareerTrack/
├── README.md
├── backend/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   │   ├── db.js
│   │   └── validateEnvironment.js
│   ├── controllers/
│   │   ├── authController.js
│   │   └── jobController.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   └── authRateLimit.js
│   ├── models/
│   │   ├── Job.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   └── jobRoutes.js
│   └── tests/
│       ├── auth.test.js
│       └── jobs.test.js
└── frontend/
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── App.css
        ├── index.css
        ├── main.jsx
        ├── components/
        │   └── ProtectedRoute.jsx
        ├── context/
        │   └── AuthContext.jsx
        ├── services/
        │   └── api.js
        └── assets/
```

## Prerequisites and installation

Install Node.js and npm, and have a MongoDB instance available for backend runtime use. Clone the repository, then install dependencies separately in each package:

```bash
cd backend
npm install

cd ../frontend
npm install
```

Create local backend environment configuration using the names and placeholders below. Do not commit credentials. The frontend API URL is a Vite build-time setting; use the local fallback during development or configure it in the frontend runtime/build environment.

## Environment configuration

These are variable **names and examples only**, not real credentials:

```dotenv
# Backend process environment
MONGO_URI=<mongodb-connection-string>
JWT_SECRET=<random-secret-at-least-32-bytes>
PORT=5000
CLIENT_URL=http://localhost:5173

# Frontend Vite build environment
VITE_API_URL=http://localhost:5000
```

`MONGO_URI` and `JWT_SECRET` are required by backend startup validation. The JWT secret must be at least 32 bytes. `PORT` is optional locally (defaults to `5000`) and, when set, must be an integer from `1` to `65535`; Render supplies this value at runtime. The server binds to `0.0.0.0` so Render can route traffic to it. `CLIENT_URL` defaults to `http://localhost:5173` in the API. `VITE_API_URL` is the API origin; the Axios client falls back to `http://localhost:5000`. Never put backend secrets in a `VITE_` variable: Vite values are exposed to browser code.

## Running locally

Run the API from the backend directory:

```bash
cd backend
npm run dev
```

Or start without the development watcher:

```bash
cd backend
npm start
```

Run the Vite development server in a separate terminal:

```bash
cd frontend
npm run dev
```

The Vite development server prints the local frontend address when it starts.

## API reference

The API is mounted at the backend origin (local default `http://localhost:5000`). JSON request bodies are expected. Successful authentication returns `{ "user": { ... }, "token": "..." }`; job details are returned in a `{ "job": { ... } }` envelope.

### Authentication

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | No | Register with `name`, `email`, and `password`; returns `201` and a user/token response. |
| `POST` | `/api/auth/login` | No | Log in with `email` and `password`; returns `200` and a user/token response. |

The backend validates registration input, normalizes email, hashes passwords, returns `409` for duplicate email, and returns `401` for invalid login credentials. Authentication endpoints are limited to 10 attempts per IP per 15-minute window using the in-process rate-limit store.

### Job applications

All `/api/jobs` endpoints require `Authorization: Bearer <JWT>`. Job status must be one of `Applied`, `Interview`, `Offer`, or `Rejected`. Every query is restricted to the authenticated owner; requests for a missing or another user's job return `404`.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/jobs` | Create an application. Required fields: `companyName`, `jobTitle`. Optional fields: `location`, `jobType`, `applicationDate`, `interviewDate`, `jobUrl`, `notes`, `status`. Returns `201`. |
| `GET` | `/api/jobs` | List the authenticated user's applications with optional query parameters described below. Returns `{ "jobs": [...], "pagination": { "page", "limit", "total", "totalPages" } }`. |
| `GET` | `/api/jobs/stats` | Return `{ "total": n, "byStatus": { "Applied": n, "Interview": n, "Offer": n, "Rejected": n } }` for the authenticated user. |
| `GET` | `/api/jobs/:id` | Read one owned job. Returns `{ "job": ... }`. |
| `PATCH` | `/api/jobs/:id` | Partially update an owned job. Only supported job fields may be supplied. Returns `{ "job": ... }`. |
| `DELETE` | `/api/jobs/:id` | Delete an owned job. Returns `204` on success. |

Supported list query parameters:

| Parameter | Meaning |
| --- | --- |
| `search` | Case-insensitive text search over company name, job title, and location. |
| `status` | Exact status filter. |
| `jobType` | Exact job-type filter. |
| `location` | Case-insensitive location filter. |
| `applicationDateFrom`, `applicationDateTo` | Inclusive application-date range (`YYYY-MM-DD`). |
| `page`, `limit` | Pagination; defaults to page `1` and limit `20`, maximum limit `100`. |
| `sortBy` | `applicationDate`, `interviewDate`, `companyName`, `jobTitle`, or `createdAt`. |
| `sortOrder` | `asc` or `desc`; defaults to descending. |

### General API response behavior

Invalid input or IDs generally return `400`; missing/invalid authentication returns `401`; an absent or non-owned job returns `404`; duplicate account registration returns `409`; and unexpected server errors return sanitized `500` responses. JSON bodies are limited to 16 KB, malformed JSON returns `400`, and oversized JSON returns `413`.

## Authentication and security

- Passwords are stored as bcrypt hashes (cost factor 12); raw passwords are not returned. Password input must be at least eight characters and no more than bcrypt's 72-byte limit.
- JWTs are signed and verified with the HS256 algorithm, and tokens expire after one day.
- The frontend API groundwork stores a token in `sessionStorage` and attaches it to protected requests. Browser storage is accessible to same-origin JavaScript and can be exposed by an XSS vulnerability; it is not equivalent to an HttpOnly, Secure cookie.
- Missing or expired protected-request tokens are handled as unauthorized responses. The backend currently has no token refresh or revocation endpoint.
- Job create/update inputs use explicit field allowlists. Reads, writes, deletes, list queries, and statistics are scoped to the JWT user's ID.
- Helmet, request-size limits, CORS, rate limiting, ID/input validation, and generic client-facing server errors are enabled.
- Rate limiting uses an in-memory per-process store. It does not coordinate across multiple instances and resets on restart.
- Duplicate registration responses can reveal whether an email address is already registered; consider a non-disclosing response for a public production service.

## Automated tests and verification

The backend tests use `node:test` and Supertest with isolated mocks; they do not require a live MongoDB instance:

```bash
cd backend
npm test
```

**Latest recorded backend test run:** 16 tests passed, 0 failed. Coverage includes authentication, job CRUD, request validation, search/filter/sort/pagination, dashboard totals, and cross-user access protection.

Frontend scripts are:

```bash
cd frontend
npm run build
npm run lint
```

The most recent recorded frontend lint attempt did **not** complete: Windows Application Control blocked Oxlint's native binding, and the WASM fallback was unavailable. A frontend build result has not been recorded for the current frontend implementation. Do not interpret either check as passing until rerun successfully in an environment where the installed tooling can execute.

## Screenshots

No verified CareerTrack UI screenshots are included yet. Add genuine screenshots after the frontend dashboard and workflows are implemented and captured; no placeholder or generated image is presented as an application screenshot.

## Code0 development activities and independent verification

| Activity | Outcome |
| --- | --- |
| Backend architecture/security review | Reviewed database setup, authentication, user model, and controller behavior without displaying `.env` values. Identified missing auth route wiring, configuration validation needs, token verification, and input/error-handling improvements. |
| Authentication implementation | Added auth route/middleware, HS256 token handling, configuration checks, request limits, and isolated tests while preserving password hashing and login behavior. A later backend test run reported 9 passing tests. |
| Job application API implementation | Added the Job model, owner-scoped controller/routes, validation, search/filter/sort/pagination, and statistics. The latest recorded backend test run reported 16 passing tests, including cross-user access tests. |
| Frontend implementation planning | Reviewed API contracts and frontend dependencies. Vite 7 and React plugin 5 compatibility was preserved. |
| Independent verification | Security review identified login timing and rate-limit test-isolation concerns; the implementation added a dummy bcrypt comparison for unknown users and isolated limiter state per app instance. Cross-user API tests also verify resource isolation. |
| Frontend implementation status | Work began on the Axios service, auth context, and protected route. The task was stopped when Oxlint could not load its native/WASM binding under the current Windows policy; the UI pages and remaining plan tasks are not complete. |

All test numbers above are recorded command outcomes, not estimates. The frontend lint failure is reported as a failure to execute; the frontend build has not been recorded as passing.

## Known limitations and future improvements

- Finish the frontend: responsive navigation, accessible login/register, dashboard visualizations, application list/detail/edit/create views, filtering, pagination, loading/empty/error states, and delete confirmation.
- Add frontend-level tests for session expiry, API errors, keyboard navigation, and responsive workflows.
- Replace in-memory rate limiting with a shared store when running multiple backend instances; review proxy trust settings for the deployment topology.
- Consider secure HttpOnly cookie-based sessions, CSRF defenses, token refresh/revocation, and stronger session lifecycle management.
- Reduce account enumeration through registration responses and consider additional login-abuse monitoring.
- Improve search scalability with suitable indexes or a dedicated search strategy as the dataset grows.
- Add production observability and safe startup-stage diagnostics without logging raw MongoDB errors or connection strings.

## Deployment

No deployment target or live deployment URL is configured or verified in this repository. A generic deployment sequence is:

1. Provision MongoDB and a Node.js runtime. Configure `MONGO_URI`, a strong random `JWT_SECRET` of at least 32 bytes, and the deployed frontend origin in `CLIENT_URL` using the host's secret/configuration manager. On Render, use its assigned `PORT`; do not hardcode a separate port.
2. From `backend/`, install dependencies with `npm ci` and run `npm start`. The API validates required environment values and connects to MongoDB before listening. Startup logs identify whether environment validation, MongoDB connection, or listener setup failed without printing raw MongoDB errors or credentials.
3. Configure `VITE_API_URL` as the deployed API origin at frontend build time. From `frontend/`, install dependencies and run `npm run build`.
4. Publish the generated `frontend/dist` directory to a static host. Configure SPA fallback to `index.html`, HTTPS, and CORS to allow only the production frontend origin.
5. Keep credentials out of source control and browser-visible build variables; restrict database network access and use TLS for production connections.
6. Smoke-test registration/login, authorized and unauthorized API access, CRUD, statistics, and deployed CORS behavior before release.

These are deployment steps, not evidence that CareerTrack has been deployed.

## Author

**Kollipara Soma Durga Praneeth**
