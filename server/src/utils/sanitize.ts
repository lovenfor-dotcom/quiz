import type {
  InitialShortPayload,
  MatchingPayload,
  MultipleChoicePayload,
  OrderingPayload,
  Question,
  SanitizedQuestionPayload,
} from '@quizneo/shared';
import { fisherYatesShuffle } from './shuffle.js';

export function sanitizeQuestionPayload(question: Question): SanitizedQuestionPayload {
  switch (question.type) {
    case 'MULTIPLE_CHOICE': {
      const p = question.payload as MultipleChoicePayload;
      return { choices: p.choices };
    }
    case 'OX': {
      return { options: ['O', 'X'] };
    }
    case 'INITIAL_SHORT': {
      const p = question.payload as InitialShortPayload;
      return {
        initialHint: p.initialHint,
        answerLength: p.answer.replace(/\s+/g, '').length,
      };
    }
    case 'MATCHING': {
      const p = question.payload as MatchingPayload;
      const leftItems = p.pairs.map((pair) => pair.left);
      let rightItems = fisherYatesShuffle(p.pairs.map((pair) => pair.right));
      // Ensure rightItems isn't identical to original order when > 1 pairs
      if (
        p.pairs.length > 1 &&
        rightItems.every((item, idx) => item === p.pairs[idx].right)
      ) {
        rightItems = [...rightItems.slice(1), rightItems[0]];
      }
      return { leftItems, rightItems };
    }
    case 'ORDERING': {
      const p = question.payload as OrderingPayload;
      let shuffledItems = fisherYatesShuffle(p.items);
      if (
        p.items.length > 1 &&
        shuffledItems.every((item, idx) => item === p.items[idx])
      ) {
        shuffledItems = [...shuffledItems.slice(1), shuffledItems[0]];
      }
      return { shuffledItems };
    }
  }
}
