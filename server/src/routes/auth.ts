import { Router } from 'express';
import { z } from 'zod';
import {
  ADMIN_COOKIE_NAME,
  createAdminToken,
  verifyAdminPassword,
  verifyAdminToken,
} from '../middleware/auth.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 15;
const MAX_TRACKED_IPS = 1000;

const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry) return { allowed: true };
  if (now >= entry.resetAt) {
    failedAttempts.delete(ip);
    return { allowed: true };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  if (failedAttempts.size >= MAX_TRACKED_IPS) {
    // Evict expired entries first, or oldest entry
    for (const [k, v] of failedAttempts.entries()) {
      if (now >= v.resetAt) failedAttempts.delete(k);
    }
    if (failedAttempts.size >= MAX_TRACKED_IPS) {
      const oldestKey = failedAttempts.keys().next().value;
      if (oldestKey) failedAttempts.delete(oldestKey);
    }
  }
  const existing = failedAttempts.get(ip);
  if (!existing || now >= existing.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function createAuthRouter(): Router {
  const router = Router();

  router.get('/me', (req, res) => {
    const token = req.cookies?.[ADMIN_COOKIE_NAME];
    res.json({ authenticated: verifyAdminToken(token) });
  });

  router.post('/login', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const limit = checkLoginRateLimit(ip);
    if (!limit.allowed) {
      res.status(429).json({
        error: `로그인 시도가 너무 많습니다. 약 ${Math.ceil((limit.retryAfterSec ?? 60) / 60)}분 후 다시 시도해주세요.`,
      });
      return;
    }

    const parsed = z.object({ password: z.string().min(1).max(200) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: '비밀번호를 입력해주세요.' });
      return;
    }
    if (!verifyAdminPassword(parsed.data.password)) {
      recordFailedLogin(ip);
      res.status(401).json({ error: '비밀번호가 일치하지 않습니다.' });
      return;
    }

    failedAttempts.delete(ip);
    const token = createAdminToken();
    res.cookie(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      path: '/',
    });
    res.json({ authenticated: true });
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
    res.json({ authenticated: false });
  });

  return router;
}
