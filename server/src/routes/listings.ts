import type { FastifyInstance, FastifyRequest } from 'fastify';
import { currentUser, requireUser } from '../auth.ts';
import { CATEGORIES, LEVELS, WORK_MODES } from '../catalog.ts';
import { pool } from '../db.ts';
import { HttpError, notFound } from '../errors.ts';
import {
  authorColumns,
  columnValue,
  FIELD_COLUMNS,
  findListing,
  findListings,
  findSimilar,
  toAuthor,
  type ListingFields,
} from '../listings-repo.ts';
import { errors, idParams, ref, secured } from '../schemas.ts';

interface IdParams {
  id: number;
}

interface ListQuery {
  kind: 'order' | 'offer';
  q?: string;
  level?: string[];
  category?: string[];
  workMode?: string[];
  limit: number;
  offset: number;
}

const viewer = (request: FastifyRequest) => request.user?.id ?? null;

/** Публикация, которой владеет текущий пользователь, иначе 404/403 */
async function ownListing(request: FastifyRequest<{ Params: IdParams }>) {
  const user = currentUser(request);
  const listing = await findListing(pool, request.params.id, user.id);
  if (!listing) throw notFound();
  if (!listing.isOwner) throw new HttpError(403, 'Это чужая публикация');
  return listing;
}

/** Существующая публикация для действий пользователя; свою нельзя добавлять в избранное и откликаться */
async function othersListing(request: FastifyRequest<{ Params: IdParams }>, action: string) {
  const listing = await findListing(pool, request.params.id, currentUser(request).id);
  if (!listing) throw notFound();
  if (listing.isOwner) throw new HttpError(409, `Нельзя ${action} на свою публикацию`);
  return listing;
}

const noContent = { 204: { type: 'null', description: 'Готово' } };

