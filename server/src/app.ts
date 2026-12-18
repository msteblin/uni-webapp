import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyError } from 'fastify';
import { identify } from './auth.ts';
import { config } from './config.ts';
import { HttpError } from './errors.ts';
import { authRoutes } from './routes/auth.ts';
import { listingRoutes } from './routes/listings.ts';
import { meRoutes } from './routes/me.ts';
import { metaRoutes } from './routes/meta.ts';
import { registerSchemas } from './schemas.ts';

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
};

const errorBody = (statusCode: number, message: string) => ({
  statusCode,
  error: STATUS_TEXT[statusCode] ?? 'Error',
  message,
});

export async function buildApp() {
  const app = Fastify({
    logger: { level: config.logLevel },
    // За nginx в Docker: корректные IP в логах
    trustProxy: true,
    // example — ключевое слово OpenAPI для документации; Ajv в строгом режиме его иначе отвергает
    ajv: { customOptions: { keywords: ['example'] } },
  });

  registerSchemas(app);

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Фриланс-биржа API',
        version: '1.0.0',
        description:
          'API платформы для компаний и фрилансеров: каталог заказов и услуг, избранное, отклики и профиль.\n\n' +
          'Чтобы вызывать защищённые методы, получите токен через `POST /api/auth/login` ' +
          '(например, `ivan` / `demo1234`) и нажмите **Authorize**.',
      },
      servers: [{ url: '/' }],
      components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', description: 'Токен из /api/auth/login' } },
      },
    },
    // Имена компонентов в документации берутся из $id общих схем
    refResolver: { buildLocalReference: (json, _baseUri, _fragment, i) => (json.$id as string) || `def-${i}` },
  });
  await app.register(swaggerUi, { routePrefix: '/api/docs', uiConfig: { persistAuthorization: true } });

  app.decorateRequest('user', null);
  app.decorateRequest('token', null);
  app.addHook('onRequest', identify);

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      return reply.status(400).send(errorBody(400, `Некорректные данные: ${error.message}`));
    }
    if (error instanceof HttpError) {
      return reply.status(error.statusCode).send(errorBody(error.statusCode, error.message));
    }
    // Нарушение уникальности в PostgreSQL (гонка при регистрации)
    if ((error as { code?: string }).code === '23505') {
      return reply.status(409).send(errorBody(409, 'Такая запись уже существует'));
    }
    if (error.statusCode && error.statusCode < 500) {
      return reply.status(error.statusCode).send(errorBody(error.statusCode, error.message));
    }
    request.log.error(error);
    return reply.status(500).send(errorBody(500, 'Внутренняя ошибка сервера'));
  });

  app.setNotFoundHandler((_request, reply) => reply.status(404).send(errorBody(404, 'Маршрут не найден')));

  await app.register(
    async (api) => {
      await api.register(metaRoutes);
      await api.register(authRoutes);
      await api.register(listingRoutes);
      await api.register(meRoutes);
    },
    { prefix: '/api' },
  );

  return app;
}
