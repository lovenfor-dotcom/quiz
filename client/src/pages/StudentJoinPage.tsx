import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Session } from '@quizneo/shared';
import { ArrowLeft, LogIn, Sparkles } from 'lucide-react';
import { api } from '../lib/api';

export function StudentJoinPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [studentNumber, setStudentNumber] = useState('');
  const [studentName, setStudentName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    // Pre-fill from localStorage if student already joined before
    const savedNum = localStorage.getItem('quizneo_student_number');
    const savedName = localStorage.getItem('quizneo_student_name');
    if (savedNum) setStudentNumber(savedNum);
    if (savedName) setStudentName(savedName);

    api
      .getPublicSession(sessionId)
      .then((res) => setSession(res.session))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [sessionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId) return;
    setError('');

    if (!/^\d{4}$/.test(studentNumber.trim())) {
      setError('학번은 숫자 4자리로 입력해주세요. (예: 1205)');
      return;
    }
    if (!studentName.trim()) {
      setError('성명을 입력해주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.joinSession(sessionId, {
        studentNumber: studentNumber.trim(),
        studentName: studentName.trim(),
      });
      localStorage.setItem('quizneo_student_number', res.participant.studentNumber);
      localStorage.setItem('quizneo_student_name', res.participant.studentName);
      sessionStorage.setItem(`quizneo_participant_${sessionId}`, res.participant.id);
      navigate(`/play/${sessionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '입장에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-indigo-50 via-sky-50 to-white px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" /> 세션 목록으로
        </Link>

        <div className="quiz-card p-7 sm:p-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200">
              <Sparkles className="h-7 w-7" />
            </div>
            {loading ? (
              <div className="mx-auto h-7 w-48 animate-pulse rounded-xl bg-slate-200" />
            ) : session ? (
              <>
                <p className="text-xs font-black uppercase tracking-wider text-indigo-500">
                  QuizNeo 세션 입장
                </p>
                <h1 className="mt-1 text-2xl font-black text-slate-900">{session.title}</h1>
              </>
            ) : (
              <h1 className="text-xl font-black text-rose-600">세션을 찾을 수 없습니다</h1>
            )}
          </div>

          {session && !session.isActive ? (
            <div className="rounded-2xl bg-amber-50 p-5 text-center border border-amber-200">
              <p className="font-bold text-amber-800">현재 비활성화(OFF)된 세션입니다.</p>
              <p className="mt-1 text-xs text-amber-700">
                선생님께서 세션을 활성화한 뒤 다시 시도해주세요.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 border border-rose-200">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  학번 (숫자 4자리)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={studentNumber}
                  onChange={(e) => setStudentNumber(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="예: 1205"
                  className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3.5 text-center text-xl font-black tracking-widest focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">성명</label>
                <input
                  type="text"
                  maxLength={20}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="예: 홍길동"
                  className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3.5 text-center text-xl font-bold focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !session}
                className="btn-primary mt-2 w-full py-4 text-lg"
              >
                <LogIn className="h-5 w-5" />
                {submitting ? '입장 중...' : '입장하기'}
              </button>

              <p className="text-center text-xs text-slate-400">
                화면이 꺼지거나 나가진 경우, 같은 학번과 성명으로 다시 입장하면 기록이 복구됩니다.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
