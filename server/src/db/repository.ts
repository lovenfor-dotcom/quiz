import crypto from 'node:crypto';
import {
  DEFAULT_TIME_LIMITS,
  QUESTION_TYPES,
  type LeaderboardEntry,
  type Participant,
  type Question,
  type QuestionPayload,
  type QuestionType,
  type Session,
  type SessionReport,
  type SessionSettings,
  type SessionStatus,
  type SubmittedAnswer,
} from '@quizneo/shared';
import { getDb, runTransaction } from './database.js';
import { roundRobinAuthorShuffle } from '../utils/shuffle.js';

function nowIso(): string {
  return new Date().toISOString();
}

function generateId(prefix = ''): string {
  return prefix + crypto.randomBytes(6).toString('hex');
}

function defaultSettings(): SessionSettings {
  return {
    allowedTypes: [...QUESTION_TYPES],
    timeLimits: { ...DEFAULT_TIME_LIMITS },
  };
}

interface SessionRow {
  id: string;
  title: string;
  is_active: number;
  status: string;
  target_question_count: number;
  settings_json: string;
  current_question_index: number;
  created_at: string;
  updated_at: string;
  participant_count?: number;
  question_count?: number;
  included_question_count?: number;
}

interface ParticipantRow {
  id: string;
  session_id: string;
  student_number: string;
  student_name: string;
  total_score: number;
  current_streak: number;
  is_connected: number;
  joined_at: string;
  submitted_question_count?: number;
}

interface QuestionRow {
  id: string;
  session_id: string;
  author_participant_id: string | null;
  author_name: string;
  author_student_number: string | null;
  type: string;
  prompt: string;
  payload_json: string;
  is_included: number;
  order_index: number;
  time_limit_sec: number | null;
  created_at: string;
}

interface AnswerRow {
  id: string;
  session_id: string;
  question_id: string;
  participant_id: string;
  submitted_json: string;
  is_correct: number;
  score_earned: number;
  response_time_ms: number;
  created_at: string;
}

function mapSession(row: SessionRow): Session {
  let settings: SessionSettings;
  try {
    settings = JSON.parse(row.settings_json);
  } catch {
    settings = defaultSettings();
  }
  return {
    id: row.id,
    title: row.title,
    isActive: row.is_active === 1,
    status: row.status as SessionStatus,
    targetQuestionCount: row.target_question_count,
    settings,
    currentQuestionIndex: row.current_question_index,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    participantCount: row.participant_count,
    questionCount: row.question_count,
    includedQuestionCount: row.included_question_count,
  };
}

function mapParticipant(row: ParticipantRow): Participant {
  return {
    id: row.id,
    sessionId: row.session_id,
    studentNumber: row.student_number,
    studentName: row.student_name,
    totalScore: row.total_score,
    currentStreak: row.current_streak,
    isConnected: row.is_connected === 1,
    joinedAt: row.joined_at,
    submittedQuestionCount: row.submitted_question_count,
  };
}

function mapQuestion(row: QuestionRow): Question {
  return {
    id: row.id,
    sessionId: row.session_id,
    authorParticipantId: row.author_participant_id,
    authorName: row.author_name,
    authorStudentNumber: row.author_student_number,
    type: row.type as QuestionType,
    prompt: row.prompt,
    payload: JSON.parse(row.payload_json) as QuestionPayload,
    isIncluded: row.is_included === 1,
    orderIndex: row.order_index,
    timeLimitSec: row.time_limit_sec ?? null,
    createdAt: row.created_at,
  };
}

