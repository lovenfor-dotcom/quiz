import type { Question } from '@quizneo/shared';

export function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Round-robin balanced shuffle by author:
 * 1) Group questions by authorParticipantId (teacher-authored questions grouped under '__teacher__').
 * 2) Shuffle each author's own questions internally.
 * 3) For each round (0, 1, 2...), shuffle the order of authors who still have questions,
 *    avoiding placing the same author twice in a row at round boundaries when possible.
 */
export function roundRobinAuthorShuffle(questions: Question[]): Question[] {
  if (questions.length <= 1) return [...questions];

  const byAuthor = new Map<string, Question[]>();
  for (const q of questions) {
    const key = q.authorParticipantId ?? '__teacher__';
    const list = byAuthor.get(key) ?? [];
    list.push(q);
    byAuthor.set(key, list);
  }

  for (const [key, list] of byAuthor.entries()) {
    byAuthor.set(key, fisherYatesShuffle(list));
  }

  const result: Question[] = [];
  let lastAuthorKey: string | null = null;

  while (true) {
    const remainingKeys = Array.from(byAuthor.keys()).filter(
      (k) => (byAuthor.get(k)?.length ?? 0) > 0
    );
    if (remainingKeys.length === 0) break;

    const roundOrder = fisherYatesShuffle(remainingKeys);
    if (roundOrder.length > 1 && roundOrder[0] === lastAuthorKey) {
      // Swap first element with another to prevent back-to-back same author
      const swapIdx = 1 + Math.floor(Math.random() * (roundOrder.length - 1));
      [roundOrder[0], roundOrder[swapIdx]] = [roundOrder[swapIdx], roundOrder[0]];
    }

    for (const key of roundOrder) {
      const list = byAuthor.get(key)!;
      const next = list.shift();
      if (next) {
        result.push(next);
        lastAuthorKey = key;
      }
    }
  }

  return result;
}
