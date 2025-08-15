# NL → SQL Demo (TypeScript)

A tiny app that turns plain-English questions into SQL, runs the query on a real SQLite database, and shows the result in the UI and server logs.

## Tech
- Backend: Node.js, TypeScript, Express, sqlite (sqlite3 driver)
- Frontend: React + TypeScript (Vite)
- Database: SQLite (file `backend/data.sqlite`, created/seeded automatically)

## Projects
This repo contains two separate projects that can run independently:
- `backend/` — API server
- `frontend/` — React UI

## How to run locally

### 1) Backend
- Requirements: Node.js 20+, npm
- Steps:
  - cd backend
  - npm install
  - Optional env: copy backend/.env to set OPENAI_API_KEY if you want live LLM translation (see Environment variables below)
  - npm run dev (starts http://localhost:3000)

### 2) Frontend
- Requirements: Node.js 20+, npm
- Steps:
  - cd frontend
  - npm install
  - npm run dev (starts http://localhost:5173)
  - In dev, the frontend calls the backend at http://localhost:3000 via relative /api

### 3) Serve built frontend via backend (optional)
You can build the frontend and have the backend serve the static files (monorepo-aware path):
```
# Build frontend
cd frontend && npm run build && cd ..

# Build and start backend
cd backend
npm run build
npm start   # Visit http://localhost:3000
```

## Environment variables
- OPENAI_API_KEY: required only if you want the LLM-powered translator to run (non-test mode). Can be set in:
  - backend/.env when running backend locally, or
  - .env at repo root when using docker-compose
- PORT (optional): backend port (default 3000). docker-compose maps it to 3001 on host for the container.
- TEST_MODE (optional): when set to 1, translation is deterministic and offline (no network calls). Tests enable this automatically.

## Database setup/seed
- No manual setup needed. On first backend start, a SQLite file backend/data.sqlite is created.
- The server runs migrations and seeds minimal data in tables users, contacts, cases, and orders in src/index.ts:initDb().
- You can delete backend/data.sqlite to reset the database; it will be recreated and re-seeded on next start.

## Which MCP/processor is used and how it’s wired in
- Processor/orchestration: Voltagent Agent with Vercel AI provider using the ai-sdk OpenAI client.
  - File: backend/src/agent.ts
  - The Agent is configured with instructions that include an inlined SQLite schema (from getTableSchema()).
  - Model: openai('gpt-5-nano') via @ai-sdk/openai through @voltagent/vercel-ai. Provide OPENAI_API_KEY to enable.
  - translateAIPromptToSQL(prompt, history) composes the prompt with conversation history and returns only SQL text.
- MCP status: No MCP tool server is used in this repo. The translation uses an LLM “processor” directly. For deterministic tests or offline usage, set TEST_MODE=1 which bypasses any network calls and returns known SQL for common prompts.
- Wiring into the app:
  - backend/src/index.ts calls translateAIPromptToSQL() in the /api/query route, executes the returned SQL against SQLite, and returns the result plus the SQL.

## Usage
- Try prompts like:
  - "list users"
  - "count users"
  - "sum orders"
- Click Submit and see SQL and results in the UI; backend logs include the session, SQL, and DB results.

## Trade-offs, assumptions, and known limitations
- Security: The returned SQL is executed directly. In real systems, you must validate/whitelist SQL or generate parameterized queries and enforce strict schema constraints to avoid destructive statements.
- SQLite only: This demo targets SQLite; SQL generated may use SQLite-specific syntax.
- Schema context: getTableSchema() dumps table schemas but not foreign keys/indices in rich detail; complex joins may be imperfect.
- No auth/multi-tenancy: Public demo with in-memory conversation state per process; memory resets on restart and is limited to last 20 exchanges.
- Determinism: TEST_MODE returns canned SQL for a few intents; outside TEST_MODE, results depend on the LLM and your OPENAI_API_KEY quota/availability.
- Rate limits/costs: When not in TEST_MODE, queries incur LLM calls and may hit provider rate limits.

## Docker (Quick Run)
This repo uses separate Docker images for the backend and the frontend, each with its own Dockerfile.

Prerequisites:
- Docker and Docker Compose installed
- Environment file at repo root: copy .env.example to .env and set OPENAI_API_KEY (if you want live LLM translation)

Build and run both services with Compose:
```
# from repo root
cp .env.example .env  # then edit .env and set OPENAI_API_KEY
docker compose up --build
```
Alternatively, pass via shell:
```
OPENAI_API_KEY=your_key_here docker compose up --build
```
Then open:
- Frontend (Vite dev server): http://localhost:5173
- Backend API (via host): http://localhost:3001

Notes:
- The frontend dev server proxies /api to the backend. In Compose, it uses http://backend:3000; locally it defaults to http://localhost:3000.
- The SQLite database is persisted to backend/data.sqlite on your host and mounted to /app/data.sqlite in the backend container.
- If you don’t set OPENAI_API_KEY and are not in TEST_MODE, translation may fail. You can set TEST_MODE=1 for deterministic offline behavior.
- Stop with Ctrl+C, then docker compose down.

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