export const repository = {
  // ---- SESSIONS ----
  listSessions(query?: { search?: string; activeOnly?: boolean }): Session[] {
    const db = getDb();
    const conditions: string[] = [];
    const params: string[] = [];

    if (query?.search && query.search.trim()) {
      conditions.push('s.title LIKE ?');
      params.push(`%${query.search.trim()}%`);
    }
    if (query?.activeOnly) {
      conditions.push('s.is_active = 1');
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT s.*,
          (SELECT COUNT(*) FROM participants p WHERE p.session_id = s.id) AS participant_count,
          (SELECT COUNT(*) FROM questions q WHERE q.session_id = s.id) AS question_count,
          (SELECT COUNT(*) FROM questions q WHERE q.session_id = s.id AND q.is_included = 1) AS included_question_count
         FROM sessions s
         ${where}
         ORDER BY s.created_at DESC`
      )
      .all(...params) as unknown as SessionRow[];

    return rows.map(mapSession);
  },

  getSession(id: string): Session | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT s.*,
          (SELECT COUNT(*) FROM participants p WHERE p.session_id = s.id) AS participant_count,
          (SELECT COUNT(*) FROM questions q WHERE q.session_id = s.id) AS question_count,
          (SELECT COUNT(*) FROM questions q WHERE q.session_id = s.id AND q.is_included = 1) AS included_question_count
         FROM sessions s
         WHERE s.id = ?`
      )
      .get(id) as SessionRow | undefined;
    return row ? mapSession(row) : null;
  },

  createSession(input: {
    title: string;
    targetQuestionCount: number;
    isActive: boolean;
    settings?: SessionSettings;
  }): Session {
    const db = getDb();
    const id = generateId('s_');
    const now = nowIso();
    const settings = input.settings ?? defaultSettings();
    db.prepare(
      `INSERT INTO sessions (id, title, is_active, status, target_question_count, settings_json, current_question_index, created_at, updated_at)
       VALUES (?, ?, ?, 'AUTHORING', ?, ?, -1, ?, ?)`
    ).run(
      id,
      input.title,
      input.isActive ? 1 : 0,
      input.targetQuestionCount,
      JSON.stringify(settings),
      now,
      now
    );
    return this.getSession(id)!;
  },

  updateSession(
    id: string,
    patch: Partial<{
      title: string;
      isActive: boolean;
      status: SessionStatus;
      targetQuestionCount: number;
      settings: SessionSettings;
      currentQuestionIndex: number;
    }>
  ): Session | null {
    const db = getDb();
    const existing = this.getSession(id);
    if (!existing) return null;

    const now = nowIso();
    db.prepare(
      `UPDATE sessions
       SET title = ?, is_active = ?, status = ?, target_question_count = ?, settings_json = ?, current_question_index = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      patch.title ?? existing.title,
      (patch.isActive ?? existing.isActive) ? 1 : 0,
      patch.status ?? existing.status,
      patch.targetQuestionCount ?? existing.targetQuestionCount,
      JSON.stringify(patch.settings ?? existing.settings),
      patch.currentQuestionIndex ?? existing.currentQuestionIndex,
      now,
      id
    );
    return this.getSession(id);
  },

  deleteSession(id: string): boolean {
    const db = getDb();
    const info = db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return Number(info.changes) > 0;
  },

  duplicateSession(sourceId: string, newTitle?: string): Session | null {
    const db = getDb();
    const source = this.getSession(sourceId);
    if (!source) return null;

    const newSessionId = generateId('s_');
    const now = nowIso();
    const title = newTitle?.trim() || `${source.title} (복사본)`;
    const sourceQuestions = this.listQuestions(sourceId);

    runTransaction(db, () => {
      db.prepare(
        `INSERT INTO sessions (id, title, is_active, status, target_question_count, settings_json, current_question_index, created_at, updated_at)
         VALUES (?, ?, 1, 'AUTHORING', ?, ?, -1, ?, ?)`
      ).run(
        newSessionId,
        title,
        source.targetQuestionCount,
        JSON.stringify(source.settings),
        now,
        now
      );

      const insertQ = db.prepare(
        `INSERT INTO questions (id, session_id, author_participant_id, author_name, author_student_number, type, prompt, payload_json, is_included, order_index, time_limit_sec, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const q of sourceQuestions) {
        insertQ.run(
          generateId('q_'),
          newSessionId,
          q.authorName,
          q.authorStudentNumber,
          q.type,
          q.prompt,
          JSON.stringify(q.payload),
          q.isIncluded ? 1 : 0,
          q.orderIndex,
          q.timeLimitSec,
          now
        );
      }
    });

    return this.getSession(newSessionId);
  },

  // ---- PARTICIPANTS ----
  findOrCreateParticipant(
    sessionId: string,
    studentNumber: string,
    studentName: string
  ): Participant {
    const db = getDb();
    const existing = db
      .prepare(
        `SELECT p.*,
          (SELECT COUNT(*) FROM questions q WHERE q.author_participant_id = p.id) AS submitted_question_count
         FROM participants p
         WHERE p.session_id = ? AND p.student_number = ? AND p.student_name = ?`
      )
      .get(sessionId, studentNumber, studentName) as ParticipantRow | undefined;

    if (existing) {
      return mapParticipant(existing);
    }

    const id = generateId('p_');
    const now = nowIso();
    db.prepare(
      `INSERT INTO participants (id, session_id, student_number, student_name, total_score, current_streak, is_connected, joined_at)
       VALUES (?, ?, ?, ?, 0, 0, 1, ?)`
    ).run(id, sessionId, studentNumber, studentName, now);

    return this.getParticipant(id)!;
  },

  getParticipant(id: string): Participant | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT p.*,
          (SELECT COUNT(*) FROM questions q WHERE q.author_participant_id = p.id) AS submitted_question_count
         FROM participants p
         WHERE p.id = ?`
      )
      .get(id) as ParticipantRow | undefined;
    return row ? mapParticipant(row) : null;
  },

  listParticipants(sessionId: string): Participant[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT p.*,
          (SELECT COUNT(*) FROM questions q WHERE q.author_participant_id = p.id) AS submitted_question_count
         FROM participants p
         WHERE p.session_id = ?
         ORDER BY p.student_number ASC, p.student_name ASC`
      )
      .all(sessionId) as unknown as ParticipantRow[];
    return rows.map(mapParticipant);
  },

  setParticipantConnected(id: string, connected: boolean): void {
    const db = getDb();
    db.prepare('UPDATE participants SET is_connected = ? WHERE id = ?').run(
      connected ? 1 : 0,
      id
    );
  },

  resetParticipantScores(sessionId: string): void {
    const db = getDb();
    runTransaction(db, () => {
      db.prepare('DELETE FROM answers WHERE session_id = ?').run(sessionId);
      db.prepare(
        'UPDATE participants SET total_score = 0, current_streak = 0 WHERE session_id = ?'
      ).run(sessionId);
    });
  },

  // ---- QUESTIONS ----
  listQuestions(sessionId: string, includedOnly = false): Question[] {
    const db = getDb();
    const where = includedOnly
      ? 'WHERE session_id = ? AND is_included = 1'
      : 'WHERE session_id = ?';
    const rows = db
      .prepare(`SELECT * FROM questions ${where} ORDER BY order_index ASC, created_at ASC`)
      .all(sessionId) as unknown as QuestionRow[];
    return rows.map(mapQuestion);
  },

  listQuestionsByAuthor(sessionId: string, participantId: string): Question[] {
    const db = getDb();
    const rows = db
      .prepare(
        'SELECT * FROM questions WHERE session_id = ? AND author_participant_id = ? ORDER BY created_at ASC'
      )
      .all(sessionId, participantId) as unknown as QuestionRow[];
    return rows.map(mapQuestion);
  },

  getQuestion(id: string): Question | null {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM questions WHERE id = ?')
      .get(id) as QuestionRow | undefined;
    return row ? mapQuestion(row) : null;
  },

  createQuestion(input: {
    sessionId: string;
    authorParticipantId: string | null;
    authorName: string;
    authorStudentNumber: string | null;
    type: QuestionType;
    prompt: string;
    payload: QuestionPayload;
  }): Question {
    const db = getDb();
    const id = generateId('q_');
    const now = nowIso();
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(order_index), -1) AS max_idx FROM questions WHERE session_id = ?')
      .get(input.sessionId) as { max_idx: number };

    db.prepare(
      `INSERT INTO questions (id, session_id, author_participant_id, author_name, author_student_number, type, prompt, payload_json, is_included, order_index, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      id,
      input.sessionId,
      input.authorParticipantId,
      input.authorName,
      input.authorStudentNumber,
      input.type,
      input.prompt,
      JSON.stringify(input.payload),
      maxRow.max_idx + 1,
      now
    );

    return this.getQuestion(id)!;
  },

  updateQuestion(
    id: string,
    patch: Partial<{
      type: QuestionType;
      prompt: string;
      payload: QuestionPayload;
      isIncluded: boolean;
      orderIndex: number;
      timeLimitSec: number | null;
    }>
  ): Question | null {
    const db = getDb();
    const existing = this.getQuestion(id);
    if (!existing) return null;

    const nextTimeLimit =
      patch.timeLimitSec !== undefined ? patch.timeLimitSec : existing.timeLimitSec;

    db.prepare(
      `UPDATE questions
       SET type = ?, prompt = ?, payload_json = ?, is_included = ?, order_index = ?, time_limit_sec = ?
       WHERE id = ?`
    ).run(
      patch.type ?? existing.type,
      patch.prompt ?? existing.prompt,
      JSON.stringify(patch.payload ?? existing.payload),
      (patch.isIncluded ?? existing.isIncluded) ? 1 : 0,
      patch.orderIndex ?? existing.orderIndex,
      nextTimeLimit,
      id
    );
    return this.getQuestion(id);
  },

  deleteQuestion(id: string): boolean {
    const db = getDb();
    const info = db.prepare('DELETE FROM questions WHERE id = ?').run(id);
    return Number(info.changes) > 0;
  },

  reorderQuestions(sessionId: string, orderedIds: string[]): Question[] {
    const db = getDb();
    const updateStmt = db.prepare(
      'UPDATE questions SET order_index = ? WHERE id = ? AND session_id = ?'
    );
    runTransaction(db, () => {
      orderedIds.forEach((qid, idx) => {
        updateStmt.run(idx, qid, sessionId);
      });
    });
    return this.listQuestions(sessionId);
  },

  applyRoundRobinShuffle(sessionId: string): Question[] {
    const all = this.listQuestions(sessionId);
    const included = all.filter((q) => q.isIncluded);
    const excluded = all.filter((q) => !q.isIncluded);
    const shuffledIncluded = roundRobinAuthorShuffle(included);
    const orderedIds = [...shuffledIncluded, ...excluded].map((q) => q.id);
    return this.reorderQuestions(sessionId, orderedIds);
  },

  // ---- ANSWERS & LEADERBOARD ----
  hasParticipantAnswered(questionId: string, participantId: string): boolean {
    const db = getDb();
    const row = db
      .prepare('SELECT 1 FROM answers WHERE question_id = ? AND participant_id = ?')
      .get(questionId, participantId);
    return Boolean(row);
  },

  recordAnswer(input: {
    sessionId: string;
    questionId: string;
    participantId: string;
    submitted: SubmittedAnswer;
    isCorrect: boolean;
    scoreEarned: number;
    responseTimeMs: number;
    newStreak: number;
  }): boolean {
    const db = getDb();
    const now = nowIso();
    try {
      runTransaction(db, () => {
        db.prepare(
          `INSERT INTO answers (id, session_id, question_id, participant_id, submitted_json, is_correct, score_earned, response_time_ms, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          generateId('a_'),
          input.sessionId,
          input.questionId,
          input.participantId,
          JSON.stringify(input.submitted),
          input.isCorrect ? 1 : 0,
          input.scoreEarned,
          input.responseTimeMs,
          now
        );

        db.prepare(
          `UPDATE participants
           SET total_score = total_score + ?, current_streak = ?
           WHERE id = ?`
        ).run(input.scoreEarned, input.newStreak, input.participantId);
      });
      return true;
    } catch {
      // Unique constraint violation (duplicate submission)
      return false;
    }
  },

  resetMissingStreaks(sessionId: string, questionId: string): void {
    const db = getDb();
    db.prepare(
      `UPDATE participants
       SET current_streak = 0
       WHERE session_id = ?
         AND id NOT IN (SELECT participant_id FROM answers WHERE question_id = ?)`
    ).run(sessionId, questionId);
  },

  getAnswersForQuestion(questionId: string): Array<AnswerRow & { student_name: string }> {
    const db = getDb();
    return db
      .prepare(
        `SELECT a.*, p.student_name
         FROM answers a
         JOIN participants p ON p.id = a.participant_id
         WHERE a.question_id = ?
         ORDER BY a.score_earned DESC, a.response_time_ms ASC`
      )
      .all(questionId) as unknown as Array<AnswerRow & { student_name: string }>;
  },

  getLeaderboard(sessionId: string): LeaderboardEntry[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT
           p.id AS participant_id,
           p.student_number,
           p.student_name,
           p.total_score,
           p.current_streak,
           COALESCE(SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END), 0) AS correct_count,
           COUNT(a.id) AS total_answered,
           COALESCE(AVG(a.response_time_ms), 0) AS avg_response_time_ms
         FROM participants p
         LEFT JOIN answers a ON a.participant_id = p.id
         WHERE p.session_id = ?
         GROUP BY p.id
         ORDER BY p.total_score DESC, correct_count DESC, avg_response_time_ms ASC, p.student_number ASC`
      )
      .all(sessionId) as Array<{
      participant_id: string;
      student_number: string;
      student_name: string;
      total_score: number;
      current_streak: number;
      correct_count: number;
      total_answered: number;
      avg_response_time_ms: number;
    }>;

    return rows.map((r, idx) => ({
      rank: idx + 1,
      participantId: r.participant_id,
      studentNumber: r.student_number,
      studentName: r.student_name,
      totalScore: r.total_score,
      currentStreak: r.current_streak,
      correctCount: r.correct_count,
      totalAnswered: r.total_answered,
      avgResponseTimeMs: Math.round(r.avg_response_time_ms),
    }));
  },

  getSessionReport(sessionId: string): SessionReport | null {
    const session = this.getSession(sessionId);
    if (!session) return null;

    const leaderboard = this.getLeaderboard(sessionId);
    const questions = this.listQuestions(sessionId);
    const db = getDb();

    const statsRows = db
      .prepare(
        `SELECT
           question_id,
           COUNT(*) AS answered_count,
           SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_count
         FROM answers
         WHERE session_id = ?
         GROUP BY question_id`
      )
      .all(sessionId) as Array<{
      question_id: string;
      answered_count: number;
      correct_count: number;
    }>;

    const statsMap = new Map(statsRows.map((r) => [r.question_id, r]));

    return {
      session,
      leaderboard,
      questions: questions.map((q) => {
        const st = statsMap.get(q.id);
        const answeredCount = st?.answered_count ?? 0;
        const correctCount = st?.correct_count ?? 0;
        const accuracyPercent =
          answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
        return {
          id: q.id,
          orderIndex: q.orderIndex,
          type: q.type,
          prompt: q.prompt,
          authorName: q.authorName,
          authorStudentNumber: q.authorStudentNumber,
          isIncluded: q.isIncluded,
          payload: q.payload,
          answeredCount,
          correctCount,
          accuracyPercent,
        };
      }),
    };
  },
};
