import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { listingRow } from './helpers.ts';

const db = await vi.hoisted(async () => {
  process.env.LOG_LEVEL = 'silent';
  return (await import('./helpers.ts')).createQueryMock();
});
vi.mock('../src/db.ts', () => ({
  pool: { query: db.query },
  transaction: (run: (client: unknown) => unknown) => run({ query: db.query }),
}));

const { buildApp } = await import('../src/app.ts');
const { hashPassword } = await import('../src/auth.ts');

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const COMPANY = { id: 10, role: 'company' };
const FREELANCER = { id: 20, role: 'freelancer' };
const as = (token: 'company' | 'freelancer') => ({ authorization: `Bearer ${token}` });

/** Сессии двух пользователей и публикация id=1, принадлежащая компании */
function baseline() {
  db.on('FROM sessions', (params) => {
    if (params[0] === sha256('company')) return [COMPANY];
    if (params[0] === sha256('freelancer')) return [FREELANCER];
    return [];
  });
  db.on('WHERE l.id = $2', (params) => (params[1] === 1 ? [listingRow({ is_favorite: params[0] === 20 })] : []));
}

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(() => app.close());
beforeEach(() => {
  db.reset();
  baseline();
});

describe('служебные маршруты', () => {
  it('GET /api/meta отдаёт справочники', async () => {
    const res = await app.inject('/api/meta');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ levels: ['Junior', 'Middle', 'Senior'], categories: expect.arrayContaining(['Дизайн']) });
  });

  it('GET /api/health проверяет базу', async () => {
    const res = await app.inject('/api/health');
    expect(res.json()).toEqual({ status: 'ok' });
    expect(db.calls('SELECT 1')).toHaveLength(1);
  });

  it('неизвестный маршрут — 404 в общем формате ошибок', async () => {
    const res = await app.inject('/api/nope');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ statusCode: 404, error: 'Not Found', message: 'Маршрут не найден' });
  });
});

describe('Swagger', () => {
  it('описывает все маршруты, схемы и авторизацию', async () => {
    const spec = (await app.inject('/api/docs/json')).json();
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths)).toHaveLength(15);
    expect(spec.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(Object.keys(spec.components.schemas)).toEqual(expect.arrayContaining(['Listing', 'User', 'Error', 'ListingFields']));
    expect(spec.paths['/api/listings'].post.security).toEqual([{ bearerAuth: [] }]);
    expect(spec.paths['/api/listings'].get.security).toBeUndefined();
  });

  it('отдаёт страницу Swagger UI', async () => {
    const res = await app.inject('/api/docs/');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
  });
});

