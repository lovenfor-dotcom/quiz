import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export const config = {
  port: Number(process.env.PORT || 8098),
  nodeEnv: process.env.NODE_ENV || 'development',
  adminPassword: process.env.ADMIN_PASSWORD || 'quizneo1234',
  sessionSecret: process.env.SESSION_SECRET || 'quizneo-dev-secret-change-in-prod',
  dbPath: process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.resolve(rootDir, 'data/quizneo.db'),
  clientDistPath: path.resolve(rootDir, 'client/dist'),
};
