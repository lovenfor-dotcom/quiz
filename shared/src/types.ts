export type QuestionType =
  | 'MULTIPLE_CHOICE'
  | 'OX'
  | 'INITIAL_SHORT'
  | 'MATCHING'
  | 'ORDERING';

export const QUESTION_TYPES: QuestionType[] = [
  'MULTIPLE_CHOICE',
  'OX',
  'INITIAL_SHORT',
  'MATCHING',
  'ORDERING',
];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: '4지선다',
  OX: 'OX 퀴즈',
  INITIAL_SHORT: '초성 힌트 주관식',
  MATCHING: '짝맞추기 연결',
  ORDERING: '순서 배열',
};

export const DEFAULT_TIME_LIMITS: Record<QuestionType, number> = {
  OX: 15,
  MULTIPLE_CHOICE: 25,
  INITIAL_SHORT: 25,
  MATCHING: 35,
  ORDERING: 35,
};

export type SessionStatus =
  | 'AUTHORING'
  | 'CHALLENGE_READY'
  | 'QUESTION_ACTIVE'
  | 'QUESTION_RESULT'
  | 'LEADERBOARD'
  | 'FINISHED';

export interface SessionSettings {
  allowedTypes: QuestionType[];
  timeLimits: Record<QuestionType, number>;
}

export interface Session {
  id: string;
  title: string;
  isActive: boolean;
  status: SessionStatus;
  targetQuestionCount: number;
  settings: SessionSettings;
  currentQuestionIndex: number;
  createdAt: string;
  updatedAt: string;
  // Computed fields for list views
  participantCount?: number;
  questionCount?: number;
  includedQuestionCount?: number;
}

export interface Participant {
  id: string;
  sessionId: string;
  studentNumber: string;
  studentName: string;
  totalScore: number;
  currentStreak: number;
  isConnected: boolean;
  joinedAt: string;
  submittedQuestionCount?: number;
}

export interface MultipleChoicePayload {
  choices: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

export interface OxPayload {
  correctAnswer: 'O' | 'X';
}

export interface InitialShortPayload {
  answer: string;
  acceptedAnswers: string[];
  initialHint: string;
}

export interface MatchingPair {
  left: string;
  right: string;
}

export interface MatchingPayload {
  pairs: MatchingPair[];
}

export interface OrderingPayload {
  items: string[];
}

export type QuestionPayload =
  | MultipleChoicePayload
  | OxPayload
  | InitialShortPayload
  | MatchingPayload
  | OrderingPayload;

export interface Question {
  id: string;
  sessionId: string;
  authorParticipantId: string | null;
  authorName: string;
  authorStudentNumber: string | null;
  type: QuestionType;
  prompt: string;
  payload: QuestionPayload;
  isIncluded: boolean;
  orderIndex: number;
  timeLimitSec: number | null;
  createdAt: string;
}

// Sanitized payloads sent to students during QUESTION_ACTIVE (no answers leaked!)
export interface SanitizedMultipleChoicePayload {
  choices: [string, string, string, string];
}

export interface SanitizedOxPayload {
  options: ['O', 'X'];
}

export interface SanitizedInitialShortPayload {
  initialHint: string;
  answerLength: number;
}

export interface SanitizedMatchingPayload {
  leftItems: string[];
  rightItems: string[]; // shuffled order
}

export interface SanitizedOrderingPayload {
  shuffledItems: string[];
}

export type SanitizedQuestionPayload =
  | SanitizedMultipleChoicePayload
  | SanitizedOxPayload
  | SanitizedInitialShortPayload
  | SanitizedMatchingPayload
  | SanitizedOrderingPayload;

export interface ActiveQuestionView {
  id: string;
  index: number;
  totalQuestions: number;
  type: QuestionType;
  prompt: string;
  authorName: string;
  payload: SanitizedQuestionPayload;
  timeLimitSec: number;
  startedAt: number;
  endsAt: number;
}

export type SubmittedAnswer =
  | { type: 'MULTIPLE_CHOICE'; selectedIndex: number }
  | { type: 'OX'; selected: 'O' | 'X' }
  | { type: 'INITIAL_SHORT'; text: string }
  | { type: 'MATCHING'; matches: Array<{ left: string; right: string }> }
  | { type: 'ORDERING'; orderedItems: string[] };

export interface LeaderboardEntry {
  rank: number;
  participantId: string;
  studentNumber: string;
  studentName: string;
  totalScore: number;
  currentStreak: number;
  correctCount: number;
  totalAnswered: number;
  avgResponseTimeMs: number;
}

export interface QuestionResultSummary {
  questionId: string;
  index: number;
  totalQuestions: number;
  type: QuestionType;
  prompt: string;
  authorName: string;
  payload: QuestionPayload; // Now revealed!
  totalParticipants: number;
  submittedCount: number;
  correctCount: number;
  choiceDistribution?: number[]; // for MC (4 items) or OX (2 items: [O, X])
  topScorersThisRound: Array<{
    participantId: string;
    studentName: string;
    scoreEarned: number;
    responseTimeMs: number;
  }>;
}

export interface PersonalAnswerFeedback {
  questionId: string;
  isCorrect: boolean;
  scoreEarned: number;
  totalScore: number;
  currentStreak: number;
  rank: number;
  totalParticipants: number;
}

export interface SessionStateSync {
  session: Session;
  participant?: Participant;
  myQuestions?: Question[];
  activeQuestion?: ActiveQuestionView | null;
  hasSubmittedCurrent?: boolean;
  questionResult?: QuestionResultSummary | null;
  personalFeedback?: PersonalAnswerFeedback | null;
  leaderboard?: LeaderboardEntry[];
  submissionCount?: { submitted: number; total: number };
}

export interface SessionReport {
  session: Session;
  leaderboard: LeaderboardEntry[];
  questions: Array<{
    id: string;
    orderIndex: number;
    type: QuestionType;
    prompt: string;
    authorName: string;
    authorStudentNumber: string | null;
    isIncluded: boolean;
    payload: QuestionPayload;
    answeredCount: number;
    correctCount: number;
    accuracyPercent: number;
  }>;
}
