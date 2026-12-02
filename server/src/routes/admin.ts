import { Router } from 'express';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import {
  QUESTION_TYPE_LABELS,
  createQuestionSchema,
  createSessionSchema,
  updateSessionSchema,
  type InitialShortPayload,
  type MatchingPayload,
  type MultipleChoicePayload,
  type OrderingPayload,
  type OxPayload,
  type QuestionPayload,
  type QuestionType,
} from '@quizneo/shared';
import { repository } from '../db/repository.js';
import { requireAdmin } from '../middleware/auth.js';
import type { QuizSocketManager } from '../socket/manager.js';

function sanitizeSpreadsheetCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function formatAnswerText(type: QuestionType, payload: QuestionPayload): string {
  switch (type) {
    case 'MULTIPLE_CHOICE': {
      const p = payload as MultipleChoicePayload;
      return `${p.correctIndex + 1}번: ${p.choices[p.correctIndex]}`;
    }
    case 'OX': {
      const p = payload as OxPayload;
      return p.correctAnswer;
    }
    case 'INITIAL_SHORT': {
      const p = payload as InitialShortPayload;
      return `${p.answer} (초성: ${p.initialHint})`;
    }
    case 'MATCHING': {
      const p = payload as MatchingPayload;
      return p.pairs.map((pair) => `${pair.left} ↔ ${pair.right}`).join(' / ');
    }
    case 'ORDERING': {
      const p = payload as OrderingPayload;
      return p.items.map((item, i) => `${i + 1}. ${item}`).join(' → ');
    }
  }
}

