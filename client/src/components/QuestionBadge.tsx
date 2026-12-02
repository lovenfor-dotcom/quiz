import { QUESTION_TYPE_LABELS, type QuestionType } from '@quizneo/shared';

const TYPE_STYLES: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  OX: 'bg-sky-100 text-sky-700 border-sky-200',
  INITIAL_SHORT: 'bg-amber-100 text-amber-800 border-amber-200',
  MATCHING: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  ORDERING: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200',
};

export function QuestionBadge({ type, className = '' }: { type: QuestionType; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${TYPE_STYLES[type]} ${className}`}
    >
      {QUESTION_TYPE_LABELS[type]}
    </span>
  );
}
