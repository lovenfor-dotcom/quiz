import { useEffect, useState } from 'react';
import type {
  ActiveQuestionView,
  SanitizedInitialShortPayload,
  SanitizedMatchingPayload,
  SanitizedMultipleChoicePayload,
  SanitizedOrderingPayload,
  SubmittedAnswer,
} from '@quizneo/shared';
import { ArrowDown, ArrowUp, Check, RotateCcw, Send } from 'lucide-react';

const MC_COLORS = [
  'bg-rose-500 hover:bg-rose-600 shadow-rose-200',
  'bg-sky-500 hover:bg-sky-600 shadow-sky-200',
  'bg-amber-500 hover:bg-amber-600 shadow-amber-200',
  'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-200',
];

const PAIR_BADGE_COLORS = [
  'bg-indigo-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white',
];

interface OrderEntry {
  id: number;
  text: string;
}

export function QuestionPlayer({
  question,
  disabled,
  onSubmit,
}: {
  question: ActiveQuestionView;
  disabled: boolean;
  onSubmit: (answer: SubmittedAnswer) => void;
}) {
  // INITIAL_SHORT state
  const [shortText, setShortText] = useState('');

  // MATCHING state: bidirectional tap-to-match (left->right or right->left)
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});

  // ORDERING state (unique id per entry prevents key collision on duplicate text)
  const [ordered, setOrdered] = useState<OrderEntry[]>([]);

  useEffect(() => {
    setShortText('');
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatches({});
    if (question.type === 'ORDERING') {
      const p = question.payload as SanitizedOrderingPayload;
      setOrdered(p.shuffledItems.map((text, idx) => ({ id: idx, text })));
    } else {
      setOrdered([]);
    }
  }, [question.id, question.type, question.payload]);

  if (question.type === 'MULTIPLE_CHOICE') {
    const p = question.payload as SanitizedMultipleChoicePayload;
    return (
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {p.choices.map((choice, idx) => (
          <button
            key={idx}
            type="button"
            disabled={disabled}
            onClick={() => onSubmit({ type: 'MULTIPLE_CHOICE', selectedIndex: idx })}
            className={`flex min-h-[80px] w-full select-none items-center gap-4 rounded-3xl p-5 text-left text-white shadow-lg transition active:scale-[0.97] disabled:opacity-50 cursor-pointer ${MC_COLORS[idx]}`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/25 text-lg font-black">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1 break-words text-lg font-bold leading-snug sm:text-xl">
              {choice}
            </span>
          </button>
        ))}
      </div>
    );
  }

  if (question.type === 'OX') {
    return (
      <div className="grid grid-cols-2 gap-4">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSubmit({ type: 'OX', selected: 'O' })}
          className="flex h-36 select-none flex-col items-center justify-center rounded-3xl bg-sky-500 text-white shadow-xl shadow-sky-200 transition hover:bg-sky-600 active:scale-[0.97] disabled:opacity-50 cursor-pointer sm:h-48"
        >
          <span className="text-6xl font-black leading-none sm:text-7xl">O</span>
          <span className="mt-2 text-sm font-bold opacity-90">맞다</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSubmit({ type: 'OX', selected: 'X' })}
          className="flex h-36 select-none flex-col items-center justify-center rounded-3xl bg-rose-500 text-white shadow-xl shadow-rose-200 transition hover:bg-rose-600 active:scale-[0.97] disabled:opacity-50 cursor-pointer sm:h-48"
        >
          <span className="text-6xl font-black leading-none sm:text-7xl">X</span>
          <span className="mt-2 text-sm font-bold opacity-90">틀리다</span>
        </button>
      </div>
    );
  }

  if (question.type === 'INITIAL_SHORT') {
    const p = question.payload as SanitizedInitialShortPayload;
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!shortText.trim() || disabled) return;
          onSubmit({ type: 'INITIAL_SHORT', text: shortText.trim() });
        }}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-center justify-center gap-2 py-2">
          {Array.from(p.initialHint).map((ch, idx) =>
            ch === ' ' ? (
              <span key={idx} className="w-3 sm:w-4" />
            ) : (
              <span
                key={idx}
                className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-50 text-2xl font-black text-amber-800 shadow-sm sm:h-16 sm:w-16 sm:text-3xl"
              >
                {ch}
              </span>
            )
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={shortText}
            disabled={disabled}
            onChange={(e) => setShortText(e.target.value)}
            placeholder="정답을 입력하세요..."
            enterKeyHint="send"
            className="min-w-0 flex-1 rounded-2xl border-2 border-indigo-200 bg-white px-5 py-4 text-center text-xl font-bold focus:border-indigo-500 focus:outline-none sm:text-left"
          />
          <button
            type="submit"
            disabled={disabled || !shortText.trim()}
            className="btn-primary min-h-[56px] py-4 px-8 text-lg"
          >
            <Send className="h-5 w-5" />
            제출하기
          </button>
        </div>
      </form>
    );
  }

  if (question.type === 'MATCHING') {
    const p = question.payload as SanitizedMatchingPayload;
    const leftList = p.leftItems;
    const rightList = p.rightItems;

    const getLeftPairIndex = (left: string) => {
      const keys = Object.keys(matches);
      return keys.indexOf(left);
    };

    const getRightPairIndex = (right: string) => {
      const entry = Object.entries(matches).find(([, r]) => r === right);
      if (!entry) return -1;
      return Object.keys(matches).indexOf(entry[0]);
    };

    const pairItems = (left: string, right: string) => {
      const next = { ...matches };
      for (const [k, v] of Object.entries(next)) {
        if (v === right) delete next[k];
      }
      next[left] = right;
      setMatches(next);
      setSelectedLeft(null);
      setSelectedRight(null);
    };

    const handleLeftTap = (left: string) => {
      if (disabled) return;
      if (selectedRight) {
        pairItems(left, selectedRight);
        return;
      }
      if (matches[left]) {
        const next = { ...matches };
        delete next[left];
        setMatches(next);
        setSelectedLeft(left);
        return;
      }
      setSelectedLeft(selectedLeft === left ? null : left);
    };

    const handleRightTap = (right: string) => {
      if (disabled) return;
      if (selectedLeft) {
        pairItems(selectedLeft, right);
        return;
      }
      const existing = Object.entries(matches).find(([, r]) => r === right);
      if (existing) {
        const next = { ...matches };
        delete next[existing[0]];
        setMatches(next);
        setSelectedRight(right);
        return;
      }
      setSelectedRight(selectedRight === right ? null : right);
    };

    const allMatched = Object.keys(matches).length === leftList.length;

    return (
      <div className="space-y-4">
        <p className="text-center text-sm font-bold text-slate-500">
          {selectedLeft
            ? `'${selectedLeft}'와 짝이 되는 오른쪽 항목을 터치하세요!`
            : selectedRight
              ? `'${selectedRight}'와 짝이 되는 왼쪽 항목을 터치하세요!`
              : '왼쪽과 오른쪽에서 짝이 되는 항목을 하나씩 터치해 연결하세요!'}
        </p>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-5">
          {/* Left column */}
          <div className="min-w-0 space-y-2.5">
            {leftList.map((left) => {
              const pairIdx = getLeftPairIndex(left);
              const isSelected = selectedLeft === left;
              return (
                <button
                  key={left}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleLeftTap(left)}
                  className={`flex min-h-[64px] w-full select-none items-center justify-between gap-2 rounded-2xl border-2 px-3 py-3 text-left font-bold transition active:scale-[0.98] sm:px-4 cursor-pointer ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50 ring-4 ring-indigo-100'
                      : pairIdx >= 0
                        ? 'border-emerald-400 bg-emerald-50/70'
                        : selectedRight
                          ? 'border-indigo-300 bg-white hover:bg-indigo-50/50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span className="min-w-0 flex-1 break-words text-sm leading-snug sm:text-base">
                    {left}
                  </span>
                  {pairIdx >= 0 && (
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                        PAIR_BADGE_COLORS[pairIdx % PAIR_BADGE_COLORS.length]
                      }`}
                    >
                      {pairIdx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right column */}
          <div className="min-w-0 space-y-2.5">
            {rightList.map((right) => {
              const pairIdx = getRightPairIndex(right);
              const isSelected = selectedRight === right;
              return (
                <button
                  key={right}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRightTap(right)}
                  className={`flex min-h-[64px] w-full select-none items-center justify-between gap-2 rounded-2xl border-2 px-3 py-3 text-left font-bold transition active:scale-[0.98] sm:px-4 cursor-pointer ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50 ring-4 ring-indigo-100'
                      : pairIdx >= 0
                        ? 'border-emerald-400 bg-emerald-50/70'
                        : selectedLeft
                          ? 'border-indigo-300 bg-white hover:bg-indigo-50/50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  {pairIdx >= 0 && (
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                        PAIR_BADGE_COLORS[pairIdx % PAIR_BADGE_COLORS.length]
                      }`}
                    >
                      {pairIdx + 1}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 break-words text-sm leading-snug sm:text-base">
                    {right}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            disabled={disabled || (Object.keys(matches).length === 0 && !selectedLeft && !selectedRight)}
            onClick={() => {
              setMatches({});
              setSelectedLeft(null);
              setSelectedRight(null);
            }}
            className="btn-secondary min-h-[48px] py-2.5 text-sm"
          >
            <RotateCcw className="h-4 w-4" /> 초기화
          </button>
          <button
            type="button"
            disabled={disabled || !allMatched}
            onClick={() =>
              onSubmit({
                type: 'MATCHING',
                matches: Object.entries(matches).map(([left, right]) => ({ left, right })),
              })
            }
            className="btn-primary min-h-[48px] px-7 py-3 text-base"
          >
            <Check className="h-5 w-5" /> 연결 제출하기
          </button>
        </div>
      </div>
    );
  }

  // ORDERING
  const moveItem = (index: number, dir: -1 | 1) => {
    if (disabled) return;
    const target = index + dir;
    if (target < 0 || target >= ordered.length) return;
    const next = [...ordered];
    [next[index], next[target]] = [next[target], next[index]];
    setOrdered(next);
  };

  return (
    <div className="space-y-4">
      <p className="text-center text-sm font-bold text-slate-500">
        위/아래 화살표를 터치해 올바른 순서대로 정렬한 뒤 제출하세요!
      </p>

      <div className="space-y-2.5">
        {ordered.map((entry, idx) => (
          <div
            key={entry.id}
            className="flex select-none items-center gap-3 rounded-2xl border-2 border-fuchsia-200 bg-white p-3 shadow-sm"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-600 text-lg font-black text-white">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1 break-words text-base font-bold text-slate-800 sm:text-lg">
              {entry.text}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={disabled || idx === 0}
                onClick={() => moveItem(idx, -1)}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-fuchsia-100 hover:text-fuchsia-700 active:bg-fuchsia-200 disabled:opacity-30 cursor-pointer"
                aria-label="위로 이동"
              >
                <ArrowUp className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={disabled || idx === ordered.length - 1}
                onClick={() => moveItem(idx, 1)}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-fuchsia-100 hover:text-fuchsia-700 active:bg-fuchsia-200 disabled:opacity-30 cursor-pointer"
                aria-label="아래로 이동"
              >
                <ArrowDown className="h-5 w-5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onSubmit({ type: 'ORDERING', orderedItems: ordered.map((e) => e.text) })
          }
          className="btn-primary min-h-[52px] px-8 py-3.5 text-base"
        >
          <Check className="h-5 w-5" /> 순서 제출하기
        </button>
      </div>
    </div>
  );
}
