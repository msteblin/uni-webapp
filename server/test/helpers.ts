import { vi } from 'vitest';

type Row = Record<string, unknown>;
type Handler = (sql: string, params: unknown[]) => Row[] | undefined;

/**
 * Поддельный pool.query: вызывает обработчики по очереди, первый вернувший строки побеждает.
 * Запросы без подходящего обработчика возвращают пустой результат.
 */
export function createQueryMock() {
  const handlers: Handler[] = [];
  const query = vi.fn(async (sql: string, params: unknown[] = []) => {
    for (const handler of handlers) {
      const rows = handler(sql, params);
      if (rows) return { rows, rowCount: rows.length };
    }
    return { rows: [], rowCount: 0 };
  });
  return {
    query,
    /** Отвечает строками на запросы, содержащие фрагмент SQL */
    on(fragment: string | RegExp, rows: Row[] | ((params: unknown[]) => Row[])) {
      handlers.push((sql, params) => {
        const matches = typeof fragment === 'string' ? sql.includes(fragment) : fragment.test(sql);
        if (!matches) return undefined;
        return typeof rows === 'function' ? rows(params) : rows;
      });
    },
    /** Бросает ошибку на запрос с фрагментом SQL (например, нарушение уникальности) */
    fail(fragment: string, error: Error & { code?: string }) {
      handlers.push((sql) => {
        if (sql.includes(fragment)) throw error;
        return undefined;
      });
    },
    reset() {
      handlers.length = 0;
      query.mockClear();
    },
    /** SQL и параметры всех вызовов с фрагментом */
    calls(fragment: string) {
      return query.mock.calls.filter(([sql]) => sql.includes(fragment)).map(([sql, params]) => ({ sql, params: params ?? [] }));
    },
  };
}

/** Строка listings JOIN users, как её возвращает selectListings() */
export function listingRow(overrides: Row = {}): Row {
  return {
    id: 1,
    kind: 'order',
    title: 'Дизайн макета вебсайта',
    level: 'Middle',
    category: 'Дизайн',
    city: 'Москва',
    work_mode: 'Удалённо',
    rate: 'Полная',
    price: 7000,
    description: ['Абзац'],
    created_at: new Date('2026-11-01T10:00:00Z'),
    updated_at: new Date('2026-11-01T10:00:00Z'),
    owner_id: 10,
    author_id: 10,
    author_name: 'Компания',
    author_role: 'company',
    author_city: 'Москва',
    author_avatar_url: null,
    author_logo_icon: 'language',
    author_logo_color: '#1e3a9e',
    author_logo_mark: 'BUSINESS',
    response_count: 2,
    is_favorite: false,
    has_responded: false,
    ...overrides,
  };
}
