import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { pool, type Db } from './db.ts';
import { HttpError } from './errors.ts';

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEY_LENGTH = 64;

/** Формат: scrypt$<соль base64>$<хеш base64> */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length);
  return timingSafeEqual(actual, expected);
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export async function createSession(db: Db, userId: number) {
  const token = randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [sha256(token), userId, config.sessionTtlDays],
  );
  return token;
}

export async function deleteSession(token: string) {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
}

export interface AuthUser {
  id: number;
  role: 'freelancer' | 'company';
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Пользователь по токену; null для гостя */
    user: AuthUser | null;
    token: string | null;
  }
}

function bearer(request: FastifyRequest) {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

/** onRequest-хук: определяет пользователя, но не требует входа */
export async function identify(request: FastifyRequest) {
  request.user = null;
  request.token = bearer(request);
  if (!request.token) return;
  const { rows } = await pool.query<AuthUser>(
    `SELECT u.id, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(request.token)],
  );
  request.user = rows[0] ?? null;
}

/** Хук preValidation для маршрутов, доступных только после входа: проверка идёт раньше разбора тела */
export async function requireUser(request: FastifyRequest, _reply: FastifyReply) {
  if (!request.user) throw new HttpError(401, 'Нужно войти в аккаунт');
}

/** Пользователь гарантированно есть после requireUser */
export function currentUser(request: FastifyRequest): AuthUser {
  if (!request.user) throw new HttpError(401, 'Нужно войти в аккаунт');
  return request.user;
}

/** Удаляет просроченные сессии; вызывается при старте */
export async function purgeExpiredSessions() {
  await pool.query('DELETE FROM sessions WHERE expires_at <= now()');
}
