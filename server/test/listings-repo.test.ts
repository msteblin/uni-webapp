import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listingRow } from './helpers.ts';

const db = await vi.hoisted(async () => (await import('./helpers.ts')).createQueryMock());
vi.mock('../src/db.ts', () => ({ pool: { query: db.query } }));

const repo = await import('../src/listings-repo.ts');

beforeEach(() => db.reset());

describe('toAuthor', () => {
  it('собирает логотип компании из колонок', () => {
    expect(repo.toAuthor(listingRow())).toEqual({
      id: 10,
      name: 'Компания',
      role: 'company',
      city: 'Москва',
      avatarUrl: null,
      logo: { icon: 'language', color: '#1e3a9e', mark: 'BUSINESS' },
    });
  });

  it('без значка логотипа возвращает logo: null', () => {
    const author = repo.toAuthor(listingRow({ author_role: 'freelancer', author_logo_icon: null, author_avatar_url: 'https://x/a.jpg' }));
    expect(author.logo).toBeNull();
    expect(author.avatarUrl).toBe('https://x/a.jpg');
  });

  it('поддерживает произвольный префикс колонок', () => {
    expect(repo.toAuthor({ id: 3, name: 'Анна', role: 'freelancer', city: 'Казань', avatar_url: null, logo_icon: null }, '')).toMatchObject({
      id: 3,
      name: 'Анна',
    });
  });
});

describe('toListing', () => {
  it('переводит snake_case в camelCase и считает isOwner по зрителю', () => {
    const listing = repo.toListing(listingRow(), 10);
    expect(listing).toMatchObject({ id: 1, workMode: 'Удалённо', responseCount: 2, isOwner: true, isFavorite: false });
    expect(listing.author.name).toBe('Компания');
    expect(repo.toListing(listingRow(), 11).isOwner).toBe(false);
    expect(repo.toListing(listingRow(), null).isOwner).toBe(false);
  });
});

describe('columnValue', () => {
  it('сериализует описание в JSON, остальные поля оставляет как есть', () => {
    const fields = { description: ['a', { title: 't', items: ['i'] }], price: 500 };
    expect(repo.columnValue('description', fields)).toBe('["a",{"title":"t","items":["i"]}]');
    expect(repo.columnValue('price', fields)).toBe(500);
  });
});

describe('findListings', () => {
  it('передаёт фильтры параметрами и экранирует спецсимволы LIKE', async () => {
    db.on('total_count', [{ ...listingRow(), total_count: 1 }]);
    const result = await repo.findListings(
      { kind: 'order', q: ' 100%_off ', level: ['Middle'], category: ['Дизайн'], workMode: ['Удалённо'], limit: 20, offset: 0 },
      7,
    );

    const [{ sql, params }] = db.calls('total_count') as [{ sql: string; params: unknown[] }];
    expect(params).toEqual([7, 'order', ['Middle'], ['Дизайн'], ['Удалённо'], '%100\\%\\_off%', 20, 0]);
    expect(sql).toContain('l.level = ANY($3)');
    expect(sql).toContain('ILIKE $6');
    expect(sql).toMatch(/LIMIT \$7 OFFSET \$8/);
    expect(result).toMatchObject({ total: 1, items: [{ id: 1 }] });
  });

  it('без фильтров ищет только по типу', async () => {
    await repo.findListings({ kind: 'offer', limit: 5, offset: 0 }, null);
    const [{ sql, params }] = db.calls('total_count') as [{ sql: string; params: unknown[] }];
    expect(params).toEqual([null, 'offer', 5, 0]);
    expect(sql).not.toContain('ANY(');
    expect(sql).not.toContain('ILIKE');
  });

  it('за пределами выборки отдельно считает общее число', async () => {
    db.on('count(*)::int AS total', [{ total: 9 }]);
    const result = await repo.findListings({ kind: 'order', limit: 20, offset: 40 }, null);
    expect(result).toEqual({ items: [], total: 9 });
    // Для подсчёта LIMIT и OFFSET не передаются
    expect(db.calls('count(*)::int AS total')[0]!.params).toEqual([null, 'order']);
  });

  it('пустая первая страница — total 0 без лишнего запроса', async () => {
    expect(await repo.findListings({ kind: 'order', limit: 20, offset: 0 }, null)).toEqual({ items: [], total: 0 });
    expect(db.query).toHaveBeenCalledTimes(1);
  });
});

describe('findSimilar', () => {
  it('ищет тот же тип, исключает саму публикацию и поднимает ту же категорию', async () => {
    db.on('ORDER BY (l.category = $4)', [listingRow({ id: 2 })]);
    const listing = repo.toListing(listingRow(), null);
    const similar = await repo.findSimilar(listing, 3, null);
    expect(similar.map((l) => l.id)).toEqual([2]);
    expect(db.calls('ORDER BY (l.category = $4)')[0]!.params).toEqual([null, 'order', 1, 'Дизайн', 3]);
  });
});

describe('findMyResponses', () => {
  it('добавляет сообщение и дату отклика к публикации', async () => {
    const at = new Date('2026-11-02T00:00:00Z');
    db.on('JOIN responses resp', [{ ...listingRow(), response_message: 'Готов', responded_at: at }]);
    expect(await repo.findMyResponses(3)).toEqual([
      expect.objectContaining({ message: 'Готов', createdAt: at, listing: expect.objectContaining({ id: 1 }) }),
    ]);
  });
});
