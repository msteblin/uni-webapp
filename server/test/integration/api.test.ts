import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Проверяет SQL на настоящем PostgreSQL. Запускается, только если задан TEST_DATABASE_URL
 * (в Docker: docker compose --profile test run --rm server-test). Схема базы пересоздаётся,
 * поэтому имя базы обязано содержать «test».
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('API на настоящей базе', () => {
  let app: FastifyInstance;
  let pool: typeof import('../../src/db.ts').pool;

  beforeAll(async () => {
    const dbName = new URL(url!).pathname.slice(1);
    if (!dbName.includes('test')) throw new Error(`Отказ: база «${dbName}» не похожа на тестовую — её схема была бы удалена`);

    // config.ts читает окружение при импорте: задаём его до загрузки модулей
    process.env.DATABASE_URL = url;
    process.env.LOG_LEVEL = 'silent';
    process.env.SEED_PASSWORD = 'seed-pass';

    ({ pool } = await import('../../src/db.ts'));
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');

    const { buildApp } = await import('../../src/app.ts');
    const { migrate } = await import('../../src/migrate.ts');
    app = await buildApp();
    await migrate(app.log);
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  const login = async (loginName: string, password = 'seed-pass') => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { login: loginName, password } });
    expect(res.statusCode, `login ${loginName}`).toBe(200);
    return { authorization: `Bearer ${res.json().token}` };
  };

  it('наполняет базу начальными данными один раз', async () => {
    const { migrate } = await import('../../src/migrate.ts');
    await migrate(app.log);
    const { rows } = await pool.query('SELECT (SELECT count(*)::int FROM users) AS users, (SELECT count(*)::int FROM listings) AS listings');
    expect(rows[0]).toEqual({ users: 14, listings: 17 });
  });

  it('каталог: новые сверху, фильтры, поиск и пагинация', async () => {
    const all = (await app.inject('/api/listings?kind=order&limit=100')).json();
    expect(all.total).toBe(9);
    expect(all.items[0].title).toBe('Дизайн макета вебсайта');

    const senior = (await app.inject('/api/listings?kind=offer&level=Senior')).json();
    expect(senior.items.every((l: { level: string }) => l.level === 'Senior')).toBe(true);

    // Поиск по имени автора без учёта регистра
    const byAuthor = (await app.inject(`/api/listings?kind=offer&q=${encodeURIComponent('ПЕТРОВА')}`)).json();
    expect(byAuthor.total).toBe(2);

    // «%» ищется буквально, а не как шаблон
    expect((await app.inject('/api/listings?kind=order&q=%25')).json().total).toBe(0);

    const page = (await app.inject('/api/listings?kind=order&limit=4&offset=8')).json();
    expect(page).toMatchObject({ total: 9, items: [expect.any(Object)] });
    expect((await app.inject('/api/listings?kind=order&offset=50')).json()).toEqual({ items: [], total: 9 });
  });

  it('демо-пользователь видит свои флаги из начальных данных', async () => {
    const ivan = await login('ivan');
    const favorites = (await app.inject({ url: '/api/me/favorites', headers: ivan })).json();
    expect(favorites).toHaveLength(3);
    expect(favorites.every((l: { isFavorite: boolean }) => l.isFavorite)).toBe(true);
    const responses = (await app.inject({ url: '/api/me/responses', headers: ivan })).json();
    expect(responses.map((r: { listing: { title: string } }) => r.listing.title)).toContain('Дизайн макета вебсайта');
  });

  it('полный сценарий: регистрация, публикация, избранное, отклик, удаление', async () => {
    const reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { login: 'Pixel', password: 'secret12', name: 'Студия Пиксель', role: 'company', city: 'Казань' },
    });
    expect(reg.statusCode).toBe(201);
    const company = { authorization: `Bearer ${reg.json().token}` };

    // Логин уникален без учёта регистра
    const dup = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { login: 'pixel', password: 'secret12', name: 'Другая', role: 'freelancer', city: 'Москва' },
    });
    expect(dup.statusCode).toBe(409);

    const created = await app.inject({
      method: 'POST',
      url: '/api/listings',
      headers: company,
      payload: {
        title: 'Мобильное приложение',
        level: 'Senior',
        category: 'Разработка',
        city: 'Казань',
        workMode: 'Гибрид',
        rate: 'Полная',
        price: 120000,
        description: ['Абзац', { title: 'Задачи:', items: ['дизайн', 'код'] }],
      },
    });
    expect(created.statusCode).toBe(201);
    const listing = created.json();
    expect(listing).toMatchObject({ kind: 'order', isOwner: true, author: { name: 'Студия Пиксель', logo: { mark: 'СП' } } });

    const ivan = await login('ivan');
    expect((await app.inject({ method: 'PUT', url: `/api/listings/${listing.id}/favorite`, headers: ivan })).statusCode).toBe(204);
    expect((await app.inject({ method: 'PUT', url: `/api/listings/${listing.id}/favorite`, headers: ivan })).statusCode).toBe(204);
    expect(
      (await app.inject({ method: 'PUT', url: `/api/listings/${listing.id}/response`, headers: ivan, payload: { message: 'Готов' } })).statusCode,
    ).toBe(204);

    const seen = (await app.inject({ url: `/api/listings/${listing.id}`, headers: ivan })).json();
    expect(seen).toMatchObject({ isFavorite: true, hasResponded: true, isOwner: false, responseCount: 1 });

    const responders = (await app.inject({ url: `/api/listings/${listing.id}/responses`, headers: company })).json();
    expect(responders).toEqual([expect.objectContaining({ message: 'Готов', user: expect.objectContaining({ name: 'Иванов Иван' }) })]);

    const patched = await app.inject({ method: 'PATCH', url: `/api/listings/${listing.id}`, headers: company, payload: { price: 150000 } });
    expect(patched.json()).toMatchObject({ price: 150000, title: 'Мобильное приложение' });
    expect(new Date(patched.json().updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(listing.updatedAt).getTime());

    expect((await app.inject({ method: 'DELETE', url: `/api/listings/${listing.id}`, headers: ivan })).statusCode).toBe(403);
    expect((await app.inject({ method: 'DELETE', url: `/api/listings/${listing.id}`, headers: company })).statusCode).toBe(204);

    // Каскадное удаление: из избранного и откликов Ивана публикация тоже пропала
    const favorites = (await app.inject({ url: '/api/me/favorites', headers: ivan })).json();
    expect(favorites.some((l: { id: number }) => l.id === listing.id)).toBe(false);
    expect((await app.inject(`/api/listings/${listing.id}`)).statusCode).toBe(404);
  });

  it('выход делает токен недействительным', async () => {
    const headers = await login('anna');
    expect((await app.inject({ url: '/api/auth/me', headers })).statusCode).toBe(200);
    await app.inject({ method: 'POST', url: '/api/auth/logout', headers });
    expect((await app.inject({ url: '/api/auth/me', headers })).statusCode).toBe(401);
  });
});
