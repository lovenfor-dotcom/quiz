import { Router } from 'express';
import { studentJoinSchema } from '@quizneo/shared';
import { repository } from '../db/repository.js';
import type { QuizSocketManager } from '../socket/manager.js';

export function createPublicRouter(socketManager: QuizSocketManager): Router {
  const router = Router();

  router.get('/sessions', (_req, res) => {
    const sessions = repository.listSessions({ activeOnly: true });
    res.json({ sessions });
  });

  router.get('/sessions/:id', (req, res) => {
    const session = repository.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    res.json({ session });
  });

  router.post('/sessions/:id/join', (req, res) => {
    const session = repository.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: '세션을 찾을 수 없습니다.' });
      return;
    }
    if (!session.isActive) {
      res.status(403).json({ error: '현재 비활성화(OFF)된 세션입니다. 선생님께 문의해주세요.' });
      return;
    }

    const parsed = studentJoinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || '학번과 성명을 확인해주세요.',
      });
      return;
    }

    const participant = repository.findOrCreateParticipant(
      session.id,
      parsed.data.studentNumber,
      parsed.data.studentName
    );
    socketManager.notifyAdminUpdate(session.id);

    res.json({ session, participant });
  });

  return router;
}
