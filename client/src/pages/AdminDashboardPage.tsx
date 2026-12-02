import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Session } from '@quizneo/shared';
import {
  Copy,
  FileQuestion,
  LogOut,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { QrModal } from '../components/QrModal';
import { api } from '../lib/api';

const STATUS_LABELS: Record<string, { text: string; cls: string }> = {
  AUTHORING: { text: '문항 출제', cls: 'bg-indigo-100 text-indigo-700' },
  CHALLENGE_READY: { text: '챌린지 대기', cls: 'bg-amber-100 text-amber-800' },
  QUESTION_ACTIVE: { text: '챌린지 진행 중', cls: 'bg-emerald-100 text-emerald-700' },
  QUESTION_RESULT: { text: '챌린지 진행 중', cls: 'bg-emerald-100 text-emerald-700' },
  LEADERBOARD: { text: '챌린지 진행 중', cls: 'bg-emerald-100 text-emerald-700' },
  FINISHED: { text: '종료됨', cls: 'bg-slate-200 text-slate-600' },
};

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterActive, setFilterActive] = useState<'all' | 'on' | 'off'>('all');
  const [qrSession, setQrSession] = useState<Session | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create modal state
  const [title, setTitle] = useState('');
  const [targetCount, setTargetCount] = useState(2);
  const [isActive, setIsActive] = useState(true);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const res = await api.listAdminSessions({ search: search.trim() || undefined });
      setSessions(res.sessions);
    } catch (err) {
      if (err instanceof Error && err.message.includes('로그인')) {
        navigate('/admin', { replace: true });
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, search]);

  useEffect(() => {
    api.checkAdminAuth().then((res) => {
      if (!res.authenticated) {
        navigate('/admin', { replace: true });
      } else {
        loadSessions();
      }
    });
  }, [navigate, loadSessions]);

  const handleToggleActive = async (session: Session, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = await api.updateSession(session.id, { isActive: !session.isActive });
    setSessions((prev) => prev.map((s) => (s.id === session.id ? updated.session : s)));
  };

  const handleDuplicate = async (session: Session, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await api.duplicateSession(session.id);
    setSessions((prev) => [res.session, ...prev]);
  };

  const handleDelete = async (session: Session, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`"${session.title}" 세션을 삭제할까요? 모든 문항과 기록이 삭제됩니다.`)) {
      return;
    }
    await api.deleteSession(session.id);
    setSessions((prev) => prev.filter((s) => s.id !== session.id));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!title.trim()) {
      setCreateError('세션명을 입력해주세요.');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createSession({
        title: title.trim(),
        targetQuestionCount: targetCount,
        isActive,
      });
      setShowCreate(false);
      setTitle('');
      setTargetCount(2);
      navigate(`/admin/sessions/${res.session.id}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '세션 생성에 실패했습니다.');
    } finally {
      setCreating(false);
    }
  };

  const filteredSessions = sessions.filter((s) => {
    if (filterActive === 'on') return s.isActive;
    if (filterActive === 'off') return !s.isActive;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900">QuizNeo 관리자</h1>
              <p className="text-xs font-medium text-slate-500">세션 관리 대시보드</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button onClick={() => setShowCreate(true)} className="btn-primary py-2.5 text-sm">
              <Plus className="h-4 w-4" /> 새 세션 만들기
            </button>
            <button
              onClick={async () => {
                await api.logoutAdmin();
                navigate('/admin', { replace: true });
              }}
              className="btn-secondary py-2.5 text-sm"
            >
              <LogOut className="h-4 w-4" /> 로그아웃
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-7">
        {/* Search & Filter Bar */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="세션명으로 검색..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-11 pr-4 text-sm font-medium shadow-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-2xl bg-white p-1 shadow-sm border border-slate-200">
            {(['all', 'on', 'off'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilterActive(f)}
                className={`rounded-xl px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                  filterActive === f
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {f === 'all' ? '전체' : f === 'on' ? 'ON 활성' : 'OFF 비활성'}
              </button>
            ))}
          </div>
        </div>

        {/* Session Cards */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-3xl bg-white p-6 shadow-sm" />
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="quiz-card p-14 text-center">
            <p className="text-lg font-bold text-slate-700">표시할 세션이 없습니다.</p>
            <p className="mt-1 text-sm text-slate-400">
              오른쪽 상단의 &lsquo;새 세션 만들기&rsquo; 버튼을 눌러 수업 세션을 시작해보세요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredSessions.map((session) => {
              const st = STATUS_LABELS[session.status] ?? STATUS_LABELS.AUTHORING;
              return (
                <div
                  key={session.id}
                  onClick={() => navigate(`/admin/sessions/${session.id}`)}
                  className="quiz-card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-lg cursor-pointer"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-black ${st.cls}`}>
                        {st.text}
                      </span>

                      {/* ON/OFF Toggle */}
                      <button
                        type="button"
                        onClick={(e) => handleToggleActive(session, e)}
                        className={`relative inline-flex h-7 w-14 items-center rounded-full px-1 text-[10px] font-black transition cursor-pointer ${
                          session.isActive
                            ? 'bg-emerald-500 text-white justify-start pl-2'
                            : 'bg-slate-300 text-slate-600 justify-end pr-2'
                        }`}
                        title="세션 ON/OFF 전환"
                      >
                        <span>{session.isActive ? 'ON' : 'OFF'}</span>
                        <span
                          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            session.isActive ? 'right-1' : 'left-1'
                          }`}
                        />
                      </button>
                    </div>

                    <h3 className="line-clamp-2 text-lg font-black text-slate-900 group-hover:text-indigo-700">
                      {session.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {new Date(session.createdAt).toLocaleString('ko-KR')}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1">
                        <Users className="h-3.5 w-3.5 text-indigo-500" />
                        학생 {session.participantCount ?? 0}명
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1">
                        <FileQuestion className="h-3.5 w-3.5 text-emerald-500" />
                        문항 {session.includedQuestionCount ?? 0}/{session.questionCount ?? 0}
                      </span>
                      <span className="rounded-xl bg-indigo-50 px-2.5 py-1 text-indigo-700">
                        목표 {session.targetQuestionCount}개
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQrSession(session);
                        }}
                        className="rounded-xl p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                        title="QR코드 보기"
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDuplicate(session, e)}
                        className="rounded-xl p-2 text-slate-500 hover:bg-sky-50 hover:text-sky-600 cursor-pointer"
                        title="세션 복제(문항 재사용)"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(session, e)}
                        className="rounded-xl p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="세션 삭제"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <span className="text-xs font-black text-indigo-600">관리하기 →</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* QR Modal */}
      {qrSession && (
        <QrModal
          sessionId={qrSession.id}
          sessionTitle={qrSession.title}
          onClose={() => setQrSession(null)}
        />
      )}

      {/* Create Session Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black text-slate-900">새 퀴즈 세션 만들기</h2>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              {createError && (
                <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600">
                  {createError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">세션명</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 2학년 3반 과학 3단원 복습 퀴즈"
                  autoFocus
                  className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-base font-bold focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">
                    학생 1인당 출제 문항 수
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={targetCount}
                    onChange={(e) => setTargetCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-base font-black focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">
                    생성 직후 활성화
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsActive(!isActive)}
                    className={`w-full rounded-2xl border-2 px-4 py-2.5 text-sm font-black transition cursor-pointer ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    {isActive ? 'ON (학생 입장 가능)' : 'OFF (비활성)'}
                  </button>
                </div>
              </div>

              <p className="rounded-2xl bg-indigo-50/70 px-4 py-3 text-xs font-semibold text-indigo-700">
                💡 허용 문항 형식과 유형별·문항별 제한시간은 세션 화면 상단의 <strong>세션 설정</strong> 및 문항 검수 화면에서 언제든 자유롭게 조정할 수 있습니다.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">
                  취소
                </button>
                <button type="submit" disabled={creating} className="btn-primary px-6">
                  {creating ? '생성 중...' : '세션 생성'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
