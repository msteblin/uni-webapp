import type { FastifyInstance } from 'fastify';
import { createSession, currentUser, deleteSession, hashPassword, requireUser, verifyPassword } from '../auth.ts';
import type { Role } from '../catalog.ts';
import { pool, transaction } from '../db.ts';
import { HttpError } from '../errors.ts';
import { toAuthor, authorColumns } from '../listings-repo.ts';
import { errors, ref, secured } from '../schemas.ts';

const USER_COLUMNS = `${authorColumns('u', '')}, u.login, u.created_at`;

export async function loadUser(id: number) {
  const { rows } = await pool.query(`SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1`, [id]);
  const row = rows[0];
  if (!row) throw new HttpError(401, 'Нужно войти в аккаунт');
  return { ...toAuthor(row, ''), login: row.login as string, createdAt: row.created_at as Date };
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

// Хеш для несуществующего логина: проверка занимает столько же времени, сколько для настоящего
const dummyHash = hashPassword('timing-safe-dummy');

interface RegisterBody {
  login: string;
  password: string;
  name: string;
  role: Role;
  city: string;
}

interface LoginBody {
  login: string;
  password: string;
}

export async function authRoutes(app: FastifyInstance) {
  const tags = ['Авторизация'];

  app.post<{ Body: RegisterBody }>(
    '/auth/register',
    {
      schema: {
        tags,
        summary: 'Регистрация',
        description: 'Создаёт аккаунт фрилансера или компании и сразу выдаёт токен сессии.',
        body: {
          type: 'object',
          required: ['login', 'password', 'name', 'role', 'city'],
          additionalProperties: false,
          properties: {
            login: { type: 'string', pattern: '^[A-Za-z0-9_.-]{3,32}$', description: 'Латиница, цифры, «_», «.», «-»; 3–32 символа', example: 'pixel' },
            password: { type: 'string', minLength: 6, maxLength: 200, example: 'secret123' },
            name: { type: 'string', minLength: 2, maxLength: 80, example: 'Студия Пиксель' },
            role: { type: 'string', enum: ['freelancer', 'company'] },
            city: { type: 'string', minLength: 2, maxLength: 60, example: 'Казань' },
          },
        },
        response: { 201: ref('AuthResult'), ...errors(400, 409) },
      },
    },
    async (request, reply) => {
      const { login, password, role } = request.body;
      const name = request.body.name.trim();
      const city = request.body.city.trim();
      const passwordHash = await hashPassword(password);

      const result = await transaction(async (client) => {
        const { rows: taken } = await client.query('SELECT 1 FROM users WHERE lower(login) = lower($1)', [login]);
        if (taken.length) throw new HttpError(409, 'Этот логин уже занят');
        const { rows } = await client.query<{ id: number }>(
          `INSERT INTO users (login, password_hash, role, name, city, logo_icon, logo_color, logo_mark)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
          // Компании сразу получают логотип-заглушку с инициалами
          role === 'company'
            ? [login, passwordHash, role, name, city, 'business', '#141414', initials(name)]
            : [login, passwordHash, role, name, city, null, null, null],
        );
        const id = rows[0]!.id;
        return { id, token: await createSession(client, id) };
      });

      reply.status(201);
      return { token: result.token, user: await loadUser(result.id) };
    },
  );

  app.post<{ Body: LoginBody }>(
    '/auth/login',
    {
      schema: {
        tags,
        summary: 'Вход',
        description: 'Демо-аккаунты из начальных данных: `ivan` (фрилансер), `business` (компания); пароль — `demo1234`.',
        body: {
          type: 'object',
          required: ['login', 'password'],
          additionalProperties: false,
          properties: {
            login: { type: 'string', minLength: 1, maxLength: 64, example: 'ivan' },
            password: { type: 'string', minLength: 1, maxLength: 200, example: 'demo1234' },
          },
        },
        response: { 200: ref('AuthResult'), ...errors(400, 401) },
      },
    },
    async (request) => {
      const { rows } = await pool.query<{ id: number; password_hash: string }>(
        'SELECT id, password_hash FROM users WHERE lower(login) = lower($1)',
        [request.body.login.trim()],
      );
      const user = rows[0];
      const valid = await verifyPassword(request.body.password, user?.password_hash ?? (await dummyHash));
      if (!user || !valid) throw new HttpError(401, 'Неверный логин или пароль');
      return { token: await createSession(pool, user.id), user: await loadUser(user.id) };
    },
  );

  app.post(
    '/auth/logout',
    {
      preValidation: requireUser,
      schema: { tags, summary: 'Выход', description: 'Завершает текущую сессию.', ...secured, response: { 204: { type: 'null', description: 'Сессия завершена' }, ...errors(401) } },
    },
    async (request, reply) => {
      await deleteSession(request.token!);
      reply.status(204);
    },
  );

  app.get(
    '/auth/me',
    {
      preValidation: requireUser,
      schema: { tags, summary: 'Текущий пользователь', ...secured, response: { 200: ref('User'), ...errors(401) } },
    },
    async (request) => loadUser(currentUser(request).id),
  );
}
