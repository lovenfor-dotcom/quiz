import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(config.dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  initSchema(db);
  recoverInterruptedSessions(db);
  dbInstance = db;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
    dbInstance = null;
  }
}

function recoverInterruptedSessions(db: DatabaseSync): void {
  // If server restarted mid-question, in-memory timers are gone; recover safely to LEADERBOARD or CHALLENGE_READY
  db.exec(`
    UPDATE sessions
    SET status = CASE WHEN current_question_index >= 0 THEN 'LEADERBOARD' ELSE 'CHALLENGE_READY' END
    WHERE status IN ('QUESTION_ACTIVE', 'QUESTION_RESULT');
    UPDATE participants SET is_connected = 0;
  `);
}

export function runTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'AUTHORING',
      target_question_count INTEGER NOT NULL DEFAULT 2,
      settings_json TEXT NOT NULL,
      current_question_index INTEGER NOT NULL DEFAULT -1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      student_number TEXT NOT NULL,
      student_name TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      current_streak INTEGER NOT NULL DEFAULT 0,
      is_connected INTEGER NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      UNIQUE(session_id, student_number, student_name)
    );

    CREATE INDEX IF NOT EXISTS idx_participants_session ON participants(session_id);

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      author_participant_id TEXT,
      author_name TEXT NOT NULL,
      author_student_number TEXT,
      type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      is_included INTEGER NOT NULL DEFAULT 1,
      order_index INTEGER NOT NULL DEFAULT 0,
      time_limit_sec INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (author_participant_id) REFERENCES participants(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_questions_session ON questions(session_id, order_index);

    CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      submitted_json TEXT NOT NULL,
      is_correct INTEGER NOT NULL,
      score_earned INTEGER NOT NULL DEFAULT 0,
      response_time_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
      FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE CASCADE,
      UNIQUE(question_id, participant_id)
    );

    CREATE INDEX IF NOT EXISTS idx_answers_session_question ON answers(session_id, question_id);
    CREATE INDEX IF NOT EXISTS idx_answers_participant ON answers(participant_id);
  `);

  // Safe migration for existing databases created before time_limit_sec column
  const cols = db.prepare('PRAGMA table_info(questions)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'time_limit_sec')) {
    db.exec('ALTER TABLE questions ADD COLUMN time_limit_sec INTEGER;');
  }
}
