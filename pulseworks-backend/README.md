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
   32 characters. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
   `CLOUDINARY_API_SECRET` using the values from your Cloudinary account. Keep
   `.env` private; image uploads require all three Cloudinary variables.
4. Set `OPENROUTER_API_KEY` for task summaries and document RAG. Set
   `OPENROUTER_EMBEDDING_MODEL` to the embedding model you use and make
   `EMBEDDING_DIMENSIONS` match that model's output dimensions.
5. Start the server with `npm run dev`, or use `npm start`.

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

Task creation (`POST /api/tasks`) and updates (`PATCH /api/tasks/:taskId`) also
accept `multipart/form-data` with an optional image file field named
`attachment`. Images up to 5 MB are uploaded to Cloudinary and their secure
HTTPS URL is returned as `attachmentUrl` and saved with the task. Other task
fields may be sent as multipart text fields. Do not send Cloudinary credentials
from the frontend.

PDF document endpoints are task-scoped and require the same authenticated
session:

- `POST /api/tasks/:taskId/documents` with multipart field `document`
- `GET /api/tasks/:taskId/documents`
- `GET /api/tasks/:taskId/documents/:documentId`
- `POST /api/tasks/:taskId/documents/:documentId/questions`
- `DELETE /api/tasks/:taskId/documents/:documentId`

PDF uploads are validated by MIME type and file signature, parsed for
extractable text, chunked with overlap, embedded, and saved in MongoDB. The
raw PDF is stored only in the backend document collection. Questions accept a
JSON body such `{ "question": "..." }` and return an answer, a `retrieved`
flag, and source citations with document names and page numbers.

## MongoDB Atlas Vector Search

Document questions require an Atlas Vector Search index on the
`documentchunks` collection. The index must include the `embedding` vector
field and prefilter fields `owner`, `task`, and `document`.

In Atlas:

1. Open your database and select the `documentchunks` collection.
2. Open **Atlas Search** -> **Create Search Index** -> **Vector Search**.
3. Select JSON editor and use the following index definition. Replace
   `1536` if `EMBEDDING_DIMENSIONS` uses another dimension.

```json
{
  "name": "document_chunk_vector_index",
  "type": "vectorSearch",
  "definition": {
    "fields": [
      {
        "type": "vector",
        "path": "embedding",
        "numDimensions": 1536,
        "similarity": "cosine"
      },
      {
        "type": "filter",
        "path": "owner"
      },
      {
        "type": "filter",
        "path": "task"
      },
      {
        "type": "filter",
        "path": "document"
      }
    ]
  }
}
```

4. Set `ATLAS_VECTOR_INDEX=document_chunk_vector_index` to match the index
   name. Wait for the index status to become **Ready**.
5. Use an Atlas-hosted `MONGODB_URI`; local MongoDB cannot execute
   `$vectorSearch`.

`VECTOR_NUM_CANDIDATES` controls candidate expansion and
`VECTOR_SCORE_THRESHOLD` controls the minimum cosine score accepted for
context. If `ATLAS_VECTOR_INDEX` is missing, document questions return a clear
configuration error rather than attempting an unsupported local query.

The backend uses `pdfjs-dist` for PDF text extraction and `multer` for
in-memory upload handling. PDF uploads are limited to 10 MB by default,
support extractable text PDFs, and reject encrypted or empty PDFs.

## Local commands

From `pulseworks-backend`:

```sh
npm install
npm run dev
npm test
npm audit
```

From the frontend repository root:

```sh
npm install
npm run dev
npm run build
npm audit
```

## Tests

Run `npm test` to execute the API integration tests against an ephemeral
MongoDB instance. The tests exercise authentication, validation, sanitization,
ownership isolation, task CRUD, PDF validation and extraction, chunking,
embedding generation, document storage, document authorization, RAG
retrieval fallbacks, source citations, CORS, and structured error responses.
