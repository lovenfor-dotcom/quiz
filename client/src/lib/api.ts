import type {
  Participant,
  Question,
  QuestionPayload,
  QuestionType,
  Session,
  SessionReport,
  SessionSettings,
} from '@quizneo/shared';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `요청 처리 중 오류가 발생했습니다. (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Public
  listActiveSessions: () => request<{ sessions: Session[] }>('/api/public/sessions'),
  getPublicSession: (id: string) => request<{ session: Session }>(`/api/public/sessions/${id}`),
  joinSession: (id: string, body: { studentNumber: string; studentName: string }) =>
    request<{ session: Session; participant: Participant }>(`/api/public/sessions/${id}/join`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Admin auth
  checkAdminAuth: () => request<{ authenticated: boolean }>('/api/admin/me'),
  loginAdmin: (password: string) =>
    request<{ authenticated: boolean }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logoutAdmin: () =>
    request<{ authenticated: boolean }>('/api/admin/logout', { method: 'POST' }),

  // Admin sessions
  listAdminSessions: (params?: { search?: string; activeOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.activeOnly) qs.set('activeOnly', 'true');
    const q = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ sessions: Session[] }>(`/api/admin/sessions${q}`);
  },
  createSession: (body: {
    title: string;
    targetQuestionCount: number;
    isActive: boolean;
    settings?: SessionSettings;
  }) =>
    request<{ session: Session }>('/api/admin/sessions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getAdminSession: (id: string) =>
    request<{ session: Session; participants: Participant[]; questions: Question[] }>(
      `/api/admin/sessions/${id}`
    ),
  updateSession: (
    id: string,
    patch: Partial<{
      title: string;
      targetQuestionCount: number;
      isActive: boolean;
      settings: SessionSettings;
    }>
  ) =>
    request<{ session: Session }>(`/api/admin/sessions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteSession: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/sessions/${id}`, { method: 'DELETE' }),
  duplicateSession: (id: string, title?: string) =>
    request<{ session: Session }>(`/api/admin/sessions/${id}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),

  // Admin questions
  addAdminQuestion: (
    sessionId: string,
    body: { type: QuestionType; prompt: string; payload: QuestionPayload }
  ) =>
    request<{ question: Question }>(`/api/admin/sessions/${sessionId}/questions`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateQuestion: (
    questionId: string,
    patch: Partial<{
      type: QuestionType;
      prompt: string;
      payload: QuestionPayload;
      isIncluded: boolean;
      timeLimitSec: number | null;
    }>
  ) =>
    request<{ question: Question }>(`/api/admin/questions/${questionId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteQuestion: (questionId: string) =>
    request<{ ok: boolean }>(`/api/admin/questions/${questionId}`, { method: 'DELETE' }),
  reorderQuestions: (
    sessionId: string,
    body: { mode: 'manual' | 'round_robin'; orderedIds?: string[] }
  ) =>
    request<{ questions: Question[] }>(`/api/admin/sessions/${sessionId}/questions/order`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  // Report
  getSessionReport: (sessionId: string) =>
    request<{ report: SessionReport }>(`/api/admin/sessions/${sessionId}/report`),
};
