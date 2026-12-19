# CareerTrack

CareerTrack is a MERN job-application tracker that helps people organize their job search, follow application progress, and keep interview details in one place.

## Objectives

- Provide a responsive interface for maintaining a personal job-application pipeline.
- Secure accounts with password hashing and JWT-based authentication.
- Keep each user's job records and statistics isolated.
- Demonstrate a full-stack application with documented APIs, validation, and automated backend tests.

## Application features

### Accounts and security

- Register and sign in with email and password.
- Hash passwords with bcrypt; authenticate protected API requests with HS256 JWT bearer tokens.
- Keep the browser session in `sessionStorage`; sign out locally and handle expired sessions.
- Validate input and return sanitized API errors.

### Job search workspace

- Create, view, edit, and delete job applications.
- Track company, role, location, job type, application date, interview date, job URL, notes, and status.
- View total application counts and counts by status on the dashboard.
- Search company, job title, and location; filter by status, job type, location, and application-date range.
- Sort by application date, interview date, company, job title, or date added; paginate results.
- Confirm before deleting an application.

Application statuses are `Applied`, `Interview`, `Offer`, and `Rejected`. Every job operation and dashboard count is scoped to the authenticated user.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 7, React Router 7, Axios, Lucide React |
| Backend | Node.js, Express 5, Mongoose 9 |
| Database | MongoDB |
| Authentication and security | `jsonwebtoken` (HS256), `bcryptjs`, Helmet, CORS, `express-rate-limit` |
| Verification | Node.js built-in test runner, Supertest, Oxlint |
| Hosting | Vercel (frontend), Render (backend) |

## Architecture

The browser runs the React/Vite single-page application. Axios sends JSON requests to the Express API, configured through `VITE_API_URL`. Public authentication routes issue JWTs; protected job routes verify bearer tokens and use Mongoose to read or update MongoDB records belonging to the authenticated user. Vercel rewrites client-side paths to the SPA entry point.

```text
Browser
  └── React + React Router (Vercel)
       └── Axios + VITE_API_URL
            └── Express API (Render)
                 ├── /api/auth
                 └── /api/jobs (JWT protected)
                      └── Mongoose
                           └── MongoDB
```

### Project structure

```text
CareerTrack/
├── backend/
│   ├── config/                 # MongoDB connection and environment validation
│   ├── controllers/            # Authentication and job API handlers
│   ├── middleware/             # JWT authentication and auth rate limiting
│   ├── models/                 # User and Job schemas
│   ├── routes/                 # Express route definitions
│   ├── tests/                  # Authentication and job API tests
│   ├── app.js
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── components/         # Protected route
│   │   ├── context/            # Authentication provider, context, and hook
│   │   ├── services/           # Axios API client
│   │   ├── App.jsx             # Routes and application views
│   │   └── *.css               # Responsive dark-theme styles
│   ├── vercel.json             # SPA route rewrite
│   └── index.html
└── README.md
```

## Live application

