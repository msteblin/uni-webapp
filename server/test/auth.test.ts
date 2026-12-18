import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = await vi.hoisted(async () => (await import('./helpers.ts')).createQueryMock());
vi.mock('../src/db.ts', () => ({ pool: { query: db.query } }));

const { createSession, currentUser, deleteSession, hashPassword, identify, requireUser, verifyPassword } = await import(
  '../src/auth.ts'
);
const { HttpError } = await import('../src/errors.ts');

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const request = (headers: Record<string, string> = {}) => ({ headers }) as unknown as FastifyRequest;

beforeEach(() => db.reset());

describe('hashPassword / verifyPassword', () => {
  it('принимает верный пароль и отклоняет неверный', async () => {
    const stored = await hashPassword('secret123');
    expect(stored).toMatch(/^scrypt\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(await verifyPassword('secret123', stored)).toBe(true);
    expect(await verifyPassword('secret124', stored)).toBe(false);
  });

  it('использует случайную соль: одинаковые пароли дают разные хеши', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it('не падает на повреждённом или чужом формате хеша', async () => {
    expect(await verifyPassword('x', 'plain-text')).toBe(false);
    expect(await verifyPassword('x', 'bcrypt$abc$def')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$$')).toBe(false);
  });
});

describe('сессии', () => {
  it('хранит в базе только SHA-256 токена', async () => {
    const token = await createSession({ query: db.query } as never, 7);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [call] = db.calls('INSERT INTO sessions');
    expect(call!.params).toEqual([sha256(token), 7, 30]);
    expect(call!.params).not.toContain(token);
  });

  it('удаляет сессию по хешу токена', async () => {
    await deleteSession('abc');
    expect(db.calls('DELETE FROM sessions')[0]!.params).toEqual([sha256('abc')]);
  });
});

describe('identify', () => {
  it('без заголовка Authorization — гость, база не запрашивается', async () => {
    const req = request();
    await identify(req);
    expect(req.user).toBeNull();
    expect(req.token).toBeNull();
    expect(db.query).not.toHaveBeenCalled();
  });

  it('игнорирует заголовки не по схеме Bearer', async () => {
    const req = request({ authorization: 'Basic dXNlcjpwYXNz' });
    await identify(req);
    expect(req.user).toBeNull();
    expect(db.query).not.toHaveBeenCalled();
  });

  it('находит пользователя по действующему токену', async () => {
    db.on('FROM sessions', (params) => (params[0] === sha256('good') ? [{ id: 5, role: 'company' }] : []));
    const req = request({ authorization: 'Bearer good' });
    await identify(req);
    expect(req.user).toEqual({ id: 5, role: 'company' });
    expect(req.token).toBe('good');
    expect(db.calls('FROM sessions')[0]!.sql).toContain('expires_at > now()');
  });

  it('неизвестный или просроченный токен — гость', async () => {
    const req = request({ authorization: 'Bearer stale' });
    await identify(req);
    expect(req.user).toBeNull();
  });
});

describe('requireUser / currentUser', () => {
  it('без пользователя отвечает 401 с понятным сообщением', async () => {
    const req = { user: null } as FastifyRequest;
    await expect(requireUser(req, {} as FastifyReply)).rejects.toMatchObject({ statusCode: 401, message: 'Нужно войти в аккаунт' });
    expect(() => currentUser(req)).toThrow(HttpError);
  });

  it('возвращает пользователя, если он есть', async () => {
    const req = { user: { id: 1, role: 'freelancer' } } as FastifyRequest;
    await expect(requireUser(req, {} as FastifyReply)).resolves.toBeUndefined();
    expect(currentUser(req)).toEqual({ id: 1, role: 'freelancer' });
  });
});
