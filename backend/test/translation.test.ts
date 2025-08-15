import { describe, it, expect, beforeAll } from 'vitest';
import path from 'path';
import { open, Database } from 'sqlite';
import sqlite3 from 'sqlite3';
import { translateAIPromptToSQL, getTableSchema } from '../src/agent';

let db: Database<sqlite3.Database, sqlite3.Statement>;
const dbPath = path.join(__dirname, '..', 'data.sqlite');

describe('Basic translation/execution pipeline', () => {
  beforeAll(async () => {
    process.env.TEST_MODE = '1';
    db = await open({ filename: dbPath, driver: sqlite3.Database });
    await db.exec('PRAGMA journal_mode = WAL');
    await db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      );
    `);
    const count = (await db.get<{ c: number }>('SELECT COUNT(*) AS c FROM users')) as { c: number };
    if (count.c === 0) {
      const now = new Date().toISOString();
      await db.run('INSERT INTO users (name, email, created_at) VALUES (?, ?, ?)', 'Alice', 'alice@example.com', now);
      await db.run('INSERT INTO users (name, email, created_at) VALUES (?, ?, ?)', 'Bob', 'bob@example.com', now);
    }
  });

  it('getTableSchema returns schema JSON containing users table', async () => {
    const schemaJson = await getTableSchema();
    expect(typeof schemaJson).toBe('string');
    const parsed = JSON.parse(schemaJson as string);
    expect(parsed).toHaveProperty('users');
    expect(Array.isArray(parsed.users)).toBe(true);
    const cols = parsed.users.map((c: any) => c.name);
    expect(cols).toContain('name');
    expect(cols).toContain('email');
  });

  it('translateAIPromptToSQL returns deterministic SQL in TEST_MODE and it executes', async () => {
    const sql = await translateAIPromptToSQL('list users');
    expect(sql.trim().toLowerCase()).toBe('select * from users;');
    const rows = await db.all(sql);
    expect(Array.isArray(rows)).toBe(true);
    expect(rows.length).toBeGreaterThan(0);
  });
});
