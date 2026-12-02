import { useState } from 'react';
import {
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  extractChosung,
  type InitialShortPayload,
  type MatchingPayload,
  type MultipleChoicePayload,
  type OrderingPayload,
  type OxPayload,
  type QuestionPayload,
  type QuestionType,
} from '@quizneo/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  GitCompareArrows,
  ListOrdered,
  Plus,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';

const TYPE_META: Record<
  QuestionType,
  { desc: string; color: string; icon: React.ComponentType<{ className?: string }> }
> = {
  MULTIPLE_CHOICE: {
    desc: '4개의 보기 중 정답 1개를 고르는 퀴즈',
    color: 'from-indigo-500 to-blue-600',
    icon: CheckCircle2,
  },
  OX: {
    desc: '맞으면 O, 틀리면 X를 고르는 빠른 퀴즈',
    color: 'from-sky-500 to-cyan-500',
    icon: Circle,
  },
  INITIAL_SHORT: {
    desc: '초성 힌트를 보고 정답을 직접 입력하는 퀴즈',
    color: 'from-amber-500 to-orange-500',
    icon: Type,
  },
  MATCHING: {
    desc: '서로 관련 있는 좌·우 항목을 짝짓는 퀴즈',
    color: 'from-emerald-500 to-teal-500',
    icon: GitCompareArrows,
  },
  ORDERING: {
    desc: '항목을 올바른 순서대로 배열하는 퀴즈',
    color: 'from-fuchsia-500 to-purple-600',
    icon: ListOrdered,
  },
};

export interface QuestionFormValue {
  type: QuestionType;
  prompt: string;
  payload: QuestionPayload;
}

