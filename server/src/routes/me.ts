import type { FastifyInstance } from 'fastify';
import { currentUser, requireUser } from '../auth.ts';
import { findFavoriteListings, findMyResponses, findOwnedListings } from '../listings-repo.ts';
import { errors, ref, secured } from '../schemas.ts';

export async function meRoutes(app: FastifyInstance) {
  const tags = ['Профиль'];
  app.addHook('preValidation', requireUser);

  app.get(
    '/me/favorites',
    {
      schema: {
        tags,
        summary: 'Избранное',
        description: 'Публикации, добавленные в избранное; сначала недавно добавленные.',
        ...secured,
        response: { 200: { type: 'array', items: ref('Listing') }, ...errors(401) },
      },
    },
    async (request) => findFavoriteListings(currentUser(request).id),
  );

  app.get(
    '/me/responses',
    {
      schema: {
        tags,
        summary: 'Мои отклики',
        ...secured,
        response: { 200: { type: 'array', items: ref('MyResponse') }, ...errors(401) },
      },
    },
    async (request) => findMyResponses(currentUser(request).id),
  );

  app.get(
    '/me/listings',
    {
      schema: {
        tags,
        summary: 'Мои публикации',
        description: 'Заказы компании или услуги фрилансера.',
        ...secured,
        response: { 200: { type: 'array', items: ref('Listing') }, ...errors(401) },
      },
    },
    async (request) => findOwnedListings(currentUser(request).id),
  );
}
