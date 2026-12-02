import { z } from 'zod';
import { DEFAULT_TIME_LIMITS, QUESTION_TYPES } from './types.js';

export const questionTypeSchema = z.enum([
  'MULTIPLE_CHOICE',
  'OX',
  'INITIAL_SHORT',
  'MATCHING',
  'ORDERING',
]);

export const sessionSettingsSchema = z.object({
  allowedTypes: z.array(questionTypeSchema).min(1).default([...QUESTION_TYPES]),
  timeLimits: z
    .object({
      MULTIPLE_CHOICE: z.number().int().min(5).max(180),
      OX: z.number().int().min(5).max(180),
      INITIAL_SHORT: z.number().int().min(5).max(180),
      MATCHING: z.number().int().min(5).max(180),
      ORDERING: z.number().int().min(5).max(180),
    })
    .default(DEFAULT_TIME_LIMITS),
});

export const createSessionSchema = z.object({
  title: z.string().trim().min(1, '세션명을 입력해주세요.').max(100),
  targetQuestionCount: z.number().int().min(1).max(20).default(2),
  isActive: z.boolean().default(true),
  settings: sessionSettingsSchema.optional(),
});

export const updateSessionSchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  targetQuestionCount: z.number().int().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
  settings: sessionSettingsSchema.optional(),
});

export const studentJoinSchema = z.object({
  studentNumber: z
    .string()
    .trim()
    .regex(/^\d{4}$/, '학번은 숫자 4자리로 입력해주세요. (예: 1205)'),
  studentName: z.string().trim().min(1, '성명을 입력해주세요.').max(20),
});

export const multipleChoicePayloadSchema = z.object({
  choices: z.tuple([
    z.string().trim().min(1, '보기 1을 입력해주세요.').max(120),
    z.string().trim().min(1, '보기 2를 입력해주세요.').max(120),
    z.string().trim().min(1, '보기 3을 입력해주세요.').max(120),
    z.string().trim().min(1, '보기 4를 입력해주세요.').max(120),
  ]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});

export const oxPayloadSchema = z.object({
  correctAnswer: z.enum(['O', 'X']),
});

export const initialShortPayloadSchema = z.object({
  answer: z.string().trim().min(1, '정답을 입력해주세요.').max(60),
  acceptedAnswers: z.array(z.string().trim().min(1).max(60)).max(5).default([]),
  initialHint: z.string().trim().min(1, '초성 힌트를 입력해주세요.').max(60),
});

export const matchingPayloadSchema = z.object({
  pairs: z
    .array(
      z.object({
        left: z.string().trim().min(1, '왼쪽 항목을 입력해주세요.').max(80),
        right: z.string().trim().min(1, '오른쪽 항목을 입력해주세요.').max(80),
      })
    )
    .min(2, '최소 2쌍 이상 입력해주세요.')
    .max(4, '최대 4쌍까지 입력할 수 있습니다.'),
});

export const orderingPayloadSchema = z.object({
  items: z
    .array(z.string().trim().min(1, '항목을 입력해주세요.').max(80))
    .min(3, '최소 3개 이상 입력해주세요.')
    .max(5, '최대 5개까지 입력할 수 있습니다.'),
});

export const createQuestionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('MULTIPLE_CHOICE'),
    prompt: z.string().trim().min(1, '문제를 입력해주세요.').max(300),
    payload: multipleChoicePayloadSchema,
  }),
  z.object({
    type: z.literal('OX'),
    prompt: z.string().trim().min(1, '문제를 입력해주세요.').max(300),
    payload: oxPayloadSchema,
  }),
  z.object({
    type: z.literal('INITIAL_SHORT'),
    prompt: z.string().trim().min(1, '문제를 입력해주세요.').max(300),
    payload: initialShortPayloadSchema,
  }),
  z.object({
    type: z.literal('MATCHING'),
    prompt: z.string().trim().min(1, '문제를 입력해주세요.').max(300),
    payload: matchingPayloadSchema,
  }),
  z.object({
    type: z.literal('ORDERING'),
    prompt: z.string().trim().min(1, '문제를 입력해주세요.').max(300),
    payload: orderingPayloadSchema,
  }),
]);

export const submittedAnswerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('MULTIPLE_CHOICE'),
    selectedIndex: z.number().int().min(0).max(3),
  }),
  z.object({
    type: z.literal('OX'),
    selected: z.enum(['O', 'X']),
  }),
  z.object({
    type: z.literal('INITIAL_SHORT'),
    text: z.string().max(100),
  }),
  z.object({
    type: z.literal('MATCHING'),
    matches: z.array(
      z.object({
        left: z.string(),
        right: z.string(),
      })
    ),
  }),
  z.object({
    type: z.literal('ORDERING'),
    orderedItems: z.array(z.string()),
  }),
]);