describe('авторизация', () => {
  it('регистрация с некорректными полями — 400 с русским сообщением', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { login: 'a', password: '1', name: 'X', role: 'boss', city: 'M' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/^Некорректные данные/);
  });

  it('занятый логин — 409', async () => {
    db.on('FROM users WHERE lower(login) = lower($1)', [{ '?column?': 1 }]);
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { login: 'ivan', password: 'secret12', name: 'Иван', role: 'freelancer', city: 'Москва' },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe('Этот логин уже занят');
  });

  it('компания получает логотип с инициалами и токен', async () => {
    db.on('INSERT INTO users', [{ id: 30 }]);
    db.on('FROM users u WHERE u.id', [
      { id: 30, name: 'Студия Пиксель', role: 'company', city: 'Казань', avatar_url: null, logo_icon: 'business', logo_color: '#141414', logo_mark: 'СП', login: 'pixel', created_at: new Date() },
    ]);
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { login: 'pixel', password: 'secret12', name: '  Студия Пиксель ', role: 'company', city: 'Казань' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ token: expect.any(String), user: { login: 'pixel', logo: { mark: 'СП' } } });

    const insert = db.calls('INSERT INTO users')[0]!.params;
    expect(insert).toEqual(['pixel', expect.stringMatching(/^scrypt\$/), 'company', 'Студия Пиксель', 'Казань', 'business', '#141414', 'СП']);
    expect(db.calls('INSERT INTO sessions')[0]!.params[1]).toBe(30);
  });

  it('гонка при регистрации (нарушение уникальности в базе) — 409', async () => {
    db.fail('INSERT INTO users', Object.assign(new Error('duplicate key'), { code: '23505' }));
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { login: 'race', password: 'secret12', name: 'Гонка', role: 'freelancer', city: 'Москва' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('вход: неверный пароль и несуществующий логин дают одинаковый ответ', async () => {
    const hash = await hashPassword('demo1234');
    db.on('SELECT id, password_hash FROM users', (params) => (params[0] === 'ivan' ? [{ id: 20, password_hash: hash }] : []));

    for (const payload of [{ login: 'ivan', password: 'wrong' }, { login: 'ghost', password: 'demo1234' }]) {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload });
      expect(res.statusCode).toBe(401);
      expect(res.json().message).toBe('Неверный логин или пароль');
    }
  });

  it('вход с верным паролем выдаёт токен', async () => {
    const hash = await hashPassword('demo1234');
    db.on('SELECT id, password_hash FROM users', [{ id: 20, password_hash: hash }]);
    db.on('FROM users u WHERE u.id', [
      { id: 20, name: 'Иванов Иван', role: 'freelancer', city: 'Москва', avatar_url: null, logo_icon: null, login: 'ivan', created_at: new Date() },
    ]);
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { login: ' ivan ', password: 'demo1234' } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ token: expect.any(String), user: { id: 20, login: 'ivan', logo: null } });
  });

  it('защищённые маршруты без токена — 401', async () => {
    for (const url of ['/api/auth/me', '/api/me/favorites', '/api/me/responses', '/api/me/listings']) {
      const res = await app.inject(url);
      expect(res.statusCode, url).toBe(401);
    }
    const res = await app.inject({ method: 'POST', url: '/api/listings', headers: { authorization: 'Bearer unknown' }, payload: {} });
    expect(res.statusCode).toBe(401);
  });

  it('выход удаляет сессию', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: as('company') });
    expect(res.statusCode).toBe(204);
    expect(db.calls('DELETE FROM sessions')[0]!.params).toEqual([sha256('company')]);
  });
});

