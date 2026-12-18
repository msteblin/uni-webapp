import { readFile } from 'node:fs/promises';
import type pg from 'pg';
import type { FastifyBaseLogger } from 'fastify';
import { transaction } from './db.ts';
import { seed } from './seed.ts';

interface Migration {
  id: string;
  run: (client: pg.PoolClient) => Promise<unknown>;
}

const sql = (file: string) => async (client: pg.PoolClient) =>
  client.query(await readFile(new URL(`./migrations/${file}`, import.meta.url), 'utf8'));

/** Выполняются по порядку и ровно один раз; новые шаги добавляются в конец */
const MIGRATIONS: Migration[] = [
  { id: '001_schema', run: sql('001_schema.sql') },
  { id: '002_seed', run: seed },
];

// Произвольный ключ advisory-блокировки: несколько экземпляров сервера не мигрируют одновременно
const LOCK_KEY = 482_917_301;

export async function migrate(log: FastifyBaseLogger) {
  await transaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query<{ id: string }>('SELECT id FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.id));

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.id)) continue;
      const result = await migration.run(client);
      await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
      log.info({ migration: migration.id, result: migration.id.endsWith('seed') ? result : undefined }, 'migration applied');
    }
  });
}
