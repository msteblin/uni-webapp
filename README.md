# Фриланс-биржа

Платформа для компаний и фрилансеров: компании публикуют заказы, фрилансеры — свои услуги; есть поиск с фильтрами, избранное, отклики с сообщениями и профиль.

| Часть | Стек |
| --- | --- |
| `client/` | React 19, React Router, TanStack Query, Tailwind CSS 4, Vite, TypeScript; в Docker — nginx |
| `server/` | Node.js 24, Fastify 5, OpenAPI 3.1 + Swagger UI, PostgreSQL (`pg`), TypeScript |
| `compose.yml` | PostgreSQL 18, сервер, клиент |

## Запуск

```sh
docker compose up -d --build
```

- Сайт: http://localhost:8080
- Swagger UI: http://localhost:8080/api/docs (OpenAPI JSON — `/api/docs/json`)

При первом запуске сервер создаёт таблицы и наполняет базу начальными данными: 7 компаний, 7 фрилансеров, 17 публикаций, избранное и отклики. Повторные запуски данные не трогают; они хранятся в томе `db-data`.

Демо-аккаунты (пароль у всех — `demo1234`):

| Логин | Кто |
| --- | --- |
| `ivan` | фрилансер Иванов Иван — есть услуга, отклики и избранное |
| `business` | компания «Компания» — автор заказа «Дизайн макета вебсайта», на который уже откликнулись |
| `sever`, `kodeks`, `medialab`, `tochka`, `artstudio`, `marketplus` | остальные компании |
| `anna`, `alexey`, `maria`, `dmitry`, `elena`, `pavel` | остальные фрилансеры |

Настройки (порт сайта, доступ к базе, пароль демо-аккаунтов) — в `.env`, образец в `.env.example`.

Начать с чистой базы: `docker compose down -v && docker compose up -d --build`.

## Разработка без Docker для кода

```sh
# база в контейнере, открыта на localhost:5432
docker compose -f compose.yml -f compose.dev.yml up -d db

cd server && npm install && npm run dev     # http://localhost:3000, Swagger — /api/docs
cd client && npm install && npm run dev     # http://localhost:5173, /api проксируется на :3000
```

Сервер читает `DATABASE_URL` (по умолчанию `postgres://freelance:freelance@localhost:5432/freelance`), `PORT`, `SEED_PASSWORD`, `SESSION_TTL_DAYS`, `LOG_LEVEL`.

Проверка типов: `npm run check` в `server/`, `npm run build` в `client/`.

## Тесты

Оба проекта тестируются Vitest: `npm test` (однократно) или `npm run test:watch`.

В Docker — отдельные контейнеры профиля `test` (обычный `docker compose up` их не запускает):

```sh
docker compose --profile test run --rm --build server-test
docker compose --profile test run --rm --build client-test
docker compose --profile test down     # остановить тестовую базу
```

Код выхода — результат тестов, поэтому команды подходят для CI.

**Сервер** (`server/test`, 65 тестов):

- модульные — база подменена (`test/helpers.ts`): пароли и сессии, сборка SQL каталога (фильтры, экранирование `%` и `_`, пагинация), миграции, целостность `seed-data.json`, все маршруты через `app.inject` — права доступа, проверка ввода, коды ошибок, Swagger;
- интеграционные (`test/integration`) — тот же API на настоящем PostgreSQL: начальные данные, поиск, полный сценарий от регистрации до удаления с каскадом. Запускаются, только если задан `TEST_DATABASE_URL`; схема этой базы пересоздаётся, поэтому имя базы обязано содержать `test`. В Docker база `db-test` поднимается автоматически и хранится в памяти.

Интеграционные тесты с хоста:

```sh
docker compose -f compose.yml -f compose.dev.yml --profile test up -d db-test
cd server && TEST_DATABASE_URL=postgres://test:test@localhost:5433/freelance_test npm test
```

**Клиент** (`client/src/**/*.test.ts(x)`, 65 тестов, jsdom + Testing Library): форматирование, обёртка API (заголовки, ошибки, истёкшая сессия), компоненты и страницы целиком — вход и регистрация, защита страниц, каталог с поиском, фильтрами и «Показать ещё», отклики и удаление, создание публикации, профиль и выход. Сеть подменяется в `src/test/utils.tsx` (`mockApi`), поэтому проверяется вся цепочка: API → TanStack Query → интерфейс.

## Как устроено

**API** (`server/src/routes`). Схемы запросов и ответов описаны JSON Schema (`server/src/schemas.ts`): по ним Fastify проверяет ввод, сериализует ответы и строит документацию Swagger. Ошибки приходят в виде `{ statusCode, error, message }`, где `message` — текст для пользователя на русском.

| Группа | Методы |
| --- | --- |
| Авторизация | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Публикации | `GET/POST /api/listings`, `GET/PATCH/DELETE /api/listings/{id}`, `GET /api/listings/{id}/similar` |
| Избранное | `PUT/DELETE /api/listings/{id}/favorite` |
| Отклики | `PUT/DELETE /api/listings/{id}/response`, `GET /api/listings/{id}/responses` (для автора) |
| Профиль | `GET /api/me/favorites`, `GET /api/me/responses`, `GET /api/me/listings` |
| Справочники | `GET /api/meta`, `GET /api/health` |

**Авторизация.** Пароли хранятся как scrypt-хеши. При входе выдаётся случайный токен; в базе лежит только его SHA-256. Токен передаётся в заголовке `Authorization: Bearer …`, срок жизни сессии — 30 дней.

**База** (`server/src/migrations`). Таблицы `users`, `sessions`, `listings` (заказы и услуги, поле `kind`), `favorites`, `responses`. Миграции выполняются при старте сервера по порядку и один раз, под advisory-блокировкой; начальные данные — шаг `002_seed`, они берутся из `server/src/seed-data.json`.

**Клиент.** Состояние сервера — в TanStack Query; после действий (избранное, отклик, публикация) связанные списки перезапрашиваются. В Docker nginx отдаёт сборку и проксирует `/api` на сервер, поэтому сайт и API живут на одном адресе.

Фотографии демо-фрилансеров загружаются с randomuser.me, логотипы компаний — значки Material Symbols.

нейрослоп!
