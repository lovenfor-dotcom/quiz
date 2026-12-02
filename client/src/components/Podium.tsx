import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Award, Crown, Medal } from 'lucide-react';
import type { LeaderboardEntry } from '@quizneo/shared';

export function Podium({
  entries,
  highlightParticipantId,
}: {
  entries: LeaderboardEntry[];
  highlightParticipantId?: string;
}) {
  useEffect(() => {
    if (entries.length === 0) return;
    let rafId = 0;
    const end = Date.now() + 1800;
    const frame = () => {
      confetti({
        particleCount: 3,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.7 },
      });
      confetti({
        particleCount: 3,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.7 },
      });
      if (Date.now() < end) {
        rafId = requestAnimationFrame(frame);
      }
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [entries.length]);

  const first = entries[0];
  const second = entries[1];
  const third = entries[2];
  const rest = entries.slice(3);

  return (
    <div className="space-y-8">
      {/* Top 3 Podium */}
      <div className="mx-auto grid max-w-2xl grid-cols-3 items-end gap-3 pt-8 sm:gap-6">
        {/* 2nd Place */}
        <div className="flex flex-col items-center">
          {second ? (
            <>
              <div className="mb-2 text-center">
                <Medal className="mx-auto mb-1 h-8 w-8 text-slate-400" />
                <div className="text-lg font-black text-slate-800 sm:text-xl">
                  {second.studentName}
                </div>
                <div className="text-xs font-semibold text-slate-500">{second.studentNumber}</div>
                <div className="mt-1 rounded-full bg-slate-200 px-3 py-0.5 text-sm font-black text-slate-700">
                  {second.totalScore.toLocaleString()}점
                </div>
              </div>
              <div className="flex h-28 w-full items-center justify-center rounded-t-3xl bg-gradient-to-b from-slate-300 to-slate-400 text-3xl font-black text-white shadow-lg sm:h-36">
                2
              </div>
            </>
          ) : (
            <div className="h-28 w-full rounded-t-3xl bg-slate-100" />
          )}
        </div>

        {/* 1st Place */}
        <div className="flex flex-col items-center">
          {first ? (
            <>
              <div className="mb-2 text-center">
                <Crown className="mx-auto mb-1 h-10 w-10 text-amber-400 drop-shadow" />
                <div className="text-xl font-black text-indigo-950 sm:text-2xl">
                  {first.studentName}
                </div>
                <div className="text-xs font-semibold text-slate-500">{first.studentNumber}</div>
                <div className="mt-1 rounded-full bg-amber-400 px-3.5 py-0.5 text-sm font-black text-amber-950 shadow">
                  {first.totalScore.toLocaleString()}점
                </div>
              </div>
              <div className="flex h-40 w-full items-center justify-center rounded-t-3xl bg-gradient-to-b from-amber-400 to-amber-500 text-4xl font-black text-white shadow-xl sm:h-48">
                1
              </div>
            </>
          ) : (
            <div className="h-40 w-full rounded-t-3xl bg-slate-100" />
          )}
        </div>

        {/* 3rd Place */}
        <div className="flex flex-col items-center">
          {third ? (
            <>
              <div className="mb-2 text-center">
                <Award className="mx-auto mb-1 h-8 w-8 text-orange-400" />
                <div className="text-lg font-black text-slate-800 sm:text-xl">
                  {third.studentName}
                </div>
                <div className="text-xs font-semibold text-slate-500">{third.studentNumber}</div>
                <div className="mt-1 rounded-full bg-orange-100 px-3 py-0.5 text-sm font-black text-orange-700">
                  {third.totalScore.toLocaleString()}점
                </div>
              </div>
              <div className="flex h-20 w-full items-center justify-center rounded-t-3xl bg-gradient-to-b from-orange-300 to-orange-400 text-3xl font-black text-white shadow-lg sm:h-28">
                3
              </div>
            </>
          ) : (
            <div className="h-20 w-full rounded-t-3xl bg-slate-100" />
          )}
        </div>
      </div>

      {/* Full Rankings Table */}
      {rest.length > 0 && (
        <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl bg-white shadow-md border border-slate-200">
          <div className="divide-y divide-slate-100">
            {rest.map((e) => {
              const isMe = e.participantId === highlightParticipantId;
              return (
                <div
                  key={e.participantId}
                  className={`flex items-center justify-between px-5 py-3.5 ${
                    isMe ? 'bg-indigo-50 font-bold' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-sm font-black text-slate-600">
                      {e.rank}
                    </span>
                    <div>
                      <div className="font-bold text-slate-800">
                        {e.studentName}{' '}
                        {isMe && (
                          <span className="ml-1 rounded-full bg-indigo-600 px-2 py-0.5 text-xs text-white">
                            나
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        {e.studentNumber} · 정답 {e.correctCount}/{e.totalAnswered}
                      </div>
                    </div>
                  </div>
                  <div className="text-lg font-black text-indigo-700">
                    {e.totalScore.toLocaleString()}점
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