export function QuestionForm({
  allowedTypes = QUESTION_TYPES,
  initialValue,
  submitLabel = '문항 제출하기',
  onSubmit,
  onCancel,
  submitting = false,
}: {
  allowedTypes?: QuestionType[];
  initialValue?: QuestionFormValue;
  submitLabel?: string;
  onSubmit: (val: QuestionFormValue) => void | Promise<void>;
  onCancel?: () => void;
  submitting?: boolean;
}) {
  const [selectedType, setSelectedType] = useState<QuestionType | null>(
    initialValue?.type ?? null
  );
  const [prompt, setPrompt] = useState(initialValue?.prompt ?? '');
  const [error, setError] = useState('');

  // Multiple Choice state
  const initMc =
    initialValue?.type === 'MULTIPLE_CHOICE'
      ? (initialValue.payload as MultipleChoicePayload)
      : null;
  const [choices, setChoices] = useState<[string, string, string, string]>(
    initMc?.choices ?? ['', '', '', '']
  );
  const [correctIndex, setCorrectIndex] = useState<0 | 1 | 2 | 3>(initMc?.correctIndex ?? 0);

  // OX state
  const initOx = initialValue?.type === 'OX' ? (initialValue.payload as OxPayload) : null;
  const [oxAnswer, setOxAnswer] = useState<'O' | 'X'>(initOx?.correctAnswer ?? 'O');

  // Initial Short state
  const initShort =
    initialValue?.type === 'INITIAL_SHORT'
      ? (initialValue.payload as InitialShortPayload)
      : null;
  const [shortAnswer, setShortAnswer] = useState(initShort?.answer ?? '');
  const [initialHint, setInitialHint] = useState(initShort?.initialHint ?? '');
  const [acceptedText, setAcceptedText] = useState(
    initShort?.acceptedAnswers?.join(', ') ?? ''
  );

  // Matching state
  const initMatch =
    initialValue?.type === 'MATCHING' ? (initialValue.payload as MatchingPayload) : null;
  const [pairs, setPairs] = useState<Array<{ left: string; right: string }>>(
    initMatch?.pairs ?? [
      { left: '', right: '' },
      { left: '', right: '' },
      { left: '', right: '' },
    ]
  );

  // Ordering state
  const initOrder =
    initialValue?.type === 'ORDERING' ? (initialValue.payload as OrderingPayload) : null;
  const [orderItems, setOrderItems] = useState<string[]>(initOrder?.items ?? ['', '', '']);

  const handleShortAnswerChange = (val: string) => {
    setShortAnswer(val);
    setInitialHint(extractChosung(val));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedType) return;
    if (!prompt.trim()) {
      setError('문제 내용을 입력해주세요.');
      return;
    }

    let payload: QuestionPayload;
    if (selectedType === 'MULTIPLE_CHOICE') {
      if (choices.some((c) => !c.trim())) {
        setError('4개의 보기를 모두 입력해주세요.');
        return;
      }
      payload = {
        choices: choices.map((c) => c.trim()) as [string, string, string, string],
        correctIndex,
      };
    } else if (selectedType === 'OX') {
      payload = { correctAnswer: oxAnswer };
    } else if (selectedType === 'INITIAL_SHORT') {
      if (!shortAnswer.trim()) {
        setError('정답을 입력해주세요.');
        return;
      }
      const hint = initialHint.trim() || extractChosung(shortAnswer.trim());
      const acceptedAnswers = acceptedText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      payload = {
        answer: shortAnswer.trim(),
        initialHint: hint,
        acceptedAnswers,
      };
    } else if (selectedType === 'MATCHING') {
      const cleaned = pairs.map((p) => ({ left: p.left.trim(), right: p.right.trim() }));
      if (cleaned.length < 2 || cleaned.some((p) => !p.left || !p.right)) {
        setError('모든 연결 쌍의 왼쪽·오른쪽 항목을 입력해주세요.');
        return;
      }
      const leftSet = new Set(cleaned.map((p) => p.left));
      if (leftSet.size !== cleaned.length) {
        setError('왼쪽 항목은 서로 다르게 입력해주세요.');
        return;
      }
      payload = { pairs: cleaned };
    } else {
      const cleaned = orderItems.map((i) => i.trim());
      if (cleaned.length < 3 || cleaned.some((i) => !i)) {
        setError('순서 항목을 모두 입력해주세요. (최소 3개)');
        return;
      }
      payload = { items: cleaned };
    }

    await onSubmit({ type: selectedType, prompt: prompt.trim(), payload });
  };

  // Step 1: Choose question format
  if (!selectedType) {
    return (
      <div className="space-y-4">
        <div className="text-center">
          <h3 className="text-xl font-black text-slate-900">어떤 형식의 문항을 만들까요?</h3>
          <p className="mt-1 text-sm text-slate-500">
            원하는 문항 유형을 터치하면 작성 화면으로 이동합니다.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {allowedTypes.map((type) => {
            const meta = TYPE_META[type];
            const Icon = meta.icon;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className="group flex items-center gap-4 rounded-3xl border-2 border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md active:scale-[0.98] cursor-pointer"
              >
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${meta.color} text-white shadow-md`}
                >
                  <Icon className="h-7 w-7" />
                </div>
                <div>
                  <div className="text-lg font-black text-slate-900">
                    {QUESTION_TYPE_LABELS[type]}
                  </div>
                  <div className="text-xs font-medium text-slate-500">{meta.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {onCancel && (
          <div className="pt-2 text-center">
            <button type="button" onClick={onCancel} className="btn-secondary">
              취소
            </button>
          </div>
        )}
      </div>
    );
  }

  // Step 2: Fill question form
  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <button
          type="button"
          onClick={() => {
            if (initialValue) {
              onCancel?.();
            } else {
              setSelectedType(null);
              setError('');
            }
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 active:bg-slate-200 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          {initialValue ? '돌아가기' : '유형 다시 선택'}
        </button>
        <span className="rounded-full bg-indigo-100 px-3.5 py-1 text-sm font-black text-indigo-700">
          {QUESTION_TYPE_LABELS[selectedType]}
        </span>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 border border-rose-200">
          {error}
        </div>
      )}

      {/* Question Prompt */}
      <div>
        <label className="mb-1.5 block text-sm font-bold text-slate-700">문제 내용</label>
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            selectedType === 'MATCHING'
              ? '예: 각 나라와 수도를 알맞게 연결하세요.'
              : selectedType === 'ORDERING'
                ? '예: 다음 역사적 사건을 일어난 순서대로 나열하세요.'
                : '문제를 명확하게 입력해주세요.'
          }
          className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50/50 px-4 py-3 text-base font-medium focus:border-indigo-500 focus:bg-white focus:outline-none"
        />
      </div>

      {/* Type-specific fields */}
      {selectedType === 'MULTIPLE_CHOICE' && (
        <div className="space-y-3">
          <label className="block text-sm font-bold text-slate-700">
            보기 입력 (정답 보기를 터치해 선택하세요)
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => {
              const isCorrect = correctIndex === idx;
              return (
                <div
                  key={idx}
                  className={`flex items-center gap-2 rounded-2xl border-2 p-2.5 transition ${
                    isCorrect
                      ? 'border-emerald-500 bg-emerald-50/70'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCorrectIndex(idx as 0 | 1 | 2 | 3)}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black transition cursor-pointer ${
                      isCorrect
                        ? 'bg-emerald-500 text-white shadow'
                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                    }`}
                    title="정답으로 선택"
                  >
                    {isCorrect ? '✓' : idx + 1}
                  </button>
                  <input
                    type="text"
                    value={choices[idx]}
                    onChange={(e) => {
                      const next = [...choices] as [string, string, string, string];
                      next[idx] = e.target.value;
                      setChoices(next);
                    }}
                    placeholder={`보기 ${idx + 1}`}
                    className="w-full bg-transparent px-1 py-1.5 text-base font-medium focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedType === 'OX' && (
        <div className="space-y-2">
          <label className="block text-sm font-bold text-slate-700">정답 선택</label>
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setOxAnswer('O')}
              className={`flex h-24 items-center justify-center rounded-3xl border-4 text-4xl font-black transition cursor-pointer ${
                oxAnswer === 'O'
                  ? 'border-sky-500 bg-sky-500 text-white shadow-lg shadow-sky-200'
                  : 'border-slate-200 bg-white text-sky-500 hover:bg-sky-50'
              }`}
            >
              O
            </button>
            <button
              type="button"
              onClick={() => setOxAnswer('X')}
              className={`flex h-24 items-center justify-center rounded-3xl border-4 text-4xl font-black transition cursor-pointer ${
                oxAnswer === 'X'
                  ? 'border-rose-500 bg-rose-500 text-white shadow-lg shadow-rose-200'
                  : 'border-slate-200 bg-white text-rose-500 hover:bg-rose-50'
              }`}
            >
              X
            </button>
          </div>
        </div>
      )}

      {selectedType === 'INITIAL_SHORT' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">정답</label>
              <input
                type="text"
                value={shortAnswer}
                onChange={(e) => handleShortAnswerChange(e.target.value)}
                placeholder="예: 광합성"
                className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-base font-bold focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 flex items-center gap-1 text-sm font-bold text-slate-700">
                <Sparkles className="h-4 w-4 text-amber-500" />
                초성 힌트 (자동 생성·수정 가능)
              </label>
              <input
                type="text"
                value={initialHint}
                onChange={(e) => setInitialHint(e.target.value)}
                placeholder="예: ㄱㅎㅅ"
                className="w-full rounded-2xl border-2 border-amber-200 bg-amber-50/50 px-4 py-3 text-base font-black tracking-widest text-amber-800 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">
              추가 허용 정답 (선택 사항, 쉼표로 구분)
            </label>
            <input
              type="text"
              value={acceptedText}
              onChange={(e) => setAcceptedText(e.target.value)}
              placeholder="예: 광합성작용, 빛합성"
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-base focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      )}

      {selectedType === 'MATCHING' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold text-slate-700">
              연결할 쌍 입력 (2~4쌍, 풀이 시 오른쪽은 자동 섞임)
            </label>
            {pairs.length < 4 && (
              <button
                type="button"
                onClick={() => setPairs([...pairs, { left: '', right: '' }])}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 active:bg-emerald-200 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> 쌍 추가
              </button>
            )}
          </div>
          <div className="space-y-3">
            {pairs.map((pair, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
              >
                <div className="flex items-center justify-between sm:contents">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-xs font-black text-emerald-700">
                    {idx + 1}
                  </span>
                  {pairs.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPairs(pairs.filter((_, i) => i !== idx))}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-500 sm:order-last cursor-pointer"
                      aria-label="쌍 삭제"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={pair.left}
                  onChange={(e) => {
                    const next = [...pairs];
                    next[idx] = { ...next[idx], left: e.target.value };
                    setPairs(next);
                  }}
                  placeholder="왼쪽 항목"
                  className="min-w-0 flex-1 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-base font-medium focus:border-emerald-500 focus:outline-none"
                />
                <span className="hidden font-black text-slate-400 sm:inline">↔</span>
                <input
                  type="text"
                  value={pair.right}
                  onChange={(e) => {
                    const next = [...pairs];
                    next[idx] = { ...next[idx], right: e.target.value };
                    setPairs(next);
                  }}
                  placeholder="짝이 되는 항목"
                  className="min-w-0 flex-1 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-base font-medium focus:border-emerald-500 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedType === 'ORDERING' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold text-slate-700">
              올바른 순서대로 입력 (3~5개, 풀이 시 자동 섞임)
            </label>
            {orderItems.length < 5 && (
              <button
                type="button"
                onClick={() => setOrderItems([...orderItems, ''])}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-fuchsia-50 px-3.5 py-2 text-xs font-bold text-fuchsia-700 hover:bg-fuchsia-100 active:bg-fuchsia-200 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> 단계 추가
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {orderItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fuchsia-100 text-xs font-black text-fuchsia-700">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={item}
                  onChange={(e) => {
                    const next = [...orderItems];
                    next[idx] = e.target.value;
                    setOrderItems(next);
                  }}
                  placeholder={`${idx + 1}번째 순서 항목`}
                  className="min-w-0 flex-1 rounded-xl border-2 border-slate-200 px-3.5 py-2.5 text-base font-medium focus:border-fuchsia-500 focus:outline-none"
                />
                {orderItems.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setOrderItems(orderItems.filter((_, i) => i !== idx))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-500 cursor-pointer"
                    aria-label="단계 삭제"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            취소
          </button>
        )}
        <button type="submit" disabled={submitting} className="btn-primary px-7 text-base">
          {submitting ? '저장 중...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