export function createAdminRouter(socketManager: QuizSocketManager): Router {
  const router = Router();
  router.use(requireAdmin);

  // ---- SESSIONS ----
  router.get('/sessions', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const activeOnly = req.query.activeOnly === 'true';
    const sessions = repository.listSessions({ search, activeOnly });
    res.json({ sessions });
  });

  router.post('/sessions', (req, res) => {
    const parsed = createSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '입력값을 확인해주세요.' });
      return;
    }
    const session = repository.createSession(parsed.data);
    res.status(201).json({ session });
  });

  router.get('/sessions/:id', (req, res) => {
    const session = repository.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    const participants = repository.listParticipants(session.id);
    const questions = repository.listQuestions(session.id);
    res.json({ session, participants, questions });
  });

  router.patch('/sessions/:id', (req, res) => {
    const parsed = updateSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '입력값을 확인해주세요.' });
      return;
    }
    const updated = repository.updateSession(req.params.id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    socketManager.syncSessionToAll(updated.id);
    res.json({ session: updated });
  });

  router.delete('/sessions/:id', (req, res) => {
    socketManager.cleanupSession(req.params.id);
    const ok = repository.deleteSession(req.params.id);
    if (!ok) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/sessions/:id/duplicate', (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
    const duplicated = repository.duplicateSession(req.params.id, title);
    if (!duplicated) {
      res.status(404).json({ error: '원본 세션을 찾을 수 없습니다.' });
      return;
    }
    res.status(201).json({ session: duplicated });
  });

  // ---- QUESTIONS REVIEW / REORDER ----
  router.get('/sessions/:id/questions', (req, res) => {
    const session = repository.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    res.json({ questions: repository.listQuestions(session.id) });
  });

  router.post('/sessions/:id/questions', (req, res) => {
    const session = repository.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    const parsed = createQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '문항 형식을 확인해주세요.' });
      return;
    }
    const question = repository.createQuestion({
      sessionId: session.id,
      authorParticipantId: null,
      authorName: '선생님',
      authorStudentNumber: null,
      type: parsed.data.type,
      prompt: parsed.data.prompt,
      payload: parsed.data.payload,
    });
    socketManager.notifyAdminUpdate(session.id);
    res.status(201).json({ question });
  });

  router.patch('/questions/:questionId', (req, res) => {
    const existing = repository.getQuestion(req.params.questionId);
    if (!existing) {
      res.status(404).json({ error: '문항을 찾을 수 없습니다.' });
      return;
    }

    const patch: {
      type?: QuestionType;
      prompt?: string;
      payload?: QuestionPayload;
      isIncluded?: boolean;
      timeLimitSec?: number | null;
    } = {};

    if (typeof req.body?.isIncluded === 'boolean') {
      patch.isIncluded = req.body.isIncluded;
    }

    if (req.body?.timeLimitSec === null) {
      patch.timeLimitSec = null;
    } else if (typeof req.body?.timeLimitSec === 'number') {
      const clamped = Math.round(req.body.timeLimitSec);
      if (clamped < 5 || clamped > 180) {
        res.status(400).json({ error: '제한시간은 5초~180초 사이로 입력해주세요.' });
        return;
      }
      patch.timeLimitSec = clamped;
    }

    if (req.body?.type || req.body?.prompt || req.body?.payload) {
      const candidate = {
        type: req.body.type ?? existing.type,
        prompt: req.body.prompt ?? existing.prompt,
        payload: req.body.payload ?? existing.payload,
      };
      const parsed = createQuestionSchema.safeParse(candidate);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || '문항 내용을 확인해주세요.' });
        return;
      }
      patch.type = parsed.data.type;
      patch.prompt = parsed.data.prompt;
      patch.payload = parsed.data.payload;
    }

    const updated = repository.updateQuestion(existing.id, patch);
    socketManager.notifyAdminUpdate(existing.sessionId);
    res.json({ question: updated });
  });

  router.delete('/questions/:questionId', (req, res) => {
    const existing = repository.getQuestion(req.params.questionId);
    if (!existing) {
      res.status(404).json({ error: '문항을 찾을 수 없습니다.' });
      return;
    }
    repository.deleteQuestion(existing.id);
    socketManager.notifyAdminUpdate(existing.sessionId);
    res.json({ ok: true });
  });

  router.put('/sessions/:id/questions/order', (req, res) => {
    const session = repository.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    const parsed = z
      .object({
        mode: z.enum(['manual', 'round_robin']),
        orderedIds: z.array(z.string()).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: '정렬 요청이 올바르지 않습니다.' });
      return;
    }

    const questions =
      parsed.data.mode === 'round_robin'
        ? repository.applyRoundRobinShuffle(session.id)
        : repository.reorderQuestions(session.id, parsed.data.orderedIds ?? []);

    socketManager.notifyAdminUpdate(session.id);
    res.json({ questions });
  });

  // ---- REPORT & EXPORT ----
  router.get('/sessions/:id/report', (req, res) => {
    const report = repository.getSessionReport(req.params.id);
    if (!report) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    res.json({ report });
  });

  router.get('/sessions/:id/export', (req, res) => {
    const report = repository.getSessionReport(req.params.id);
    if (!report) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const safeTitle = report.session.title.replace(/[\\/:*?"<>|]/g, '_');

    const leaderboardRows = report.leaderboard.map((e) => ({
      순위: e.rank,
      학번: sanitizeSpreadsheetCell(e.studentNumber),
      성명: sanitizeSpreadsheetCell(e.studentName),
      총점: e.totalScore,
      정답수: e.correctCount,
      응답수: e.totalAnswered,
      '정답률(%)': e.totalAnswered > 0 ? Math.round((e.correctCount / e.totalAnswered) * 100) : 0,
      '평균응답시간(초)': Number((e.avgResponseTimeMs / 1000).toFixed(2)),
    }));

    const questionRows = report.questions.map((q, idx) => ({
      번호: idx + 1,
      포함여부: q.isIncluded ? '포함' : '제외',
      출제자학번: sanitizeSpreadsheetCell(q.authorStudentNumber ?? '-'),
      출제자: sanitizeSpreadsheetCell(q.authorName),
      유형: QUESTION_TYPE_LABELS[q.type],
      문제: sanitizeSpreadsheetCell(q.prompt),
      정답: sanitizeSpreadsheetCell(formatAnswerText(q.type, q.payload)),
      응답수: q.answeredCount,
      정답수: q.correctCount,
      '정답률(%)': q.accuracyPercent,
    }));

    if (format === 'csv') {
      const ws = XLSX.utils.json_to_sheet(leaderboardRows);
      const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(`${safeTitle}_결과.csv`)}`
      );
      res.send(csv);
      return;
    }

    const wb = XLSX.utils.book_new();
    const wsRank = XLSX.utils.json_to_sheet(
      leaderboardRows.length > 0 ? leaderboardRows : [{ 안내: '참여자 기록이 없습니다.' }]
    );
    const wsQuestions = XLSX.utils.json_to_sheet(
      questionRows.length > 0 ? questionRows : [{ 안내: '출제된 문항이 없습니다.' }]
    );
    XLSX.utils.book_append_sheet(wb, wsRank, '최종 순위표');
    XLSX.utils.book_append_sheet(wb, wsQuestions, '출제 문항 목록');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(`${safeTitle}_리포트.xlsx`)}`
    );
    res.send(buffer);
  });

  return router;
}
