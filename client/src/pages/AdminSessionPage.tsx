import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  type Participant,
  type Question,
  type QuestionType,
  type SanitizedInitialShortPayload,
  type SanitizedMatchingPayload,
  type SanitizedMultipleChoicePayload,
  type SanitizedOrderingPayload,
  type Session,
  type SessionReport,
  type SessionStateSync,
} from '@quizneo/shared';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Flag,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Settings,
  Shuffle,
  SkipForward,
  Trash2,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnswerReveal } from '../components/AnswerReveal';
import { Podium } from '../components/Podium';
import { QrModal } from '../components/QrModal';
import { QuestionBadge } from '../components/QuestionBadge';
import { QuestionForm, type QuestionFormValue } from '../components/QuestionForm';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { soundEngine } from '../lib/sound';

const MC_PREVIEW_COLORS = [
  'bg-rose-500 text-white',
  'bg-sky-500 text-white',
  'bg-amber-500 text-white',
  'bg-emerald-500 text-white',
];

export function AdminSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<Session | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [liveState, setLiveState] = useState<SessionStateSync | null>(null);
  const [report, setReport] = useState<SessionReport | null>(null);

  const [authoringTab, setAuthoringTab] = useState<'students' | 'questions' | 'report'>('students');
  const [hideAnswers, setHideAnswers] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showQr, setShowQr] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [editingTimeId, setEditingTimeId] = useState<string | null>(null);
  const [editingTimeVal, setEditingTimeVal] = useState<number>(25);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [error, setError] = useState('');

  const prevStatusRef = useRef<string | null>(null);
  const lastTickSecRef = useRef<number>(-1);

  const loadInitial = useCallback(async () => {
    if (!sessionId) return;
    try {
      const auth = await api.checkAdminAuth();
      if (!auth.authenticated) {
        navigate('/admin', { replace: true });
        return;
      }
      const res = await api.getAdminSession(sessionId);
      setSession(res.session);
      setParticipants(res.participants);
      setQuestions(res.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : '세션을 불러오지 못했습니다.');
    }
  }, [sessionId, navigate]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!sessionId) return;
    const socket = getSocket();

    const joinAdmin = () => {
      socket.emit(
        'admin:join_session',
        { sessionId },
        (res: { ok: boolean; state?: SessionStateSync }) => {
          if (res.ok && res.state) {
            setLiveState(res.state);
            setSession(res.state.session);
          }
        }
      );
    };

    const handleAuthoringUpdate = (data: {
      session: Session;
      participants: Participant[];
      questions: Question[];
    }) => {
      setSession(data.session);
      setParticipants(data.participants);
      setQuestions(data.questions);
    };

    const handleStateSync = (sync: SessionStateSync) => {
      setLiveState(sync);
      setSession(sync.session);
    };

    const handleSubCount = (count: { submitted: number; total: number }) => {
      setLiveState((prev) => (prev ? { ...prev, submissionCount: count } : prev));
    };

    socket.on('connect', joinAdmin);
    socket.on('admin:authoring_update', handleAuthoringUpdate);
    socket.on('session:state_sync', handleStateSync);
    socket.on('challenge:submission_count', handleSubCount);

    if (socket.connected) joinAdmin();

    return () => {
      soundEngine.stopBgm();
      socket.off('connect', joinAdmin);
      socket.off('admin:authoring_update', handleAuthoringUpdate);
      socket.off('session:state_sync', handleStateSync);
      socket.off('challenge:submission_count', handleSubCount);
    };
  }, [sessionId]);

  // Sound effects on status transition
  useEffect(() => {
    const status = session?.status ?? null;
    if (!status || status === prevStatusRef.current) return;
    prevStatusRef.current = status;

    if (status === 'QUESTION_ACTIVE') {
      soundEngine.playQuestionStart();
      soundEngine.startBgm();
    } else {
      soundEngine.stopBgm();
      if (status === 'QUESTION_RESULT') {
        soundEngine.playResultReveal();
      } else if (status === 'FINISHED') {
        soundEngine.playFanfare();
      }
    }
  }, [session?.status]);

  // Countdown timer on presenter screen
  useEffect(() => {
    if (session?.status !== 'QUESTION_ACTIVE' || !liveState?.activeQuestion) {
      setRemainingSec(0);
      lastTickSecRef.current = -1;
      return;
    }
    const endsAt = liveState.activeQuestion.endsAt;
    const update = () => {
      const sec = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemainingSec(sec);
      if (sec <= 5 && sec > 0 && sec !== lastTickSecRef.current) {
        lastTickSecRef.current = sec;
        soundEngine.playTick(true);
      }
    };
    update();
    const id = window.setInterval(update, 200);
    return () => clearInterval(id);
  }, [session?.status, liveState?.activeQuestion]);

  // Load report when entering report tab or finished
  useEffect(() => {
    if (!sessionId) return;
    if (authoringTab === 'report' || session?.status === 'FINISHED') {
      api
        .getSessionReport(sessionId)
        .then((res) => setReport(res.report))
        .catch(() => {});
    }
  }, [sessionId, authoringTab, session?.status]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundEngine.setEnabled(next);
    if (next && session?.status === 'QUESTION_ACTIVE') {
      soundEngine.startBgm();
    }
  };

  const handleToggleActive = async () => {
    if (!session) return;
    const res = await api.updateSession(session.id, { isActive: !session.isActive });
    setSession(res.session);
  };

  const handleToggleInclude = async (q: Question) => {
    await api.updateQuestion(q.id, { isIncluded: !q.isIncluded });
  };

  const handleDeleteQuestion = async (q: Question) => {
    if (!window.confirm('이 문항을 삭제할까요?')) return;
    await api.deleteQuestion(q.id);
  };

  const handleSaveQuestionTime = async (questionId: string, sec: number | null) => {
    await api.updateQuestion(questionId, { timeLimitSec: sec });
    setEditingTimeId(null);
  };

  const handleEditQuestion = async (val: QuestionFormValue) => {
    if (!editingQuestion) return;
    await api.updateQuestion(editingQuestion.id, val);
    setEditingQuestion(null);
  };

  const handleAddQuestion = async (val: QuestionFormValue) => {
    if (!sessionId) return;
    await api.addAdminQuestion(sessionId, val);
    setAddingQuestion(false);
  };

  const handleRoundRobinShuffle = async () => {
    if (!sessionId) return;
    const res = await api.reorderQuestions(sessionId, { mode: 'round_robin' });
    setQuestions(res.questions);
  };

  const handleMoveQuestion = async (idx: number, dir: -1 | 1) => {
    if (!sessionId) return;
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[idx], next[target]] = [next[target], next[idx]];
    setQuestions(next);
    await api.reorderQuestions(sessionId, {
      mode: 'manual',
      orderedIds: next.map((q) => q.id),
    });
  };

  const emitAdminAction = (event: string, extra?: Record<string, unknown>) => {
    if (!sessionId) return;
    setError('');
    getSocket().emit(
      event,
      { sessionId, ...extra },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) {
          setError(res.error);
        }
      }
    );
  };

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="font-bold text-slate-500">{error || '세션 정보를 불러오는 중...'}</p>
      </div>
    );
  }

  const includedQuestions = questions.filter((q) => q.isIncluded);
  const connectedCount = participants.filter((p) => p.isConnected).length;
  const isChallengeMode = session.status !== 'AUTHORING';

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Top Control Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate('/admin/dashboard')}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              title="대시보드로 돌아가기"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black text-slate-900 sm:text-xl">
                {session.title}
              </h1>
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                <span>접속 {connectedCount}/{participants.length}명</span>
                <span>·</span>
                <span>출제 문항 {includedQuestions.length}개 활성</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* ON/OFF toggle */}
            <button
              onClick={handleToggleActive}
              className={`rounded-xl px-3 py-2 text-xs font-black transition cursor-pointer ${
                session.isActive
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              세션 {session.isActive ? 'ON' : 'OFF'}
            </button>

            {/* Hide answers toggle (for screen sharing) */}
            {!isChallengeMode && (
              <button
                onClick={() => setHideAnswers(!hideAnswers)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  hideAnswers
                    ? 'border-amber-400 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
                title="학생들과 화면 공유 시 정답을 가립니다"
              >
                {hideAnswers ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {hideAnswers ? '정답 가림 중' : '정답 표시 중'}
              </button>
            )}

            {/* Sound toggle */}
            <button
              onClick={toggleSound}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                soundOn
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
              title="효과음 및 BGM ON/OFF"
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              사운드 {soundOn ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              title="유형별 제한시간, 목표 문항 수, 허용 유형 설정"
            >
              <Settings className="h-4 w-4 text-indigo-600" />
              세션 설정
            </button>

            <button
              onClick={() => setShowQr(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <QrCode className="h-4 w-4 text-indigo-600" />
              QR 접속
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-6">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600">
            <span>{error}</span>
            <button onClick={() => setError('')} className="cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ==================== AUTHORING MODE ==================== */}
        {!isChallengeMode && (
          <div className="space-y-6">
            {/* Launch Challenge Banner */}
            <div className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-gradient-to-r from-indigo-600 to-sky-500 p-6 text-white shadow-lg sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-indigo-100">
                  1단계 · 문항 출제 모니터링
                </p>
                <h2 className="mt-1 text-2xl font-black">
                  총 {includedQuestions.length}개 문항이 준비되었습니다
                </h2>
                <p className="mt-1 text-sm text-indigo-100">
                  모든 학생이 제출을 마치지 않았더라도 지금 바로 퀴즈 챌린지를 시작할 수 있습니다.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={includedQuestions.length === 0}
                  onClick={() => emitAdminAction('admin:start_challenge', { applyShuffle: true })}
                  className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-base font-black text-indigo-700 shadow-lg transition hover:bg-indigo-50 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-current" />
                  퀴즈 챌린지 시작 (균등 셔플)
                </button>
              </div>
            </div>

            {/* Sub-tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                <button
                  onClick={() => setAuthoringTab('students')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer ${
                    authoringTab === 'students'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  학생 제출 현황 ({participants.length})
                </button>
                <button
                  onClick={() => setAuthoringTab('questions')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer ${
                    authoringTab === 'questions'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Check className="h-4 w-4" />
                  문항 검수·순서 ({includedQuestions.length}/{questions.length})
                </button>
                <button
                  onClick={() => setAuthoringTab('report')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer ${
                    authoringTab === 'report'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <BarChart3 className="h-4 w-4" />
                  결과 리포트
                </button>
              </div>

              {authoringTab === 'questions' && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleRoundRobinShuffle}
                    className="btn-secondary py-2 text-xs"
                    title="모든 학생의 문항이 1개씩 먼저 나오도록 균등 셔플합니다"
                  >
                    <Shuffle className="h-4 w-4 text-indigo-600" />
                    출제자 균등 배분 셔플
                  </button>
                  <button
                    onClick={() => setAddingQuestion(true)}
                    className="btn-primary py-2 text-xs"
                  >
                    <Plus className="h-4 w-4" /> 교사 문항 추가
                  </button>
                </div>
              )}
            </div>

            {/* Tab 1: Students Progress */}
            {authoringTab === 'students' && (
              <div>
                {participants.length === 0 ? (
                  <div className="quiz-card p-12 text-center">
                    <p className="text-lg font-bold text-slate-600">
                      아직 입장한 학생이 없습니다.
                    </p>
                    <p className="mt-1 text-sm text-slate-400">
                      상단의 &lsquo;QR 접속&rsquo; 버튼을 띄워 학생들을 초대하세요.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {participants.map((p) => {
                      const count = p.submittedQuestionCount ?? 0;
                      const done = count >= session.targetQuestionCount;
                      return (
                        <div
                          key={p.id}
                          className={`quiz-card p-4 transition ${
                            done ? 'border-emerald-300 bg-emerald-50/40' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-400">
                              {p.studentNumber}
                            </span>
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${
                                p.isConnected ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                              title={p.isConnected ? '접속 중' : '오프라인'}
                            />
                          </div>
                          <div className="mt-1 text-lg font-black text-slate-900">
                            {p.studentName}
                          </div>
                          <div className="mt-2.5 flex items-center justify-between text-xs font-bold">
                            <span className={done ? 'text-emerald-600' : 'text-indigo-600'}>
                              {done ? '출제 완료!' : '출제 중'}
                            </span>
                            <span>
                              {count} / {session.targetQuestionCount}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200/70">
                            <div
                              className={`h-full rounded-full transition-all ${
                                done ? 'bg-emerald-500' : 'bg-indigo-500'
                              }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  (count / Math.max(1, session.targetQuestionCount)) * 100
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Question Review & Manual Reorder */}
            {authoringTab === 'questions' && (
              <div className="space-y-3">
                {questions.length === 0 ? (
                  <div className="quiz-card p-12 text-center">
                    <p className="text-lg font-bold text-slate-600">제출된 문항이 아직 없습니다.</p>
                  </div>
                ) : (
                  questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className={`quiz-card p-5 transition ${
                        q.isIncluded ? '' : 'opacity-50 bg-slate-50'
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-slate-900 text-xs font-black text-white">
                            {idx + 1}
                          </span>
                          <QuestionBadge type={q.type} />
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            <User className="h-3 w-3" />
                            {q.authorStudentNumber ? `${q.authorStudentNumber} ` : ''}
                            {q.authorName}
                          </span>

                          {/* Per-question time chip */}
                          {editingTimeId === q.id ? (
                            <div className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-indigo-50 px-2 py-0.5">
                              <input
                                type="number"
                                min={5}
                                max={180}
                                value={editingTimeVal}
                                onChange={(e) =>
                                  setEditingTimeVal(
                                    Math.max(5, Math.min(180, Number(e.target.value) || 15))
                                  )
                                }
                                className="w-12 rounded-lg border border-indigo-200 bg-white px-1.5 py-0.5 text-center text-xs font-black text-indigo-900"
                              />
                              <span className="text-xs font-bold text-indigo-700">초</span>
                              <button
                                type="button"
                                onClick={() => handleSaveQuestionTime(q.id, editingTimeVal)}
                                className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-indigo-700 cursor-pointer"
                              >
                                저장
                              </button>
                              {q.timeLimitSec !== null && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveQuestionTime(q.id, null)}
                                  className="rounded-lg bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  기본값
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingTimeId(null)}
                                className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTimeId(q.id);
                                setEditingTimeVal(
                                  q.timeLimitSec ?? session.settings.timeLimits[q.type] ?? 25
                                );
                              }}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold transition cursor-pointer ${
                                q.timeLimitSec !== null
                                  ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                              title="클릭하여 이 문항의 제한시간을 개별 설정합니다"
                            >
                              <Clock className="h-3 w-3" />
                              {q.timeLimitSec ?? session.settings.timeLimits[q.type] ?? 25}초
                              {q.timeLimitSec !== null ? ' (개별)' : ''}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleMoveQuestion(idx, -1)}
                            disabled={idx === 0}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="위로 이동"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleMoveQuestion(idx, 1)}
                            disabled={idx === questions.length - 1}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="아래로 이동"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleToggleInclude(q)}
                            className={`rounded-xl px-3 py-1 text-xs font-black transition cursor-pointer ${
                              q.isIncluded
                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {q.isIncluded ? '포함됨' : '제외됨'}
                          </button>
                          <button
                            onClick={() => setEditingQuestion(q)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                            title="문항 수정"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteQuestion(q)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            title="문항 삭제"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <p className="mb-3 text-base font-black text-slate-900">{q.prompt}</p>
                      <AnswerReveal type={q.type} payload={q.payload} masked={hideAnswers} />
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 3: Report */}
            {authoringTab === 'report' && report && <ReportPanel report={report} />}
          </div>
        )}

        {/* ==================== QUIZ CHALLENGE PRESENTER ==================== */}
        {isChallengeMode && (
          <div className="space-y-6">
            {/* CHALLENGE_READY */}
            {session.status === 'CHALLENGE_READY' && (
              <div className="quiz-card p-10 text-center">
                <p className="text-sm font-black uppercase tracking-wider text-indigo-500">
                  2단계 · 퀴즈 챌린지 준비 완료
                </p>
                <h2 className="mt-2 text-3xl font-black text-slate-900 sm:text-4xl">
                  {session.title}
                </h2>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-base font-black">
                  <span className="rounded-2xl bg-indigo-50 px-5 py-3 text-indigo-700">
                    참여 학생 {participants.length}명
                  </span>
                  <span className="rounded-2xl bg-emerald-50 px-5 py-3 text-emerald-700">
                    출제 문항 {includedQuestions.length}개
                  </span>
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => emitAdminAction('admin:back_to_authoring')}
                    className="btn-secondary"
                  >
                    <RotateCcw className="h-4 w-4" /> 문항 검수로 돌아가기
                  </button>
                  <button
                    onClick={() => emitAdminAction('admin:next_question')}
                    className="btn-primary px-10 py-4 text-xl"
                  >
                    <Play className="h-6 w-6 fill-current" />
                    1번 문항 시작하기!
                  </button>
                </div>
              </div>
            )}

            {/* QUESTION_ACTIVE */}
            {session.status === 'QUESTION_ACTIVE' && liveState?.activeQuestion && (
              <div className="space-y-5">
                <div className="quiz-card p-6 sm:p-8">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-2xl bg-indigo-600 px-4 py-1.5 text-sm font-black text-white">
                        Q{liveState.activeQuestion.index + 1} /{' '}
                        {liveState.activeQuestion.totalQuestions}
                      </span>
                      <QuestionBadge
                        type={liveState.activeQuestion.type}
                        className="px-3.5 py-1 text-sm"
                      />
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-1 text-sm font-black text-amber-900">
                        <User className="h-4 w-4" />
                        출제: {liveState.activeQuestion.authorName}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {liveState.submissionCount && (
                        <span className="rounded-2xl bg-emerald-50 px-4 py-2 text-base font-black text-emerald-700">
                          제출 {liveState.submissionCount.submitted} /{' '}
                          {liveState.submissionCount.total}명
                        </span>
                      )}
                      <div
                        className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-2xl font-black ${
                          remainingSec <= 5
                            ? 'animate-pulse bg-rose-500 text-white'
                            : 'bg-slate-900 text-white'
                        }`}
                      >
                        <Clock className="h-6 w-6" />
                        {remainingSec}초
                      </div>
                    </div>
                  </div>

                  {/* Timer Bar */}
                  <div className="mb-6 h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        remainingSec <= 5 ? 'bg-rose-500' : 'bg-indigo-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          (remainingSec / Math.max(1, liveState.activeQuestion.timeLimitSec)) * 100
                        )}%`,
                      }}
                    />
                  </div>

                  <h2 className="mb-6 text-2xl font-black leading-snug text-slate-900 sm:text-4xl">
                    {liveState.activeQuestion.prompt}
                  </h2>

                  {/* Projector preview of choices/hints (no answer revealed) */}
                  {liveState.activeQuestion.type === 'MULTIPLE_CHOICE' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(
                        liveState.activeQuestion.payload as SanitizedMultipleChoicePayload
                      ).choices.map((choice, i) => (
                        <div
                          key={i}
                          className={`flex items-center gap-3 rounded-2xl p-5 text-xl font-black shadow ${MC_PREVIEW_COLORS[i]}`}
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/25">
                            {i + 1}
                          </span>
                          <span>{choice}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {liveState.activeQuestion.type === 'OX' && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="flex h-32 items-center justify-center rounded-3xl bg-sky-500 text-6xl font-black text-white shadow">
                        O
                      </div>
                      <div className="flex h-32 items-center justify-center rounded-3xl bg-rose-500 text-6xl font-black text-white shadow">
                        X
                      </div>
                    </div>
                  )}

                  {liveState.activeQuestion.type === 'INITIAL_SHORT' && (
                    <div className="flex flex-wrap items-center justify-center gap-3 py-4">
                      {Array.from(
                        (liveState.activeQuestion.payload as SanitizedInitialShortPayload)
                          .initialHint
                      ).map((ch, i) =>
                        ch === ' ' ? (
                          <span key={i} className="w-6" />
                        ) : (
                          <span
                            key={i}
                            className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-amber-300 bg-amber-50 text-4xl font-black text-amber-900 shadow"
                          >
                            {ch}
                          </span>
                        )
                      )}
                    </div>
                  )}

                  {liveState.activeQuestion.type === 'MATCHING' && (
                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-2.5">
                        {(
                          liveState.activeQuestion.payload as SanitizedMatchingPayload
                        ).leftItems.map((l) => (
                          <div
                            key={l}
                            className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-4 text-center text-lg font-black text-slate-800"
                          >
                            {l}
                          </div>
                        ))}
                      </div>
                      <div className="space-y-2.5">
                        {(
                          liveState.activeQuestion.payload as SanitizedMatchingPayload
                        ).rightItems.map((r) => (
                          <div
                            key={r}
                            className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-4 text-center text-lg font-black text-slate-800"
                          >
                            {r}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {liveState.activeQuestion.type === 'ORDERING' && (
                    <div className="flex flex-wrap justify-center gap-3">
                      {(
                        liveState.activeQuestion.payload as SanitizedOrderingPayload
                      ).shuffledItems.map((item) => (
                        <div
                          key={item}
                          className="rounded-2xl border-2 border-fuchsia-200 bg-fuchsia-50 px-5 py-3.5 text-lg font-black text-fuchsia-950"
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          '지금까지 집계된 점수로 퀴즈 챌린지를 종료하고 최종 순위를 발표할까요?'
                        )
                      ) {
                        emitAdminAction('admin:finish_challenge');
                      }
                    }}
                    className="btn-danger"
                  >
                    <Flag className="h-4 w-4" /> 여기서 종료하고 순위 발표
                  </button>
                  <button
                    onClick={() => emitAdminAction('admin:close_question')}
                    className="btn-primary px-7"
                  >
                    <SkipForward className="h-5 w-5" /> 지금 마감 및 정답 공개
                  </button>
                </div>
              </div>
            )}

            {/* QUESTION_RESULT */}
            {session.status === 'QUESTION_RESULT' && liveState?.questionResult && (
              <div className="space-y-5">
                <div className="quiz-card p-6 sm:p-8">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-xl bg-emerald-600 px-3 py-1 text-xs font-black text-white">
                        정답 공개 · Q{liveState.questionResult.index + 1}/
                        {liveState.questionResult.totalQuestions}
                      </span>
                      <QuestionBadge type={liveState.questionResult.type} />
                      <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-black text-amber-800">
                        출제: {liveState.questionResult.authorName}
                      </span>
                    </div>
                    <span className="text-sm font-black text-emerald-700">
                      정답 {liveState.questionResult.correctCount} /{' '}
                      {liveState.questionResult.submittedCount}명
                    </span>
                  </div>

                  <h2 className="mb-5 text-2xl font-black text-slate-900">
                    {liveState.questionResult.prompt}
                  </h2>

                  <AnswerReveal
                    type={liveState.questionResult.type}
                    payload={liveState.questionResult.payload}
                    distribution={liveState.questionResult.choiceDistribution}
                  />

                  {liveState.questionResult.topScorersThisRound.length > 0 && (
                    <div className="mt-6 rounded-2xl bg-indigo-50/70 p-4">
                      <p className="mb-2 text-xs font-black text-indigo-700">
                        ⚡ 이번 문항 최고 득점자
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {liveState.questionResult.topScorersThisRound.map((s, idx) => (
                          <span
                            key={s.participantId}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-black text-slate-800 shadow-sm"
                          >
                            <span className="text-indigo-600">{idx + 1}.</span>
                            {s.studentName}
                            <span className="text-emerald-600">+{s.scoreEarned}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    onClick={() => {
                      if (window.confirm('현재까지의 점수로 최종 순위를 발표할까요?')) {
                        emitAdminAction('admin:finish_challenge');
                      }
                    }}
                    className="btn-danger"
                  >
                    <Flag className="h-4 w-4" /> 여기서 종료하고 순위 발표
                  </button>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      onClick={() => emitAdminAction('admin:show_leaderboard')}
                      className="btn-secondary"
                    >
                      <Trophy className="h-4 w-4 text-amber-500" /> 중간 순위 보기
                    </button>
                    <button
                      onClick={() => emitAdminAction('admin:next_question')}
                      className="btn-primary px-8"
                    >
                      {liveState.questionResult.index + 1 >=
                      liveState.questionResult.totalQuestions ? (
                        <>
                          <Trophy className="h-5 w-5" /> 최종 순위 발표!
                        </>
                      ) : (
                        <>
                          <SkipForward className="h-5 w-5" /> 다음 문항으로
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* LEADERBOARD */}
            {session.status === 'LEADERBOARD' && liveState?.leaderboard && (
              <div className="space-y-5">
                <div className="quiz-card p-7">
                  <div className="mb-6 text-center">
                    <Trophy className="mx-auto mb-2 h-12 w-12 text-amber-400" />
                    <h2 className="text-3xl font-black text-slate-900">중간 순위 TOP 10</h2>
                  </div>

                  <div className="mx-auto max-w-2xl space-y-2.5">
                    {liveState.leaderboard.slice(0, 10).map((e) => (
                      <div
                        key={e.participantId}
                        className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-5 py-3.5"
                      >
                        <div className="flex items-center gap-3.5">
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-xl text-base font-black ${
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
                            <div className="text-lg font-black text-slate-900">{e.studentName}</div>
                            <div className="text-xs font-semibold text-slate-400">
                              {e.studentNumber} · 정답 {e.correctCount}/{e.totalAnswered}
                            </div>
                          </div>
                        </div>
                        <span className="text-xl font-black text-indigo-700">
                          {e.totalScore.toLocaleString()}점
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    onClick={() => {
                      if (window.confirm('현재까지의 점수로 최종 순위를 발표할까요?')) {
                        emitAdminAction('admin:finish_challenge');
                      }
                    }}
                    className="btn-danger"
                  >
                    <Flag className="h-4 w-4" /> 여기서 종료하고 순위 발표
                  </button>
                  <button
                    onClick={() => emitAdminAction('admin:next_question')}
                    className="btn-primary px-8"
                  >
                    <SkipForward className="h-5 w-5" /> 다음 문항 출제
                  </button>
                </div>
              </div>
            )}

            {/* FINISHED */}
            {session.status === 'FINISHED' && (
              <div className="space-y-8">
                <div className="text-center">
                  <h2 className="text-4xl font-black text-indigo-950">🏆 최종 순위 발표 🏆</h2>
                  <p className="mt-1 text-base font-bold text-slate-500">{session.title}</p>
                </div>

                {liveState?.leaderboard && <Podium entries={liveState.leaderboard} />}

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => emitAdminAction('admin:back_to_authoring')}
                    className="btn-secondary"
                  >
                    <RotateCcw className="h-4 w-4" /> 문항 출제/검수로 돌아가기
                  </button>
                  <button
                    onClick={() => emitAdminAction('admin:start_challenge', { applyShuffle: true })}
                    className="btn-primary"
                  >
                    <Play className="h-4 w-4" /> 퀴즈 챌린지 다시 풀기
                  </button>
                  <a
                    href={`/api/admin/sessions/${session.id}/export?format=xlsx`}
                    className="btn-success"
                  >
                    <FileSpreadsheet className="h-4 w-4" /> Excel 리포트 다운로드
                  </a>
                  <a
                    href={`/api/admin/sessions/${session.id}/export?format=csv`}
                    className="btn-secondary"
                  >
                    <Download className="h-4 w-4" /> CSV 다운로드
                  </a>
                </div>

                {report && <ReportPanel report={report} />}
              </div>
            )}
          </div>
        )}
      </main>

      {/* QR Modal */}
      {showQr && (
        <QrModal
          sessionId={session.id}
          sessionTitle={session.title}
          onClose={() => setShowQr(false)}
        />
      )}

      {/* Session Settings Modal */}
      {showSettings && (
        <SessionSettingsModal
          session={session}
          onClose={() => setShowSettings(false)}
          onSaved={(updated) => {
            setSession(updated);
            setShowSettings(false);
          }}
        />
      )}

      {/* Edit Question Modal */}
      {editingQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setEditingQuestion(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <QuestionForm
              initialValue={{
                type: editingQuestion.type,
                prompt: editingQuestion.prompt,
                payload: editingQuestion.payload,
              }}
              submitLabel="수정 저장"
              onSubmit={handleEditQuestion}
              onCancel={() => setEditingQuestion(null)}
            />
          </div>
        </div>
      )}

      {/* Add Teacher Question Modal */}
      {addingQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setAddingQuestion(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <QuestionForm
              allowedTypes={session.settings.allowedTypes}
              submitLabel="교사 문항 추가"
              onSubmit={handleAddQuestion}
              onCancel={() => setAddingQuestion(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SessionSettingsModal({
  session,
  onClose,
  onSaved,
}: {
  session: Session;
  onClose: () => void;
  onSaved: (updated: Session) => void;
}) {
  const [title, setTitle] = useState(session.title);
  const [targetCount, setTargetCount] = useState(session.targetQuestionCount);
  const [allowedTypes, setAllowedTypes] = useState<QuestionType[]>([
    ...session.settings.allowedTypes,
  ]);
  const [timeLimits, setTimeLimits] = useState<Record<QuestionType, number>>({
    ...session.settings.timeLimits,
  });
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const toggleType = (type: QuestionType) => {
    setAllowedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    if (!title.trim()) {
      setErrMsg('세션명을 입력해주세요.');
      return;
    }
    if (allowedTypes.length === 0) {
      setErrMsg('최소 1개 이상의 문항 형식을 선택해주세요.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateSession(session.id, {
        title: title.trim(),
        targetQuestionCount: targetCount,
        settings: { allowedTypes, timeLimits },
      });
      onSaved(res.session);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-black text-slate-900">세션 설정</h2>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {errMsg && (
            <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600">
              {errMsg}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">세션명</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-base font-bold focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">
              학생 1인당 목표 문항 수
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={targetCount}
              onChange={(e) =>
                setTargetCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
              }
              className="w-32 rounded-2xl border-2 border-slate-200 px-4 py-2 text-base font-black focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-bold text-slate-700">
              허용 문항 형식 및 유형별 기본 제한시간(초)
            </label>
            <p className="mb-2.5 text-xs text-slate-400">
              개별 문항 카드에서 별도로 지정한 시간이 있는 문항은 개별 시간이 우선 적용됩니다.
            </p>
            <div className="space-y-2">
              {QUESTION_TYPES.map((type) => {
                const checked = allowedTypes.includes(type);
                return (
                  <div
                    key={type}
                    className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                      checked
                        ? 'border-indigo-200 bg-indigo-50/40'
                        : 'border-slate-200 bg-slate-50 opacity-60'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 text-sm font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleType(type)}
                        className="h-4 w-4 rounded accent-indigo-600"
                      />
                      {QUESTION_TYPE_LABELS[type]}
                    </label>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={timeLimits[type]}
                        onChange={(e) =>
                          setTimeLimits({
                            ...timeLimits,
                            [type]: Math.max(5, Math.min(180, Number(e.target.value) || 20)),
                          })
                        }
                        className="w-16 rounded-xl border border-slate-200 bg-white px-2 py-1 text-center font-black"
                      />
                      초
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              취소
            </button>
            <button type="submit" disabled={saving} className="btn-primary px-6">
              {saving ? '저장 중...' : '설정 저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReportPanel({ report }: { report: SessionReport }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-black text-slate-900">문항별 정답률 및 수업 리포트</h3>
        <div className="flex gap-2">
          <a
            href={`/api/admin/sessions/${report.session.id}/export?format=xlsx`}
            className="btn-success py-2 text-xs"
          >
            <FileSpreadsheet className="h-4 w-4" /> Excel (.xlsx)
          </a>
          <a
            href={`/api/admin/sessions/${report.session.id}/export?format=csv`}
            className="btn-secondary py-2 text-xs"
          >
            <Download className="h-4 w-4" /> CSV
          </a>
        </div>
      </div>

      <div className="quiz-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-black text-slate-500">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">출제자</th>
                <th className="px-4 py-3">유형</th>
                <th className="px-4 py-3">문제</th>
                <th className="px-4 py-3 text-right">정답률</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.questions.map((q, idx) => (
                <tr key={q.id} className={q.isIncluded ? '' : 'opacity-40'}>
                  <td className="px-4 py-3 font-black text-slate-400">{idx + 1}</td>
                  <td className="px-4 py-3 font-bold text-slate-700 whitespace-nowrap">
                    {q.authorName}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <QuestionBadge type={q.type} />
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{q.prompt}</td>
                  <td className="px-4 py-3 text-right font-black whitespace-nowrap">
                    {q.answeredCount > 0 ? (
                      <span
                        className={
                          q.accuracyPercent >= 70
                            ? 'text-emerald-600'
                            : q.accuracyPercent >= 40
                              ? 'text-amber-600'
                              : 'text-rose-600'
                        }
                      >
                        {q.accuracyPercent}% ({q.correctCount}/{q.answeredCount})
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
