import type { Server, Socket } from 'socket.io';
import {
  calculateScore,
  createQuestionSchema,
  gradeAnswer,
  submittedAnswerSchema,
  type ActiveQuestionView,
  type MultipleChoicePayload,
  type OxPayload,
  type PersonalAnswerFeedback,
  type Question,
  type QuestionResultSummary,
  type SessionStateSync,
  type SubmittedAnswer,
} from '@quizneo/shared';
import { repository } from '../db/repository.js';
import { ADMIN_COOKIE_NAME, verifyAdminToken } from '../middleware/auth.js';
import { sanitizeQuestionPayload } from '../utils/sanitize.js';

interface LiveSessionRuntime {
  activeQuestion: ActiveQuestionView | null;
  currentQuestion: Question | null;
  questionResult: QuestionResultSummary | null;
  timer: NodeJS.Timeout | null;
  submittedParticipantIds: Set<string>;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export class QuizSocketManager {
  private io: Server;
  private runtimes = new Map<string, LiveSessionRuntime>();
  private socketParticipants = new Map<string, { sessionId: string; participantId: string }>();

  constructor(io: Server) {
    this.io = io;
    this.bindEvents();
  }

  private getRuntime(sessionId: string): LiveSessionRuntime {
    let rt = this.runtimes.get(sessionId);
    if (!rt) {
      rt = {
        activeQuestion: null,
        currentQuestion: null,
        questionResult: null,
        timer: null,
        submittedParticipantIds: new Set(),
      };
      this.runtimes.set(sessionId, rt);
    }
    return rt;
  }

  private clearTimer(sessionId: string): void {
    const rt = this.runtimes.get(sessionId);
    if (rt?.timer) {
      clearTimeout(rt.timer);
      rt.timer = null;
    }
  }

  public cleanupSession(sessionId: string): void {
    this.clearTimer(sessionId);
    this.runtimes.delete(sessionId);
  }

  public notifyAdminUpdate(sessionId: string): void {
    const session = repository.getSession(sessionId);
    if (!session) return;
    const participants = repository.listParticipants(sessionId);
    const questions = repository.listQuestions(sessionId);
    this.io.to(`admin:${sessionId}`).emit('admin:authoring_update', {
      session,
      participants,
      questions,
    });
  }

  public syncSessionToAll(sessionId: string): void {
    this.broadcastStateSync(sessionId);
    this.notifyAdminUpdate(sessionId);
  }

  private isAdminSocket(socket: Socket): boolean {
    const cookies = parseCookies(socket.handshake.headers.cookie);
    return verifyAdminToken(cookies[ADMIN_COOKIE_NAME]);
  }

  private getSubmissionCount(sessionId: string): { submitted: number; total: number } {
    const rt = this.getRuntime(sessionId);
    const participants = repository.listParticipants(sessionId);
    const connectedCount = participants.filter((p) => p.isConnected).length;
    const total = Math.max(connectedCount, rt.submittedParticipantIds.size, participants.length > 0 ? 1 : 0);
    return {
      submitted: rt.submittedParticipantIds.size,
      total: participants.length === 0 ? 0 : total,
    };
  }

  private buildStateSync(sessionId: string, participantId?: string): SessionStateSync | null {
    const session = repository.getSession(sessionId);
    if (!session) return null;
    const rt = this.getRuntime(sessionId);
    const leaderboard = repository.getLeaderboard(sessionId);

    const sync: SessionStateSync = {
      session,
      activeQuestion: session.status === 'QUESTION_ACTIVE' ? rt.activeQuestion : null,
      questionResult: session.status === 'QUESTION_RESULT' ? rt.questionResult : null,
      leaderboard:
        session.status === 'LEADERBOARD' || session.status === 'FINISHED'
          ? leaderboard
          : undefined,
      submissionCount:
        session.status === 'QUESTION_ACTIVE' ? this.getSubmissionCount(sessionId) : undefined,
    };

    if (participantId) {
      const participant = repository.getParticipant(participantId);
      if (participant) {
        sync.participant = participant;
        sync.myQuestions = repository.listQuestionsByAuthor(sessionId, participantId);
        if (rt.activeQuestion && session.status === 'QUESTION_ACTIVE') {
          sync.hasSubmittedCurrent =
            rt.submittedParticipantIds.has(participantId) ||
            repository.hasParticipantAnswered(rt.activeQuestion.id, participantId);
        }
        if (rt.questionResult && session.status === 'QUESTION_RESULT') {
          sync.personalFeedback = this.buildPersonalFeedback(
            sessionId,
            rt.questionResult.questionId,
            participantId,
            leaderboard
          );
        }
      }
    }

    return sync;
  }

  private buildPersonalFeedback(
    sessionId: string,
    questionId: string,
    participantId: string,
    leaderboard = repository.getLeaderboard(sessionId)
  ): PersonalAnswerFeedback | null {
    const participant = repository.getParticipant(participantId);
    if (!participant) return null;
    const answers = repository.getAnswersForQuestion(questionId);
    const myAns = answers.find((a) => a.participant_id === participantId);
    const rankEntry = leaderboard.find((e) => e.participantId === participantId);
    return {
      questionId,
      isCorrect: myAns ? myAns.is_correct === 1 : false,
      scoreEarned: myAns ? myAns.score_earned : 0,
      totalScore: participant.totalScore,
      currentStreak: participant.currentStreak,
      rank: rankEntry?.rank ?? leaderboard.length,
      totalParticipants: leaderboard.length,
    };
  }

  private broadcastStateSync(sessionId: string): void {
    const adminSync = this.buildStateSync(sessionId);
    if (adminSync) {
      this.io.to(`admin:${sessionId}`).emit('session:state_sync', adminSync);
    }
    const participants = repository.listParticipants(sessionId);
    for (const p of participants) {
      const pSync = this.buildStateSync(sessionId, p.id);
      if (pSync) {
        this.io.to(`participant:${p.id}`).emit('session:state_sync', pSync);
      }
    }
  }

  private closeCurrentQuestion(sessionId: string): void {
    const session = repository.getSession(sessionId);
    const rt = this.getRuntime(sessionId);
    if (!session || session.status !== 'QUESTION_ACTIVE' || !rt.currentQuestion || !rt.activeQuestion) {
      return;
    }

    this.clearTimer(sessionId);

    const question = rt.currentQuestion;
    repository.resetMissingStreaks(sessionId, question.id);

    const answers = repository.getAnswersForQuestion(question.id);
    const participants = repository.listParticipants(sessionId);
    const leaderboard = repository.getLeaderboard(sessionId);

    let choiceDistribution: number[] | undefined;
    if (question.type === 'MULTIPLE_CHOICE') {
      choiceDistribution = [0, 0, 0, 0];
      for (const a of answers) {
        try {
          const parsed = JSON.parse(a.submitted_json) as Extract<
            SubmittedAnswer,
            { type: 'MULTIPLE_CHOICE' }
          >;
          if (parsed.selectedIndex >= 0 && parsed.selectedIndex < 4) {
            choiceDistribution[parsed.selectedIndex]++;
          }
        } catch {
          // ignore malformed
        }
      }
    } else if (question.type === 'OX') {
      choiceDistribution = [0, 0]; // [O, X]
      for (const a of answers) {
        try {
          const parsed = JSON.parse(a.submitted_json) as Extract<SubmittedAnswer, { type: 'OX' }>;
          if (parsed.selected === 'O') choiceDistribution[0]++;
          else if (parsed.selected === 'X') choiceDistribution[1]++;
        } catch {
          // ignore
        }
      }
    }

    const correctCount = answers.filter((a) => a.is_correct === 1).length;
    const topScorersThisRound = answers
      .filter((a) => a.is_correct === 1)
      .slice(0, 5)
      .map((a) => ({
        participantId: a.participant_id,
        studentName: a.student_name,
        scoreEarned: a.score_earned,
        responseTimeMs: a.response_time_ms,
      }));

    const summary: QuestionResultSummary = {
      questionId: question.id,
      index: rt.activeQuestion.index,
      totalQuestions: rt.activeQuestion.totalQuestions,
      type: question.type,
      prompt: question.prompt,
      authorName: question.authorName,
      payload: question.payload as MultipleChoicePayload | OxPayload | Question['payload'],
      totalParticipants: participants.length,
      submittedCount: answers.length,
      correctCount,
      choiceDistribution,
      topScorersThisRound,
    };

    rt.questionResult = summary;
    rt.activeQuestion = null;
    rt.currentQuestion = null;

    repository.updateSession(sessionId, { status: 'QUESTION_RESULT' });
    this.broadcastStateSync(sessionId);
  }

  private finishChallenge(sessionId: string): void {
    this.clearTimer(sessionId);
    this.runtimes.delete(sessionId);
    repository.updateSession(sessionId, { status: 'FINISHED' });
    this.broadcastStateSync(sessionId);
    this.notifyAdminUpdate(sessionId);
  }

  private bindEvents(): void {
    this.io.on('connection', (socket) => {
      // ---- STUDENT JOIN ----
      socket.on(
        'student:join',
        (
          payload: { sessionId: string; participantId: string },
          cb?: (res: { ok: boolean; error?: string; state?: SessionStateSync }) => void
        ) => {
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }
          const participant = repository.getParticipant(payload?.participantId);
          if (!participant || participant.sessionId !== session.id) {
            cb?.({ ok: false, error: '참여자 정보를 찾을 수 없습니다.' });
            return;
          }

          socket.join(`session:${session.id}`);
          socket.join(`participant:${participant.id}`);
          this.socketParticipants.set(socket.id, {
            sessionId: session.id,
            participantId: participant.id,
          });
          repository.setParticipantConnected(participant.id, true);

          const sync = this.buildStateSync(session.id, participant.id);
          this.notifyAdminUpdate(session.id);

          if (session.status === 'QUESTION_ACTIVE') {
            this.io
              .to(`session:${session.id}`)
              .emit('challenge:submission_count', this.getSubmissionCount(session.id));
          }

          cb?.({ ok: true, state: sync ?? undefined });
        }
      );

      // ---- STUDENT SUBMIT QUESTION ----
      socket.on(
        'student:submit_question',
        (
          payload: { sessionId: string; participantId: string; question: unknown },
          cb?: (res: { ok: boolean; error?: string; question?: Question; myQuestions?: Question[] }) => void
        ) => {
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }
          if (session.status !== 'AUTHORING') {
            cb?.({ ok: false, error: '이미 문항 출제가 마감되었습니다.' });
            return;
          }
          const participant = repository.getParticipant(payload?.participantId);
          if (!participant || participant.sessionId !== session.id) {
            cb?.({ ok: false, error: '참여자 정보를 찾을 수 없습니다.' });
            return;
          }

          const existing = repository.listQuestionsByAuthor(session.id, participant.id);
          if (existing.length >= session.targetQuestionCount) {
            cb?.({ ok: false, error: '목표 문항 개수를 모두 제출했습니다.' });
            return;
          }

          const parsed = createQuestionSchema.safeParse(payload.question);
          if (!parsed.success) {
            cb?.({
              ok: false,
              error: parsed.error.issues[0]?.message || '문항 형식이 올바르지 않습니다.',
            });
            return;
          }

          if (!session.settings.allowedTypes.includes(parsed.data.type)) {
            cb?.({ ok: false, error: '이 세션에서는 허용되지 않은 문항 유형입니다.' });
            return;
          }

          const created = repository.createQuestion({
            sessionId: session.id,
            authorParticipantId: participant.id,
            authorName: participant.studentName,
            authorStudentNumber: participant.studentNumber,
            type: parsed.data.type,
            prompt: parsed.data.prompt,
            payload: parsed.data.payload,
          });

          const myQuestions = repository.listQuestionsByAuthor(session.id, participant.id);
          this.notifyAdminUpdate(session.id);
          cb?.({ ok: true, question: created, myQuestions });
        }
      );

      // ---- STUDENT SUBMIT ANSWER ----
      socket.on(
        'student:submit_answer',
        (
          payload: {
            sessionId: string;
            participantId: string;
            questionId: string;
            answer: unknown;
          },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const session = repository.getSession(payload?.sessionId);
          const rt = this.getRuntime(payload?.sessionId);
          if (
            !session ||
            session.status !== 'QUESTION_ACTIVE' ||
            !rt.activeQuestion ||
            !rt.currentQuestion ||
            rt.activeQuestion.id !== payload.questionId
          ) {
            cb?.({ ok: false, error: '현재 제출 가능한 문항이 아닙니다.' });
            return;
          }

          const participant = repository.getParticipant(payload.participantId);
          if (!participant || participant.sessionId !== session.id) {
            cb?.({ ok: false, error: '참여자 정보를 찾을 수 없습니다.' });
            return;
          }

          if (
            rt.submittedParticipantIds.has(participant.id) ||
            repository.hasParticipantAnswered(rt.currentQuestion.id, participant.id)
          ) {
            cb?.({ ok: false, error: '이미 답안을 제출했습니다.' });
            return;
          }

          const parsed = submittedAnswerSchema.safeParse(payload.answer);
          if (!parsed.success) {
            cb?.({ ok: false, error: '답안 형식이 올바르지 않습니다.' });
            return;
          }

          const now = Date.now();
          const responseTimeMs = Math.max(
            0,
            Math.min(now - rt.activeQuestion.startedAt, rt.activeQuestion.timeLimitSec * 1000)
          );
          const isCorrect = gradeAnswer(
            rt.currentQuestion.type,
            rt.currentQuestion.payload,
            parsed.data
          );
          const newStreak = isCorrect ? participant.currentStreak + 1 : 0;
          const scoreEarned = calculateScore({
            isCorrect,
            responseTimeMs,
            timeLimitSec: rt.activeQuestion.timeLimitSec,
            newStreak,
          });

          const saved = repository.recordAnswer({
            sessionId: session.id,
            questionId: rt.currentQuestion.id,
            participantId: participant.id,
            submitted: parsed.data,
            isCorrect,
            scoreEarned,
            responseTimeMs,
            newStreak,
          });

          if (!saved) {
            cb?.({ ok: false, error: '이미 답안을 제출했습니다.' });
            return;
          }

          rt.submittedParticipantIds.add(participant.id);
          const subCount = this.getSubmissionCount(session.id);
          this.io.to(`session:${session.id}`).emit('challenge:submission_count', subCount);
          cb?.({ ok: true });

          // Auto-close when all connected participants have submitted
          const connectedParticipants = repository
            .listParticipants(session.id)
            .filter((p) => p.isConnected);
          if (
            connectedParticipants.length > 0 &&
            connectedParticipants.every((p) => rt.submittedParticipantIds.has(p.id))
          ) {
            this.clearTimer(session.id);
            rt.timer = setTimeout(() => {
              this.closeCurrentQuestion(session.id);
            }, 400);
          }
        }
      );

      // ---- ADMIN EVENTS ----
      socket.on(
        'admin:join_session',
        (
          payload: { sessionId: string },
          cb?: (res: { ok: boolean; error?: string; state?: SessionStateSync }) => void
        ) => {
          if (!this.isAdminSocket(socket)) {
            cb?.({ ok: false, error: '관리자 권한이 필요합니다.' });
            return;
          }
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }
          socket.join(`session:${session.id}`);
          socket.join(`admin:${session.id}`);
          const sync = this.buildStateSync(session.id);
          cb?.({ ok: true, state: sync ?? undefined });
        }
      );

      socket.on(
        'admin:start_challenge',
        (
          payload: { sessionId: string; applyShuffle?: boolean },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          if (!this.isAdminSocket(socket)) {
            cb?.({ ok: false, error: '관리자 권한이 필요합니다.' });
            return;
          }
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }
          const included = repository.listQuestions(session.id, true);
          if (included.length === 0) {
            cb?.({ ok: false, error: '출제할 활성 문항이 1개 이상 필요합니다.' });
            return;
          }

          this.clearTimer(session.id);
          const rt = this.getRuntime(session.id);
          rt.activeQuestion = null;
          rt.currentQuestion = null;
          rt.questionResult = null;
          rt.submittedParticipantIds.clear();

          if (payload.applyShuffle) {
            repository.applyRoundRobinShuffle(session.id);
          }

          repository.resetParticipantScores(session.id);
          repository.updateSession(session.id, {
            status: 'CHALLENGE_READY',
            currentQuestionIndex: -1,
          });

          this.broadcastStateSync(session.id);
          this.notifyAdminUpdate(session.id);
          cb?.({ ok: true });
        }
      );

