# NL → SQL Demo (TypeScript)

A tiny app that turns plain-English questions into SQL, runs the query on a real SQLite database, and shows the result in the Node.js console.

Note: NL→SQL via MCP is not implemented yet (per instruction). The backend uses a simple stub translator that maps a few example prompts to SQL.

## Tech
- Backend: Node.js, TypeScript, Express, better-sqlite3
- Frontend: React + TypeScript (Vite)
- Database: SQLite (file `data.sqlite` created automatically in the backend folder)

## Projects
This repo now contains two separate projects that can run independently:
- `backend/` — API server
- `frontend/` — React UI

## Getting Started

### Backend (run independently)
```
cd backend
npm install
npm run dev   # http://localhost:3000
```

### Frontend (run independently)
```
cd frontend
npm install
npm run dev   # http://localhost:5173 (proxies /api to :3000 in dev)
```

Open http://localhost:5173 to use the UI while the backend runs on http://localhost:3000.

### Optional: Serve built frontend via backend
You can also build the frontend and have the backend serve the static files (when running in this monorepo layout):
```
# Build frontend
cd frontend && npm run build && cd ..

# Build and start backend
cd backend
npm run build
npm start   # Visit http://localhost:3000
```

## Usage
- Type a question like:
  - "list users"
  - "orders"
  - "total orders per user"
- Click Submit
- Check the backend console to see the translated SQL and query results printed.

## MCP TODO
This project is structured to add an MCP-based NL→SQL translator later. Replace the `translatePromptToSQL` stub in `backend/src/index.ts` with calls to an MCP client (or comparable service). Keep returning SQL strings that are safe and validated for execution.

## Docker (Quick Run)
This repo now uses separate Docker images for the backend and the frontend, each with its own Dockerfile in its respective folder.

Prerequisites:
- Docker and Docker Compose installed
- Optional: set `OPENAI_API_KEY` in your shell if you want the AI translation to work

Build and run both services with Compose:
```
# from repo root
OPENAI_API_KEY=your_key_here docker compose up --build
```
Then open:
- Frontend (Vite dev server): http://localhost:5173
- Backend API: http://localhost:3000

Notes:
- The frontend runs via the Vite dev server and proxies requests from `/api` to the backend on port 3000 during development.
- The SQLite database file is persisted to `backend/data.sqlite` on your host via a bind mount and is used at `/app/data.sqlite` inside the backend container.
- If you don’t set `OPENAI_API_KEY`, the AI translation step may fail; set it to use the `/api/query` endpoint as intended.
- To stop: Ctrl+C, then `docker compose down`.

Manual Docker build/run (without Compose):
```
# Backend
cd backend
docker build -t nlp-sql-mvp-backend .
docker run --rm -p 3000:3000 \
  -e OPENAI_API_KEY="$OPENAI_API_KEY" \
  -v "$(pwd)/data.sqlite":/app/data.sqlite \
  nlp-sql-mvp-backend

# Frontend (in a separate terminal)
cd ../frontend
docker build -t nlp-sql-mvp-frontend .
docker run --rm -p 5173:5173 \
  --add-host=host.docker.internal:host-gateway \
  nlp-sql-mvp-frontend
```
# nlp_sql_mvp
