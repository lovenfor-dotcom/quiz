import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { SessionStateSync, SubmittedAnswer } from '@quizneo/shared';
import {
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Sparkles,
  Trophy,
  User,
  XCircle,
} from 'lucide-react';
import { AnswerReveal } from '../components/AnswerReveal';
import { Podium } from '../components/Podium';
import { QuestionBadge } from '../components/QuestionBadge';
import { QuestionForm, type QuestionFormValue } from '../components/QuestionForm';
import { QuestionPlayer } from '../components/QuestionPlayer';
import { getSocket } from '../lib/socket';

export function StudentSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [state, setState] = useState<SessionStateSync | null>(null);
  const [error, setError] = useState('');
  const [submittingQuestion, setSubmittingQuestion] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [submittedLocal, setSubmittedLocal] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);

  const participantId = sessionId
    ? sessionStorage.getItem(`quizneo_participant_${sessionId}`)
    : null;

  useEffect(() => {
    if (!sessionId || !participantId) {
      navigate(sessionId ? `/join/${sessionId}` : '/', { replace: true });
      return;
    }

    const socket = getSocket();

    const joinRoom = () => {
      socket.emit(
        'student:join',
        { sessionId, participantId },
        (res: { ok: boolean; error?: string; state?: SessionStateSync }) => {
          if (!res.ok) {
            setError(res.error || '세션 연결에 실패했습니다.');
            return;
          }
          if (res.state) {
            setState(res.state);
            setSubmittedLocal(Boolean(res.state.hasSubmittedCurrent));
          }
        }
      );
    };

    const handleStateSync = (sync: SessionStateSync) => {
      setState(sync);
      setSubmittedLocal(Boolean(sync.hasSubmittedCurrent));
      setSubmittingAnswer(false);
    };

    const handleSubCount = (count: { submitted: number; total: number }) => {
      setState((prev) => (prev ? { ...prev, submissionCount: count } : prev));
    };

    socket.on('connect', joinRoom);
    socket.on('session:state_sync', handleStateSync);
    socket.on('challenge:submission_count', handleSubCount);

    if (socket.connected) {
      joinRoom();
    }

    return () => {
      socket.off('connect', joinRoom);
      socket.off('session:state_sync', handleStateSync);
      socket.off('challenge:submission_count', handleSubCount);
    };
  }, [sessionId, participantId, navigate]);

  // Live countdown timer for QUESTION_ACTIVE
  useEffect(() => {
    if (state?.session.status !== 'QUESTION_ACTIVE' || !state.activeQuestion) {
      setRemainingSec(0);
      return;
    }
    const endsAt = state.activeQuestion.endsAt;
    const update = () => {
      setRemainingSec(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 200);
    return () => clearInterval(id);
  }, [state?.session.status, state?.activeQuestion]);

  const handleCreateQuestion = (val: QuestionFormValue) => {
    if (!sessionId || !participantId) return;
    setSubmittingQuestion(true);
    setError('');
    const socket = getSocket();
    socket.emit(
      'student:submit_question',
      { sessionId, participantId, question: val },
      (res: { ok: boolean; error?: string; myQuestions?: SessionStateSync['myQuestions'] }) => {
        setSubmittingQuestion(false);
        if (!res.ok) {
          setError(res.error || '문항 제출에 실패했습니다.');
          return;
        }
        setState((prev) => (prev ? { ...prev, myQuestions: res.myQuestions } : prev));
        setFormKey((k) => k + 1);
      }
    );
  };

  const handleSubmitAnswer = (answer: SubmittedAnswer) => {
    if (!sessionId || !participantId || !state?.activeQuestion) return;
    setSubmittingAnswer(true);
    const socket = getSocket();
    socket.emit(
      'student:submit_answer',
      {
        sessionId,
        participantId,
        questionId: state.activeQuestion.id,
        answer,
      },
      (res: { ok: boolean; error?: string }) => {
        setSubmittingAnswer(false);
        if (res.ok) {
          setSubmittedLocal(true);
        } else {
          setError(res.error || '답안 제출에 실패했습니다.');
        }
      }
    );
  };

  if (!state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-sky-50 p-6 text-center">
        {error ? (
          <div className="quiz-card max-w-md p-6">
            <p className="font-bold text-rose-600">{error}</p>
            <button onClick={() => navigate('/')} className="btn-primary mt-4">
              메인으로 돌아가기
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
            <p className="font-bold text-slate-600">세션에 연결하고 있습니다...</p>
          </div>
        )}
      </div>
    );
  }

  const { session, participant } = state;
  const myQuestions = state.myQuestions ?? [];
  const targetCount = session.targetQuestionCount;
  const completedAuthoring = myQuestions.length >= targetCount;

  return (
    <div className="min-h-dvh bg-gradient-to-b from-indigo-50 via-sky-50 to-white pb-[max(5rem,env(safe-area-inset-bottom))]">
      {/* Top Student Status Bar */}
      <header className="sticky top-0 z-20 border-b border-indigo-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black text-indigo-950">{session.title}</p>
            {participant && (
              <p className="truncate text-xs font-bold text-slate-500">
                {participant.studentNumber} {participant.studentName}
              </p>
            )}
          </div>
          {participant && session.status !== 'AUTHORING' && (
            <div className="flex shrink-0 items-center gap-2">
              {participant.currentStreak >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-black text-orange-600">
                  <Flame className="h-3.5 w-3.5" />
                  {participant.currentStreak}연속
                </span>
              )}
              <span className="rounded-full bg-indigo-600 px-3.5 py-1 text-sm font-black text-white shadow-sm">
                {participant.totalScore.toLocaleString()}점
              </span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5">
        {error && (
          <div className="mb-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 border border-rose-200">
            {error}
          </div>
        )}

        {/* 1. AUTHORING */}
        {session.status === 'AUTHORING' && (
          <div className="space-y-5">
            {/* Progress card */}
            <div className="quiz-card p-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-black text-indigo-900">1단계 · 문항 만들기</span>
                <span className="text-sm font-black text-indigo-600">
                  {myQuestions.length} / {targetCount} 문항 완료
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, (myQuestions.length / targetCount) * 100)}%` }}
                />
              </div>
            </div>

            {completedAuthoring ? (
              <div className="quiz-card p-8 text-center">
                <CheckCircle2 className="mx-auto mb-3 h-16 w-16 text-emerald-500" />
                <h2 className="text-2xl font-black text-slate-900">문항 출제를 모두 마쳤어요!</h2>
                <p className="mt-2 text-sm font-medium text-slate-500">
                  선생님께서 <strong>퀴즈 챌린지</strong>를 시작할 때까지 잠시만 기다려주세요.
                </p>
              </div>
            ) : (
              <div className="quiz-card p-5 sm:p-6">
                <QuestionForm
                  key={formKey}
                  allowedTypes={session.settings.allowedTypes}
                  submitLabel={`${myQuestions.length + 1}번째 문항 제출하기`}
                  onSubmit={handleCreateQuestion}
                  submitting={submittingQuestion}
                />
              </div>
            )}

            {/* My submitted questions */}
            {myQuestions.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="px-1 text-sm font-black text-slate-600">내가 제출한 문항</h3>
                {myQuestions.map((q, idx) => (
                  <div key={q.id} className="quiz-card p-4">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="text-xs font-black text-indigo-600">#{idx + 1}</span>
                      <QuestionBadge type={q.type} />
                    </div>
                    <p className="font-bold text-slate-800">{q.prompt}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. CHALLENGE_READY */}
        {session.status === 'CHALLENGE_READY' && (
          <div className="quiz-card mt-8 p-10 text-center">
            <Sparkles className="mx-auto mb-4 h-16 w-16 animate-bounce text-indigo-500" />
            <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
              퀴즈 챌린지가 곧 시작됩니다!
            </h2>
            <p className="mt-2 text-base font-medium text-slate-500">
              빠르고 정확하게 풀수록 높은 점수와 연속 정답 보너스를 얻을 수 있어요.
            </p>
          </div>
        )}

        {/* 3. QUESTION_ACTIVE */}
        {session.status === 'QUESTION_ACTIVE' && state.activeQuestion && (
          <div className="space-y-4">
            {/* Meta + Author + Timer */}
            <div className="quiz-card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-xl bg-indigo-600 px-3 py-1 text-xs font-black text-white">
                    Q{state.activeQuestion.index + 1} / {state.activeQuestion.totalQuestions}
                  </span>
                  <QuestionBadge type={state.activeQuestion.type} />
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-black text-amber-800">
                    <User className="h-3.5 w-3.5" />
                    출제: {state.activeQuestion.authorName}
                  </span>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-1.5 text-lg font-black ${
                    remainingSec <= 5
                      ? 'animate-pulse bg-rose-500 text-white'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  <Clock className="h-5 w-5" />
                  {remainingSec}초
                </div>
              </div>

              {/* Timer progress bar */}
              <div className="mb-4 h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    remainingSec <= 5 ? 'bg-rose-500' : 'bg-indigo-500'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      (remainingSec / Math.max(1, state.activeQuestion.timeLimitSec)) * 100
                    )}%`,
                  }}
                />
              </div>

              <h2 className="text-xl font-black leading-snug text-slate-900 sm:text-2xl">
                {state.activeQuestion.prompt}
              </h2>
            </div>

            {submittedLocal ? (
              <div className="quiz-card p-10 text-center">
                <CheckCircle2 className="mx-auto mb-3 h-16 w-16 text-emerald-500" />
                <h3 className="text-2xl font-black text-slate-900">답안 제출 완료!</h3>
                <p className="mt-2 text-sm font-bold text-slate-500">
                  다른 친구들이 풀이를 마칠 때까지 잠시 기다려주세요.
                </p>
                {state.submissionCount && (
                  <p className="mt-3 inline-block rounded-full bg-indigo-50 px-4 py-1 text-sm font-black text-indigo-700">
                    제출 현황: {state.submissionCount.submitted} / {state.submissionCount.total}명
                  </p>
                )}
              </div>
            ) : (
              <div className="quiz-card p-5">
                <QuestionPlayer
                  question={state.activeQuestion}
                  disabled={submittingAnswer || remainingSec === 0}
                  onSubmit={handleSubmitAnswer}
                />
              </div>
            )}
          </div>
        )}

        {/* 4. QUESTION_RESULT */}
        {session.status === 'QUESTION_RESULT' && state.questionResult && (
          <div className="space-y-4">
            {state.personalFeedback && (
              <div
                className={`rounded-3xl p-6 text-center text-white shadow-lg ${
                  state.personalFeedback.isCorrect
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    : 'bg-gradient-to-r from-rose-500 to-orange-500'
                }`}
              >
                {state.personalFeedback.isCorrect ? (
                  <CheckCircle2 className="mx-auto mb-2 h-12 w-12" />
                ) : (
                  <XCircle className="mx-auto mb-2 h-12 w-12" />
                )}
                <h2 className="text-3xl font-black">
                  {state.personalFeedback.isCorrect ? '정답입니다!' : '아쉬워요!'}
                </h2>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-sm font-black">
                  <span className="rounded-full bg-white/20 px-4 py-1">
                    +{state.personalFeedback.scoreEarned.toLocaleString()}점
                  </span>
                  <span className="rounded-full bg-white/20 px-4 py-1">
                    현재 {state.personalFeedback.rank}위 / {state.personalFeedback.totalParticipants}명
                  </span>
                  {state.personalFeedback.currentStreak >= 2 && (
                    <span className="rounded-full bg-amber-400 px-3.5 py-1 text-amber-950">
                      🔥 {state.personalFeedback.currentStreak}연속 정답!
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="quiz-card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QuestionBadge type={state.questionResult.type} />
                  <span className="text-xs font-black text-amber-700">
                    출제: {state.questionResult.authorName}
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-500">
                  정답자 {state.questionResult.correctCount} / {state.questionResult.submittedCount}명
                </span>
              </div>
              <p className="mb-4 text-lg font-black text-slate-900">{state.questionResult.prompt}</p>
              <AnswerReveal
                type={state.questionResult.type}
                payload={state.questionResult.payload}
                distribution={state.questionResult.choiceDistribution}
              />
            </div>
          </div>
        )}

        {/* 5. LEADERBOARD */}
        {session.status === 'LEADERBOARD' && state.leaderboard && (
          <div className="quiz-card p-6">
            <div className="mb-5 text-center">
              <Trophy className="mx-auto mb-2 h-10 w-10 text-amber-500" />
              <h2 className="text-2xl font-black text-slate-900">중간 순위</h2>
            </div>
            <div className="space-y-2">
              {state.leaderboard.slice(0, 10).map((e) => {
                const isMe = e.participantId === participant?.id;
                return (
                  <div
                    key={e.participantId}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3 ${
                      isMe
                        ? 'border-2 border-indigo-500 bg-indigo-50'
                        : 'border border-slate-100 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl text-sm font-black ${
                          e.rank === 1
                            ? 'bg-amber-400 text-amber-950'
                            : e.rank === 2
                              ? 'bg-slate-300 text-slate-800'
                              : e.rank === 3
                                ? 'bg-orange-300 text-orange-950'
                                : 'bg-white text-slate-600'
                        }`}
                      >
                        {e.rank}
                      </span>
                      <div>
                        <div className="font-black text-slate-900">
                          {e.studentName} {isMe && <span className="text-xs text-indigo-600">(나)</span>}
                        </div>
                        <div className="text-xs font-medium text-slate-400">{e.studentNumber}</div>
                      </div>
                    </div>
                    <span className="text-lg font-black text-indigo-700">
                      {e.totalScore.toLocaleString()}점
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. FINISHED */}
        {session.status === 'FINISHED' && state.leaderboard && (
          <div className="space-y-4">
            <div className="text-center">
              <h2 className="text-3xl font-black text-indigo-950">🎉 최종 순위 발표 🎉</h2>
              <p className="mt-1 text-sm font-bold text-slate-500">모두 수고 많았습니다!</p>
            </div>
            <Podium
              entries={state.leaderboard}
              highlightParticipantId={participant?.id}
            />
          </div>
        )}
      </main>
    </div>
  );
}