- **Frontend:** [https://careertrack-phi.vercel.app](https://careertrack-phi.vercel.app)
- **Backend:** [https://careertrack-exkq.onrender.com](https://careertrack-exkq.onrender.com)
- **GitHub:** [praneethH2/CareerTrack](https://github.com/praneethH2/CareerTrack)

The frontend build must be configured with `VITE_API_URL` set to the backend origin.

## Local installation and configuration

Requirements: Node.js and npm, plus a MongoDB deployment or local MongoDB instance.

Install each package from the repository root:

```bash
cd backend
npm ci

cd ../frontend
npm ci
```

Create a local backend environment file (for example, `backend/.env`) using your own values. Do not commit environment files or put backend secrets in frontend variables:

```dotenv
# Backend
MONGO_URI=<mongodb-connection-string>
JWT_SECRET=<random-secret-at-least-32-bytes>
PORT=<local-port-or-platform-assigned-port>
CLIENT_URL=<frontend-origin>

# Frontend build-time setting
VITE_API_URL=<backend-origin>
```

`MONGO_URI` and `JWT_SECRET` are required. The JWT secret must be at least 32 bytes. `PORT` defaults to `5000` for local development; Render supplies the production port. The backend binds to `0.0.0.0`. `CLIENT_URL` controls the allowed frontend origin. `VITE_API_URL` is exposed in browser code and must contain only the API origin, never a secret. The repository's `.gitignore` rules exclude `.env` and `.env.*` files (except an optional `.env.example`).

Run the API and frontend in separate terminals:

```bash
cd backend
npm start
```

```bash
cd frontend
npm run dev
```

## REST API

JSON request bodies are used. Successful authentication returns a user and JWT. All `/api/jobs` endpoints require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register with `name`, `email`, and `password`; returns `201`. |
| `POST` | `/api/auth/login` | Public | Sign in with `email` and `password`; returns `200`. |
| `POST` | `/api/jobs` | Authenticated | Create a job application; returns `201`. |
| `GET` | `/api/jobs` | Authenticated | List owned applications with supported search, filters, sorting, and pagination. |
| `GET` | `/api/jobs/stats` | Authenticated | Return total and per-status counts for the current user. |
| `GET` | `/api/jobs/:id` | Authenticated | Read one owned application. |
| `PATCH` | `/api/jobs/:id` | Authenticated | Update allowed fields on one owned application. |
| `DELETE` | `/api/jobs/:id` | Authenticated | Delete one owned application; returns `204`. |

The list endpoint supports `search`, `status`, `jobType`, `location`, `applicationDateFrom`, `applicationDateTo`, `page`, `limit`, `sortBy`, and `sortOrder`. The application-date range is inclusive and uses `YYYY-MM-DD`; pagination defaults to page `1` and limit `20` (maximum `100`). Sort fields are `applicationDate`, `interviewDate`, `companyName`, `jobTitle`, and `createdAt`; sort order is `asc` or `desc`.

## Code0 development activities

| Activity | Assistance, independent verification, and outcome |
| --- | --- |
| Authentication security review | A security review examined the authentication and data-access flow and identified areas needing stronger route wiring, environment validation, token verification, and request/error handling. A later independent review called out login timing and rate-limit test-isolation concerns; those concerns were addressed with a dummy password hash comparison for unknown users and isolated limiter instances. |
| Secure authentication implementation | Code0 implemented registration and login, bcrypt password hashing, HS256 JWT creation and verification, input checks, rate limiting, and protected routes. The backend auth tests independently exercise registration, login, invalid credentials/tokens, and rate limiting. |
| Job management API implementation | Code0 implemented owner-scoped job CRUD, validation, filtering, search, sorting, pagination, and dashboard statistics. Backend tests verify cross-user access restrictions and the supported list and statistics behavior. |
| Render startup diagnostics | Code0 added required configuration and port validation, stage-specific startup diagnostics that avoid raw database errors, and explicit binding to Render's port on `0.0.0.0`. Startup tests check sanitized stage logging and the listener address. |
| React frontend implementation | Code0 replaced the Vite starter page with account screens, protected workspace, dashboard, and job-management workflows; added responsive styling and Vercel SPA routing. Independent production build and lint checks succeeded; the production workflow was manually exercised as listed below. |

## Verification and production checks

- **Backend automated tests:** 18 passed, 0 failed (`cd backend && npm test`).
- **Frontend lint:** 0 warnings, 0 errors (`cd frontend && npm run lint`).
- **Frontend production build:** successful (`cd frontend && npm run build`).
- **Manual production testing:** registration, login, logout, job creation, editing and deletion, search, status filtering, and dashboard statistics were checked against the deployed application.

## Screenshots

### Login

![CareerTrack login screen](screenshots/login.png)

### Registration

![CareerTrack registration screen](screenshots/register.png)

### Dashboard

![CareerTrack dashboard](screenshots/dashboard.png)

### Applications

![CareerTrack applications list](screenshots/applications.png)

### Add application

![CareerTrack add application form](screenshots/add-application.png)

## Known limitations

- The Render free tier may spin down an idle service, causing a cold start and a delay on the first request.
- Authentication tokens are stored in browser `sessionStorage`, which is accessible to same-origin JavaScript; this is not equivalent to an HttpOnly cookie. There is no refresh or revocation endpoint.
- Authentication rate limiting uses an in-memory store and does not coordinate across multiple backend instances.
- Search and date filtering are implemented by the API over application data; only application dates can be filtered by date range. Interview dates can be recorded, displayed, and used for sorting.
- Backend automated tests use isolated mocks and do not verify a live MongoDB deployment. Production connectivity and availability depend on the configured hosting services.

## Developer

**Kollipara Soma Durga Praneeth**
