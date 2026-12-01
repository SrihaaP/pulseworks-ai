# PulseWorks backend

The backend is a separate Node.js/Express service backed by MongoDB and
Mongoose. Task routes require a bearer token; users can register and log in to
receive one. Each user's task queries are scoped to that account.

## Requirements

- Node.js 20 or newer
- MongoDB 7 or newer (local or hosted)

## Setup

1. Run `npm install` from `pulseworks-backend`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` and replace `JWT_SECRET` with a random value of at least
   32 characters. Keep `.env` private.
4. Start the server with `npm run dev`, or use `npm start`.

The API listens on port 5000 by default. `CORS_ORIGINS` is a comma-separated
allowlist; set it to the exact frontend origins that should be allowed.

## API

- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/tasks`
- `POST /api/tasks`
- `GET /api/tasks/:taskId`
- `PATCH /api/tasks/:taskId`
- `DELETE /api/tasks/:taskId`

Send task requests with `Authorization: Bearer <token>` and JSON content.
Registration accepts `email`, `password`, and `displayName`. Task bodies accept
`title`, `description`, `priority`, `status`, and `dueDate`. Inputs are
validated, unknown fields are rejected, and text values are sanitized.

## Tests

Run `npm test` to execute the API integration tests against an ephemeral
MongoDB instance. The tests exercise authentication, validation, sanitization,
ownership isolation, task CRUD, CORS, and structured error responses.
