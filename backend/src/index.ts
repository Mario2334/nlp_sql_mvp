import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import path from 'path';
import { open, Database } from 'sqlite';
import { randomUUID } from 'crypto';
import sqlite3 from 'sqlite3';
import { translateAIPromptToSQL } from './agent';
import { configDotenv } from 'dotenv';

configDotenv();

let db: Database<sqlite3.Database, sqlite3.Statement>;

async function initDb() {
  db = await open({
    filename: path.join(__dirname, '..', 'data.sqlite'),
    driver: sqlite3.Database,
  });
  try {
    const res = await db.get<{ journal_mode: string }>("PRAGMA journal_mode = WAL");
    console.log('SQLite journal_mode set attempt:', res);
  } catch (e) {
    console.warn('Failed to enable WAL journal mode, falling back to DELETE. This can happen when the DB file is bind-mounted as a single file (no room for -wal/-shm).');
    try {
      const res2 = await db.get<{ journal_mode: string }>("PRAGMA journal_mode = DELETE");
      console.log('SQLite journal_mode fallback result:', res2);
    } catch (e2) {
      console.warn('Failed to set journal_mode=DELETE as well; continuing with SQLite defaults. Error:', e2);
    }
  }

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  const row = (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM users')) as { c: number };
  if (row && row.c === 0) {
    const now = new Date().toISOString();
    const info1 = await db.run('INSERT INTO users (name, email, created_at) VALUES (?, ?, ?)', 'Alice', 'alice@example.com', now);
    const info2 = await db.run('INSERT INTO users (name, email, created_at) VALUES (?, ?, ?)', 'Bob', 'bob@example.com', now);
    await db.run('INSERT INTO users (name, email, created_at) VALUES (?, ?, ?)', 'Charlie', 'charlie@example.com', now);

    const user1Id = info1.lastID;
    const user2Id = info2.lastID;
    await db.run('INSERT INTO orders (user_id, total_cents, created_at) VALUES (?, ?, ?)', user1Id, 2599, now);
    await db.run('INSERT INTO orders (user_id, total_cents, created_at) VALUES (?, ?, ?)', user1Id, 1099, now);
    await db.run('INSERT INTO orders (user_id, total_cents, created_at) VALUES (?, ?, ?)', user2Id, 4999, now);
  }

  // Seed contacts if empty
  const contactsCount = (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM contacts')) as { c: number };
  if (contactsCount && contactsCount.c === 0) {
    const now = new Date().toISOString();
    await db.run('INSERT INTO contacts (first_name, last_name, email, created_at) VALUES (?, ?, ?, ?)', 'Alice', 'Anderson', 'alice@example.com', now);
    await db.run('INSERT INTO contacts (first_name, last_name, email, created_at) VALUES (?, ?, ?, ?)', 'Bob', 'Brown', 'bob@example.com', now);
    await db.run('INSERT INTO contacts (first_name, last_name, email, created_at) VALUES (?, ?, ?, ?)', 'Charlie', 'Clark', 'charlie@example.com', now);
  }

  // Seed cases if empty
  const casesCount = (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM cases')) as { c: number };
  if (casesCount && casesCount.c === 0) {
    const now = new Date().toISOString();
    await db.run('INSERT INTO cases (topic, created_at) VALUES (?, ?)', 'Billing Issue', now);
    await db.run('INSERT INTO cases (topic, created_at) VALUES (?, ?)', 'Technical Support', now);
    await db.run('INSERT INTO cases (topic, created_at) VALUES (?, ?)', 'Account Upgrade', now);
  }
}

const app = express();

app.use(morgan('dev'));
app.use(cors());
app.use(express.json());

const ready = initDb();

const conversations = new Map<string, Array<{ user: string; assistantSql?: string }>>();

// API endpoint: receive prompt, translate (stub), run SQL, log results
app.post('/api/query', async (req, res) => {
  try {
    await ready;
    const { prompt, sessionId: incomingSessionId } = req.body as { prompt?: string; sessionId?: string };
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt is required (string)' });
    }

    const sessionId = typeof incomingSessionId === 'string' && incomingSessionId.trim() ? incomingSessionId : randomUUID();
    const history = conversations.get(sessionId) || [];

    const ai_sql = await translateAIPromptToSQL(prompt, history);
    console.log('\n--- Session ---');
    console.log(sessionId);
    console.log('--- Prompt Received ---');
    console.log(prompt);
    console.log('--- Translated SQL (AI) ---');
    console.log(ai_sql);

    let result: any;
    if (/^\s*select/i.test(ai_sql)) {
      result = await db.all(ai_sql);
    } else {
      const info = await db.run(ai_sql);
      result = { changes: info.changes, lastInsertRowid: info.lastID };
    }

    // Update memory with this turn
    const updated = [...history, { user: prompt, assistantSql: ai_sql }];
    // Keep bounded memory (last 20 exchanges)
    const trimmed = updated.slice(-20);
    conversations.set(sessionId, trimmed);

    console.log('--- Query Result ---');
    console.dir(result, { depth: null, colors: true });

    return res.json({ ok: true, data: result, sql: ai_sql, sessionId });
  } catch (err: any) {
    console.error('Error executing query:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Optionally serve static frontend if built (monorepo layout: ../../frontend/dist)
const monorepoFrontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
app.use(express.static(monorepoFrontendDist));
app.get('*', (req, res, next) => {
  if (req.method === 'GET') {
    return res.sendFile(path.join(monorepoFrontendDist, 'index.html'), (err) => {
      if (err) next();
    });
  }
  next();
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log('Submit prompts from the UI or via:');
  console.log('curl -X POST http://localhost:3000/api/query -H "Content-Type: application/json" -d "{\\"prompt\\":\\"list users\\"}"');
});
