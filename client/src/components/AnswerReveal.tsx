import type {
  InitialShortPayload,
  MatchingPayload,
  MultipleChoicePayload,
  OrderingPayload,
  OxPayload,
  QuestionPayload,
  QuestionType,
} from '@quizneo/shared';

export function AnswerReveal({
  type,
  payload,
  distribution,
  masked = false,
}: {
  type: QuestionType;
  payload: QuestionPayload;
  distribution?: number[];
  masked?: boolean;
}) {
  if (masked) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-400">
        화면 공유 모드(정답 가림) 활성화됨
      </div>
    );
  }

  if (type === 'MULTIPLE_CHOICE') {
    const p = payload as MultipleChoicePayload;
    const total = distribution ? distribution.reduce((a, b) => a + b, 0) : 0;
    return (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {p.choices.map((c, idx) => {
          const isCorrect = idx === p.correctIndex;
          const count = distribution?.[idx] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div
              key={idx}
              className={`rounded-2xl border-2 px-4 py-3 transition ${
                isCorrect
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-950 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                      isCorrect ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isCorrect ? '✓' : idx + 1}
                  </span>
                  <span>{c}</span>
                </div>
                {distribution && (
                  <span className="shrink-0 text-xs font-black text-slate-500">
                    {count}명 ({pct}%)
                  </span>
                )}
              </div>
              {distribution && total > 0 && (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200/70">
                  <div
                    className={`h-full rounded-full ${isCorrect ? 'bg-emerald-500' : 'bg-slate-400'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (type === 'OX') {
    const p = payload as OxPayload;
    const total = distribution ? distribution.reduce((a, b) => a + b, 0) : 0;
    return (
      <div className="grid grid-cols-2 gap-3">
        {(['O', 'X'] as const).map((opt, idx) => {
          const isCorrect = p.correctAnswer === opt;
          const count = distribution?.[idx] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div
              key={opt}
              className={`rounded-2xl border-2 p-4 text-center ${
                isCorrect
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              <div className="text-3xl font-black">
                {opt} {isCorrect && '✓'}
              </div>
              {distribution && (
                <div className="mt-1 text-sm font-bold">
                  {count}명 ({pct}%)
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (type === 'INITIAL_SHORT') {
    const p = payload as InitialShortPayload;
    return (
      <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 px-5 py-4 text-center">
        <div className="text-xs font-bold text-amber-700">초성 힌트: {p.initialHint}</div>
        <div className="mt-1 text-2xl font-black text-emerald-900">{p.answer}</div>
        {p.acceptedAnswers && p.acceptedAnswers.length > 0 && (
          <div className="mt-1 text-xs font-medium text-emerald-700">
            인정 답안: {p.acceptedAnswers.join(', ')}
          </div>
        )}
      </div>
    );
  }

  if (type === 'MATCHING') {
    const p = payload as MatchingPayload;
    return (
      <div className="space-y-2">
        {p.pairs.map((pair, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50/70 px-4 py-2.5 text-sm font-bold text-emerald-950"
          >
            <span className="flex-1 text-left">{pair.left}</span>
            <span className="text-emerald-500">↔</span>
            <span className="flex-1 text-right">{pair.right}</span>
          </div>
        ))}
      </div>
    );
  }

  const p = payload as OrderingPayload;
  return (
    <div className="space-y-2">
      {p.items.map((item, idx) => (
        <div
          key={idx}
          className="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/70 px-4 py-2.5 text-sm font-bold text-emerald-950"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-xs font-black text-white">
            {idx + 1}
          </span>
          <span>{item}</span>
        </div>
      ))}
    </div>
  );
}
