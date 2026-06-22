// db.js
// Sets up a local SQLite database that stores chat history permanently
// (never auto-cleared), plus a small table to track login/greeting state.

const path = require('path');
const Database = require('better-sqlite3');

const DB_PATH = path.join(__dirname, 'data', 'saloni.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);
`);

function addMessage(role, content) {
  const stmt = db.prepare('INSERT INTO messages (role, content) VALUES (?, ?)');
  return stmt.run(role, content);
}

// Returns the most recent N messages, oldest-first, for feeding to Claude as context.
function getRecentMessages(limit = 40) {
  const rows = db
    .prepare('SELECT role, content, created_at FROM messages ORDER BY id DESC LIMIT ?')
    .all(limit);
  return rows.reverse();
}

// Returns ALL messages, oldest first (used for the chat history view).
function getAllMessages() {
  return db.prepare('SELECT role, content, created_at FROM messages ORDER BY id ASC').all();
}

function getState(key) {
  const row = db.prepare('SELECT value FROM app_state WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setState(key, value) {
  db.prepare(
    'INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

module.exports = {
  db,
  addMessage,
  getRecentMessages,
  getAllMessages,
  getState,
  setState,
};
