import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config.js';
import { closeDb, getDb } from './db/database.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createPublicRouter } from './routes/public.js';
import { QuizSocketManager } from './socket/manager.js';

// Initialize SQLite database on startup
getDb();

if (config.nodeEnv === 'production') {
  if (config.adminPassword === 'quizneo1234') {
    console.warn('[QuizNeo] WARNING: ADMIN_PASSWORD is using the default value. Please change it in .env.');
  }
  if (config.sessionSecret === 'quizneo-dev-secret-change-in-prod') {
    console.warn('[QuizNeo] WARNING: SESSION_SECRET is using the default value. Please change it in .env.');
  }
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const httpServer = http.createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: config.nodeEnv === 'development' ? true : false,
    credentials: true,
  },
});

const socketManager = new QuizSocketManager(io);

// Security HTTP headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use(
  cors({
    origin: config.nodeEnv === 'development' ? true : false,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'quizneo', port: config.port });
});

app.use('/api/admin', createAuthRouter());
app.use('/api/admin', createAdminRouter(socketManager));
app.use('/api/public', createPublicRouter(socketManager));

// Serve built React frontend in production (single-container NAS deployment)
if (fs.existsSync(config.clientDistPath)) {
  app.use(
    express.static(config.clientDistPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Service-Worker-Allowed', '/');
        } else if (filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next();
      return;
    }
    res.sendFile(path.join(config.clientDistPath, 'index.html'));
  });
}

httpServer.listen(config.port, '0.0.0.0', () => {
  console.log(`[QuizNeo] Server listening on http://0.0.0.0:${config.port}`);
});

function gracefulShutdown(signal: string): void {
  console.log(`[QuizNeo] Received ${signal}, shutting down cleanly...`);
  io.close(() => {
    httpServer.close(() => {
      closeDb();
      process.exit(0);
    });
  });
  setTimeout(() => {
    closeDb();
    process.exit(1);
  }, 5000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