export async function listingRoutes(app: FastifyInstance) {
  const tags = ['Публикации'];

  app.get<{ Querystring: ListQuery }>(
    '/listings',
    {
      schema: {
        tags,
        summary: 'Каталог',
        description:
          'Заказы компаний (`kind=order`) или услуги фрилансеров (`kind=offer`), новые сверху. ' +
          'Фильтры-массивы повторяются в адресе: `?level=Middle&level=Senior`. ' +
          'С токеном в ответе заполнены `isFavorite`, `hasResponded` и `isOwner`.',
        querystring: {
          type: 'object',
          required: ['kind'],
          properties: {
            kind: { type: 'string', enum: ['order', 'offer'] },
            q: { type: 'string', maxLength: 100, description: 'Поиск по названию, автору, категории, городу и уровню' },
            level: { type: 'array', items: { type: 'string', enum: LEVELS } },
            category: { type: 'array', items: { type: 'string', enum: CATEGORIES } },
            workMode: { type: 'array', items: { type: 'string', enum: WORK_MODES } },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            offset: { type: 'integer', minimum: 0, default: 0 },
          },
        },
        response: { 200: ref('ListingPage'), ...errors(400) },
      },
    },
    async (request) => findListings(request.query, viewer(request)),
  );

  app.get<{ Params: IdParams }>(
    '/listings/:id',
    {
      schema: { tags, summary: 'Публикация', params: idParams, response: { 200: ref('Listing'), ...errors(404) } },
    },
    async (request) => {
      const listing = await findListing(pool, request.params.id, viewer(request));
      if (!listing) throw notFound();
      return listing;
    },
  );

  app.get<{ Params: IdParams; Querystring: { limit: number } }>(
    '/listings/:id/similar',
    {
      schema: {
        tags,
        summary: 'Похожие публикации',
        description: 'Того же типа; сначала из той же категории.',
        params: idParams,
        querystring: {
          type: 'object',
          properties: { limit: { type: 'integer', minimum: 1, maximum: 20, default: 3 } },
        },
        response: { 200: { type: 'array', items: ref('Listing') }, ...errors(404) },
      },
    },
    async (request) => {
      const listing = await findListing(pool, request.params.id, viewer(request));
      if (!listing) throw notFound();
      return findSimilar(listing, request.query.limit, viewer(request));
    },
  );

  app.post<{ Body: ListingFields }>(
    '/listings',
    {
      preValidation: requireUser,
      schema: {
        tags,
        summary: 'Создать публикацию',
        description: 'Компания создаёт заказ, фрилансер — услугу; тип определяется ролью пользователя.',
        ...secured,
        body: {
          allOf: [
            ref('ListingFields'),
            { type: 'object', required: ['title', 'level', 'category', 'city', 'workMode', 'rate', 'price', 'description'] },
          ],
        },
        response: { 201: ref('Listing'), ...errors(400, 401) },
      },
    },
    async (request, reply) => {
      const user = currentUser(request);
      const values = FIELD_COLUMNS.map(([key]) => columnValue(key, request.body));
      const { rows } = await pool.query<{ id: number }>(
        `INSERT INTO listings (kind, owner_id, ${FIELD_COLUMNS.map(([, column]) => column).join(', ')})
         VALUES ($1, $2, ${FIELD_COLUMNS.map((_, i) => `$${i + 3}`).join(', ')})
         RETURNING id`,
        [user.role === 'company' ? 'order' : 'offer', user.id, ...values],
      );
      reply.status(201);
      return findListing(pool, rows[0]!.id, user.id);
    },
  );

  app.patch<{ Params: IdParams; Body: Partial<ListingFields> }>(
    '/listings/:id',
    {
      preValidation: requireUser,
      schema: {
        tags,
        summary: 'Изменить публикацию',
        description: 'Передайте только изменяемые поля. Доступно автору.',
        ...secured,
        params: idParams,
        body: { allOf: [ref('ListingFields'), { type: 'object', minProperties: 1 }] },
        response: { 200: ref('Listing'), ...errors(400, 401, 403, 404) },
      },
    },
    async (request) => {
      const listing = await ownListing(request);
      const changed = FIELD_COLUMNS.filter(([key]) => request.body[key] !== undefined);
      await pool.query(
        `UPDATE listings
            SET ${changed.map(([, column], i) => `${column} = $${i + 2}`).join(', ')}, updated_at = now()
          WHERE id = $1`,
        [listing.id, ...changed.map(([key]) => columnValue(key, request.body))],
      );
      return findListing(pool, listing.id, currentUser(request).id);
    },
  );

  app.delete<{ Params: IdParams }>(
    '/listings/:id',
    {
      preValidation: requireUser,
      schema: {
        tags,
        summary: 'Удалить публикацию',
        description: 'Вместе с откликами и отметками «в избранном». Доступно автору.',
        ...secured,
        params: idParams,
        response: { ...noContent, ...errors(401, 403, 404) },
      },
    },
    async (request, reply) => {
      const listing = await ownListing(request);
      await pool.query('DELETE FROM listings WHERE id = $1', [listing.id]);
      reply.status(204);
    },
  );

  app.put<{ Params: IdParams }>(
    '/listings/:id/favorite',
    {
      preValidation: requireUser,
      schema: {
        tags: ['Избранное'],
        summary: 'Добавить в избранное',
        description: 'Повторный вызов ничего не меняет.',
        ...secured,
        params: idParams,
        response: { ...noContent, ...errors(401, 404) },
      },
    },
    async (request, reply) => {
      const listing = await findListing(pool, request.params.id, null);
      if (!listing) throw notFound();
      await pool.query('INSERT INTO favorites (user_id, listing_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        currentUser(request).id,
        listing.id,
      ]);
      reply.status(204);
    },
  );

  app.delete<{ Params: IdParams }>(
    '/listings/:id/favorite',
    {
      preValidation: requireUser,
      schema: {
        tags: ['Избранное'],
        summary: 'Убрать из избранного',
        ...secured,
        params: idParams,
        response: { ...noContent, ...errors(401) },
      },
    },
    async (request, reply) => {
      await pool.query('DELETE FROM favorites WHERE user_id = $1 AND listing_id = $2', [currentUser(request).id, request.params.id]);
      reply.status(204);
    },
  );

  app.put<{ Params: IdParams; Body: { message?: string } }>(
    '/listings/:id/response',
    {
      preValidation: [
        requireUser,
        // Тело необязательно: без него отклик создаётся без сообщения
        async (request) => {
          request.body ??= {};
        },
      ],
      schema: {
        tags: ['Отклики'],
        summary: 'Откликнуться',
        description: 'Создаёт отклик или обновляет его сообщение. На свою публикацию откликнуться нельзя.',
        ...secured,
        params: idParams,
        body: {
          type: 'object',
          description: 'Необязательно',
          additionalProperties: false,
          properties: { message: { type: 'string', maxLength: 2000, description: 'Сопроводительное сообщение' } },
        },
        response: { ...noContent, ...errors(401, 404, 409) },
      },
    },
    async (request, reply) => {
      const listing = await othersListing(request, 'откликнуться');
      const message = request.body.message?.trim() || null;
      await pool.query(
        `INSERT INTO responses (user_id, listing_id, message) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, listing_id) DO UPDATE SET message = EXCLUDED.message`,
        [currentUser(request).id, listing.id, message],
      );
      reply.status(204);
    },
  );

  app.delete<{ Params: IdParams }>(
    '/listings/:id/response',
    {
      preValidation: requireUser,
      schema: {
        tags: ['Отклики'],
        summary: 'Отозвать отклик',
        ...secured,
        params: idParams,
        response: { ...noContent, ...errors(401) },
      },
    },
    async (request, reply) => {
      await pool.query('DELETE FROM responses WHERE user_id = $1 AND listing_id = $2', [currentUser(request).id, request.params.id]);
      reply.status(204);
    },
  );

  app.get<{ Params: IdParams }>(
    '/listings/:id/responses',
    {
      preValidation: requireUser,
      schema: {
        tags: ['Отклики'],
        summary: 'Отклики на публикацию',
        description: 'Список откликнувшихся, новые сверху. Доступно автору публикации.',
        ...secured,
        params: idParams,
        response: { 200: { type: 'array', items: ref('Responder') }, ...errors(401, 403, 404) },
      },
    },
    async (request) => {
      const listing = await ownListing(request);
      const { rows } = await pool.query(
        `SELECT ${authorColumns('u')}, r.message, r.created_at
           FROM responses r JOIN users u ON u.id = r.user_id
          WHERE r.listing_id = $1
          ORDER BY r.created_at DESC`,
        [listing.id],
      );
      return rows.map((row) => ({ user: toAuthor(row), message: row.message, createdAt: row.created_at }));
    },
  );
}
