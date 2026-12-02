import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';

export const ADMIN_COOKIE_NAME = 'quizneo_admin';
const TOKEN_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function signToken(payload: string): string {
  const sig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function createAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', iat: Date.now() })
  ).toString('base64url');
  return signToken(payload);
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = signToken(payload).split('.')[1];
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      iat?: number;
    };
    if (decoded.role !== 'admin' || typeof decoded.iat !== 'number') return false;
    if (Date.now() - decoded.iat > TOKEN_MAX_AGE_MS) return false;
    return true;
  } catch {
    return false;
  }
}

export function verifyAdminPassword(password: string): boolean {
  const a = Buffer.from(password);
  const b = Buffer.from(config.adminPassword);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: '관리자 로그인이 필요합니다.' });
    return;
  }
  next();
}
