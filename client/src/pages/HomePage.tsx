import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Session } from '@quizneo/shared';
import { ArrowRight, Download, RefreshCw, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { api } from '../lib/api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  AUTHORING: { label: '문항 출제 중', cls: 'bg-indigo-100 text-indigo-700' },
  CHALLENGE_READY: { label: '퀴즈 챌린지 대기', cls: 'bg-amber-100 text-amber-800' },
  QUESTION_ACTIVE: { label: '퀴즈 챌린지 진행 중', cls: 'bg-emerald-100 text-emerald-700' },
  QUESTION_RESULT: { label: '퀴즈 챌린지 진행 중', cls: 'bg-emerald-100 text-emerald-700' },
  LEADERBOARD: { label: '퀴즈 챌린지 진행 중', cls: 'bg-emerald-100 text-emerald-700' },
  FINISHED: { label: '활동 종료', cls: 'bg-slate-200 text-slate-600' },
};

export function HomePage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const installedHandler = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installedHandler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listActiveSessions();
      setSessions(res.sessions);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="min-h-dvh bg-gradient-to-b from-indigo-50 via-sky-50 to-white pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-200">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-indigo-950">QuizNeo</h1>
            <p className="text-xs font-semibold text-slate-500">우리 반 실시간 퀴즈 챌린지</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {installPrompt && (
            <button
              type="button"
              onClick={handleInstallApp}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-indigo-600 px-3.5 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] cursor-pointer"
            >
              <Download className="h-4 w-4" />
              앱 설치
            </button>
          )}
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm hover:border-indigo-300 hover:text-indigo-700"
          >
            <ShieldCheck className="h-4 w-4" />
            교사 관리자
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 pb-16 pt-4">
        <div className="mb-8 rounded-3xl bg-gradient-to-r from-indigo-600 to-sky-500 p-7 text-white shadow-xl shadow-indigo-200/70">
          <h2 className="text-2xl font-black sm:text-3xl">참여할 수업 세션을 선택하세요!</h2>
          <p className="mt-2 text-sm font-medium text-indigo-100 sm:text-base">
            문제를 직접 출제하고, 친구들과 함께 실시간 퀴즈 챌린지에 도전해보세요.
          </p>
        </div>

        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black text-slate-800">현재 열려있는 세션</h3>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm border border-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-3xl bg-white/80 p-6 shadow-sm" />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="quiz-card p-12 text-center">
            <p className="text-lg font-bold text-slate-600">현재 진행 중인 세션이 없습니다.</p>
            <p className="mt-1 text-sm text-slate-400">
              선생님께서 세션을 열면(ON) 이 화면에 자동으로 표시됩니다.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {sessions.map((s) => {
              const badge = STATUS_BADGE[s.status] ?? STATUS_BADGE.AUTHORING;
              return (
                <button
                  key={s.id}
                  onClick={() => navigate(`/join/${s.id}`)}
                  className="quiz-card group flex flex-col justify-between p-6 text-left transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-lg active:scale-[0.98] cursor-pointer"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-black ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-400">
                        <Users className="h-3.5 w-3.5" />
                        {s.participantCount ?? 0}명 참여
                      </span>
                    </div>
                    <h4 className="text-xl font-black text-slate-900 group-hover:text-indigo-700">
                      {s.title}
                    </h4>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-sm font-bold text-indigo-600">
                    <span>목표 출제: {s.targetQuestionCount}문항</span>
                    <span className="inline-flex items-center gap-1 transition group-hover:translate-x-1">
                      입장하기 <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
