import { normalizeShortAnswer } from './hangul.js';
import type {
  InitialShortPayload,
  MatchingPayload,
  MultipleChoicePayload,
  OrderingPayload,
  OxPayload,
  QuestionPayload,
  QuestionType,
  SubmittedAnswer,
} from './types.js';

export function gradeAnswer(
  type: QuestionType,
  payload: QuestionPayload,
  submitted: SubmittedAnswer
): boolean {
  if (submitted.type !== type) return false;

  switch (type) {
    case 'MULTIPLE_CHOICE': {
      const p = payload as MultipleChoicePayload;
      const s = submitted as Extract<SubmittedAnswer, { type: 'MULTIPLE_CHOICE' }>;
      return s.selectedIndex === p.correctIndex;
    }
    case 'OX': {
      const p = payload as OxPayload;
      const s = submitted as Extract<SubmittedAnswer, { type: 'OX' }>;
      return s.selected === p.correctAnswer;
    }
    case 'INITIAL_SHORT': {
      const p = payload as InitialShortPayload;
      const s = submitted as Extract<SubmittedAnswer, { type: 'INITIAL_SHORT' }>;
      const normalized = normalizeShortAnswer(s.text);
      if (!normalized) return false;
      const validSet = new Set([
        normalizeShortAnswer(p.answer),
        ...(p.acceptedAnswers || []).map(normalizeShortAnswer),
      ]);
      return validSet.has(normalized);
    }
    case 'MATCHING': {
      const p = payload as MatchingPayload;
      const s = submitted as Extract<SubmittedAnswer, { type: 'MATCHING' }>;
      if (s.matches.length !== p.pairs.length) return false;
      const expectedMap = new Map(p.pairs.map((pair) => [pair.left, pair.right]));
      const seenLeft = new Set<string>();
      for (const m of s.matches) {
        if (seenLeft.has(m.left)) return false;
        seenLeft.add(m.left);
        if (expectedMap.get(m.left) !== m.right) return false;
      }
      return seenLeft.size === p.pairs.length;
    }
    case 'ORDERING': {
      const p = payload as OrderingPayload;
      const s = submitted as Extract<SubmittedAnswer, { type: 'ORDERING' }>;
      if (s.orderedItems.length !== p.items.length) return false;
      return p.items.every((item, idx) => s.orderedItems[idx] === item);
    }
  }
}

export function calculateScore(params: {
  isCorrect: boolean;
  responseTimeMs: number;
  timeLimitSec: number;
  newStreak: number;
}): number {
  const { isCorrect, responseTimeMs, timeLimitSec, newStreak } = params;
  if (!isCorrect) return 0;

  const baseScore = 1000;
  const totalMs = Math.max(1000, timeLimitSec * 1000);
  const remainingMs = Math.max(0, totalMs - Math.max(0, responseTimeMs));
  const speedBonus = Math.round(500 * (remainingMs / totalMs));

  let streakBonus = 0;
  if (newStreak >= 4) streakBonus = 300;
  else if (newStreak === 3) streakBonus = 200;
  else if (newStreak === 2) streakBonus = 100;

  return baseScore + speedBonus + streakBonus;
}
