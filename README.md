# PulseWorks AI

PulseWorks AI is a React and Vite enterprise workspace dashboard with task
management, workspace analytics, saved preferences, and JSONPlaceholder task
import.

## Frontend setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and adjust the Vite settings if needed.
3. Start the development server with `npm run dev`.

The frontend environment variables are:

| Variable | Purpose |
| --- | --- |
| `VITE_APP_NAME` | Name shown in the workspace system banner |
| `VITE_APP_ENV` | Environment label shown in the system banner |
| `VITE_API_BASE_URL` | Base URL reserved for the separate backend API |
| `VITE_PDF_MAX_SIZE_MB` | Client-side PDF size limit; keep in sync with the backend |

The dashboard includes Overview, Tasks, Analytics, Settings, and External API
pages. Task and imported-record state is held in the browser session; workspace
preferences are saved in local storage.

Task cards can upload PDF documents and ask grounded questions about them.
The backend extracts text, creates overlapping chunks and embeddings, stores
document metadata and chunks in MongoDB, and uses Atlas Vector Search when
configured. Answers include document and page citations.

## Validation

- `npm run build` creates the production frontend bundle.
- `npm run lint` runs ESLint over the project.

## Backend

The separate Express and MongoDB backend is documented in
[`pulseworks-backend/README.md`](./pulseworks-backend/README.md).