      socket.on(
        'admin:next_question',
        (
          payload: { sessionId: string },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          if (!this.isAdminSocket(socket)) {
            cb?.({ ok: false, error: '관리자 권한이 필요합니다.' });
            return;
          }
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }

          const included = repository.listQuestions(session.id, true);
          const nextIndex = session.currentQuestionIndex + 1;
          if (nextIndex >= included.length) {
            this.finishChallenge(session.id);
            cb?.({ ok: true });
            return;
          }

          const nextQuestion = included[nextIndex];
          const timeLimitSec =
            nextQuestion.timeLimitSec ?? session.settings.timeLimits[nextQuestion.type] ?? 25;
          const startedAt = Date.now();
          const endsAt = startedAt + timeLimitSec * 1000;

          this.clearTimer(session.id);
          const rt = this.getRuntime(session.id);
          rt.currentQuestion = nextQuestion;
          rt.questionResult = null;
          rt.submittedParticipantIds.clear();
          rt.activeQuestion = {
            id: nextQuestion.id,
            index: nextIndex,
            totalQuestions: included.length,
            type: nextQuestion.type,
            prompt: nextQuestion.prompt,
            authorName: nextQuestion.authorName,
            payload: sanitizeQuestionPayload(nextQuestion),
            timeLimitSec,
            startedAt,
            endsAt,
          };

          repository.updateSession(session.id, {
            status: 'QUESTION_ACTIVE',
            currentQuestionIndex: nextIndex,
          });

          rt.timer = setTimeout(() => {
            this.closeCurrentQuestion(session.id);
          }, timeLimitSec * 1000 + 250);

          this.broadcastStateSync(session.id);
          cb?.({ ok: true });
        }
      );

      socket.on(
        'admin:close_question',
        (
          payload: { sessionId: string },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          if (!this.isAdminSocket(socket)) {
            cb?.({ ok: false, error: '관리자 권한이 필요합니다.' });
            return;
          }
          this.closeCurrentQuestion(payload?.sessionId);
          cb?.({ ok: true });
        }
      );

      socket.on(
        'admin:show_leaderboard',
        (
          payload: { sessionId: string },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          if (!this.isAdminSocket(socket)) {
            cb?.({ ok: false, error: '관리자 권한이 필요합니다.' });
            return;
          }
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }
          this.clearTimer(session.id);
          repository.updateSession(session.id, { status: 'LEADERBOARD' });
          this.broadcastStateSync(session.id);
          cb?.({ ok: true });
        }
      );

      socket.on(
        'admin:finish_challenge',
        (
          payload: { sessionId: string },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          if (!this.isAdminSocket(socket)) {
            cb?.({ ok: false, error: '관리자 권한이 필요합니다.' });
            return;
          }
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }
          this.finishChallenge(session.id);
          cb?.({ ok: true });
        }
      );

      socket.on(
        'admin:back_to_authoring',
        (
          payload: { sessionId: string },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          if (!this.isAdminSocket(socket)) {
            cb?.({ ok: false, error: '관리자 권한이 필요합니다.' });
            return;
          }
          const session = repository.getSession(payload?.sessionId);
          if (!session) {
            cb?.({ ok: false, error: '세션을 찾을 수 없습니다.' });
            return;
          }
          this.clearTimer(session.id);
          const rt = this.getRuntime(session.id);
          rt.activeQuestion = null;
          rt.currentQuestion = null;
          rt.questionResult = null;
          repository.updateSession(session.id, {
            status: 'AUTHORING',
            currentQuestionIndex: -1,
          });
          this.broadcastStateSync(session.id);
          this.notifyAdminUpdate(session.id);
          cb?.({ ok: true });
        }
      );

      socket.on('disconnect', () => {
        const info = this.socketParticipants.get(socket.id);
        if (info) {
          this.socketParticipants.delete(socket.id);
          // Only mark disconnected if no other socket holds this participant
          const stillConnected = Array.from(this.socketParticipants.values()).some(
            (v) => v.participantId === info.participantId
          );
          if (!stillConnected) {
            repository.setParticipantConnected(info.participantId, false);
            this.notifyAdminUpdate(info.sessionId);
          }
        }
      });
    });
  }
}
