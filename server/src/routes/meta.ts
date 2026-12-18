import type { FastifyInstance } from 'fastify';
import { CATEGORIES, CITIES, LEVELS, RATES, WORK_MODES } from '../catalog.ts';
import { pool } from '../db.ts';
import { ref } from '../schemas.ts';

export async function metaRoutes(app: FastifyInstance) {
  app.get(
    '/meta',
    {
      schema: {
        tags: ['Справочники'],
        summary: 'Справочники',
        description: 'Уровни, форматы работы, ставки, категории и подсказки городов для фильтров и форм.',
        response: { 200: ref('Meta') },
      },
    },
    async () => ({ levels: LEVELS, workModes: WORK_MODES, rates: RATES, categories: CATEGORIES, cities: CITIES }),
  );

  app.get(
    '/health',
    {
      schema: {
        tags: ['Служебное'],
        summary: 'Проверка работоспособности',
        description: 'Отвечает 200, если сервер работает и база данных доступна.',
        response: {
          200: { type: 'object', required: ['status'], properties: { status: { type: 'string', example: 'ok' } } },
        },
      },
    },
    async () => {
      await pool.query('SELECT 1');
      return { status: 'ok' };
    },
  );
}