describe('публикации', () => {
  it('каталог требует kind и не отдаёт служебные поля', async () => {
    expect((await app.inject('/api/listings')).statusCode).toBe(400);

    db.on('total_count', [{ ...listingRow(), total_count: 1 }]);
    const res = await app.inject('/api/listings?kind=order&level=Middle&level=Senior');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(1);
    expect(body.items[0]).not.toHaveProperty('owner_id');
    expect(body.items[0]).not.toHaveProperty('total_count');
    expect(body.items[0].createdAt).toBe('2026-11-01T10:00:00.000Z');
    // Повторяющийся параметр приходит массивом
    expect(db.calls('total_count')[0]!.params).toContainEqual(['Middle', 'Senior']);
  });

  it('несуществующая публикация — 404, некорректный id — 400', async () => {
    expect((await app.inject('/api/listings/99')).json().message).toBe('Публикация не найдена');
    expect((await app.inject('/api/listings/abc')).statusCode).toBe(400);
  });

  it('флаги считаются для текущего пользователя', async () => {
    expect((await app.inject({ url: '/api/listings/1', headers: as('freelancer') })).json()).toMatchObject({ isFavorite: true, isOwner: false });
    expect((await app.inject({ url: '/api/listings/1', headers: as('company') })).json()).toMatchObject({ isFavorite: false, isOwner: true });
  });

  const fields = {
    title: 'Новый заказ',
    level: 'Senior',
    category: 'Разработка',
    city: 'Казань',
    workMode: 'Гибрид',
    rate: 'Полная',
    price: 120000,
    description: ['Абзац', { title: 'Задачи:', items: ['одна'] }],
  };

  it('тип публикации определяется ролью автора, лишние поля отбрасываются', async () => {
    db.on('INSERT INTO listings', [{ id: 1 }]);
    for (const [who, kind] of [['company', 'order'], ['freelancer', 'offer']] as const) {
      db.query.mockClear();
      const res = await app.inject({ method: 'POST', url: '/api/listings', headers: as(who), payload: { ...fields, kind: 'hack', ownerId: 1 } });
      expect(res.statusCode).toBe(201);
      const params = db.calls('INSERT INTO listings')[0]!.params;
      expect(params.slice(0, 2)).toEqual([kind, who === 'company' ? 10 : 20]);
      expect(params).toContain(JSON.stringify(fields.description));
      expect(params).not.toContain('hack');
    }
  });

  it('создание с неполными или неверными полями — 400', async () => {
    const missing = await app.inject({ method: 'POST', url: '/api/listings', headers: as('company'), payload: { title: 'abc' } });
    expect(missing.statusCode).toBe(400);
    const wrong = await app.inject({ method: 'POST', url: '/api/listings', headers: as('company'), payload: { ...fields, category: 'Кулинария' } });
    expect(wrong.statusCode).toBe(400);
    expect(db.calls('INSERT INTO listings')).toHaveLength(0);
  });

  it('изменять и удалять может только автор', async () => {
    const patch = await app.inject({ method: 'PATCH', url: '/api/listings/1', headers: as('freelancer'), payload: { price: 1 } });
    expect(patch.statusCode).toBe(403);
    const del = await app.inject({ method: 'DELETE', url: '/api/listings/1', headers: as('freelancer') });
    expect(del.statusCode).toBe(403);
    expect(db.calls('UPDATE listings')).toHaveLength(0);
    expect(db.calls('DELETE FROM listings')).toHaveLength(0);
  });

  it('автор меняет только переданные поля', async () => {
    const res = await app.inject({ method: 'PATCH', url: '/api/listings/1', headers: as('company'), payload: { price: 9000, title: 'Новое название' } });
    expect(res.statusCode).toBe(200);
    const { sql, params } = db.calls('UPDATE listings')[0]!;
    expect(sql).toContain('title = $2, price = $3, updated_at = now()');
    expect(params).toEqual([1, 'Новое название', 9000]);
  });

  it('пустой PATCH — 400', async () => {
    const res = await app.inject({ method: 'PATCH', url: '/api/listings/1', headers: as('company'), payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it('автор удаляет публикацию', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/listings/1', headers: as('company') });
    expect(res.statusCode).toBe(204);
    expect(db.calls('DELETE FROM listings')[0]!.params).toEqual([1]);
  });

  it('ошибка базы превращается в 500 без подробностей', async () => {
    db.fail('total_count', new Error('connection reset: secret details'));
    const res = await app.inject('/api/listings?kind=order');
    expect(res.statusCode).toBe(500);
    expect(res.json().message).toBe('Внутренняя ошибка сервера');
    expect(res.body).not.toContain('secret details');
  });
});

describe('избранное и отклики', () => {
  it('добавление в избранное идемпотентно и требует существующую публикацию', async () => {
    const ok = await app.inject({ method: 'PUT', url: '/api/listings/1/favorite', headers: as('freelancer') });
    expect(ok.statusCode).toBe(204);
    expect(db.calls('INSERT INTO favorites')[0]!.sql).toContain('ON CONFLICT DO NOTHING');
    const missing = await app.inject({ method: 'PUT', url: '/api/listings/99/favorite', headers: as('freelancer') });
    expect(missing.statusCode).toBe(404);
  });

  it('отклик без тела создаётся без сообщения, с телом — с обрезанным текстом', async () => {
    const bare = await app.inject({ method: 'PUT', url: '/api/listings/1/response', headers: as('freelancer') });
    expect(bare.statusCode).toBe(204);
    expect(db.calls('INSERT INTO responses')[0]!.params).toEqual([20, 1, null]);

    db.query.mockClear();
    await app.inject({ method: 'PUT', url: '/api/listings/1/response', headers: as('freelancer'), payload: { message: '  Готов  ' } });
    expect(db.calls('INSERT INTO responses')[0]!.params).toEqual([20, 1, 'Готов']);
  });

  it('на свою публикацию откликнуться нельзя', async () => {
    const res = await app.inject({ method: 'PUT', url: '/api/listings/1/response', headers: as('company'), payload: {} });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe('Нельзя откликнуться на свою публикацию');
  });

  it('список откликов видит только автор', async () => {
    expect((await app.inject({ url: '/api/listings/1/responses', headers: as('freelancer') })).statusCode).toBe(403);

    db.on('FROM responses r JOIN users u', [
      { author_id: 20, author_name: 'Иванов Иван', author_role: 'freelancer', author_city: 'Москва', author_avatar_url: null, author_logo_icon: null, message: 'Готов', created_at: new Date('2026-11-03T00:00:00Z') },
    ]);
    const res = await app.inject({ url: '/api/listings/1/responses', headers: as('company') });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { user: { id: 20, name: 'Иванов Иван', role: 'freelancer', city: 'Москва', avatarUrl: null, logo: null }, message: 'Готов', createdAt: '2026-11-03T00:00:00.000Z' },
    ]);
  });
});
