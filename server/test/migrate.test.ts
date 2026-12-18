import type { FastifyBaseLogger } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = await vi.hoisted(async () => (await import('./helpers.ts')).createQueryMock());
const seed = vi.hoisted(() => vi.fn(async () => ({ users: 1, listings: 1 })));
vi.mock('../src/db.ts', () => ({ transaction: (run: (client: unknown) => unknown) => run({ query: db.query }) }));
vi.mock('../src/seed.ts', () => ({ seed }));

const { migrate } = await import('../src/migrate.ts');
const log = { info: vi.fn() } as unknown as FastifyBaseLogger;

beforeEach(() => {
  db.reset();
  seed.mockClear();
});

describe('migrate', () => {
  it('на пустой базе создаёт схему и наполняет данными, всё под блокировкой', async () => {
    await migrate(log);

    const statements = db.query.mock.calls.map(([sql]) => sql);
    expect(statements[0]).toContain('pg_advisory_xact_lock');
    expect(statements.some((sql) => sql.includes('CREATE TABLE users'))).toBe(true);
    expect(seed).toHaveBeenCalledTimes(1);
    expect(db.calls('INSERT INTO schema_migrations').map((c) => c.params[0])).toEqual(['001_schema', '002_seed']);
  });

  it('уже применённые шаги не повторяет', async () => {
    db.on('SELECT id FROM schema_migrations', [{ id: '001_schema' }, { id: '002_seed' }]);
    await migrate(log);
    expect(seed).not.toHaveBeenCalled();
    expect(db.calls('CREATE TABLE users')).toHaveLength(0);
    expect(db.calls('INSERT INTO schema_migrations')).toHaveLength(0);
  });

  it('выполняет только недостающие шаги', async () => {
    db.on('SELECT id FROM schema_migrations', [{ id: '001_schema' }]);
    await migrate(log);
    expect(db.calls('CREATE TABLE users')).toHaveLength(0);
    expect(seed).toHaveBeenCalledTimes(1);
  });
});
