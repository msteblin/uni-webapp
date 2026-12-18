import type { FastifyInstance } from 'fastify';
import { CATEGORIES, LEVELS, RATES, WORK_MODES } from './catalog.ts';

/**
 * Общие JSON-схемы. Используются для проверки запросов, сериализации ответов
 * и попадают в Swagger как components/schemas по своему $id.
 */
export const ref = (id: string) => ({ $ref: `${id}#` });

const id = { type: 'integer', minimum: 1 } as const;
const dateTime = { type: 'string', format: 'date-time' } as const;

const shared = [
  {
    $id: 'Error',
    type: 'object',
    required: ['statusCode', 'error', 'message'],
    properties: {
      statusCode: { type: 'integer', example: 404 },
      error: { type: 'string', example: 'Not Found' },
      message: { type: 'string', description: 'Сообщение для пользователя', example: 'Публикация не найдена' },
    },
  },
  {
    $id: 'Logo',
    type: 'object',
    description: 'Логотип компании: значок Material Symbols, цвет и подпись',
    required: ['icon', 'color', 'mark'],
    properties: {
      icon: { type: 'string', example: 'language' },
      color: { type: 'string', example: '#1e3a9e' },
      mark: { type: 'string', example: 'BUSINESS' },
    },
  },
  {
    $id: 'Author',
    type: 'object',
    description: 'Публичные данные пользователя',
    required: ['id', 'name', 'role', 'city', 'avatarUrl', 'logo'],
    properties: {
      id,
      name: { type: 'string', example: 'Иванов Иван' },
      role: { type: 'string', enum: ['freelancer', 'company'] },
      city: { type: 'string', example: 'Москва' },
      avatarUrl: { type: ['string', 'null'] },
      logo: { anyOf: [ref('Logo'), { type: 'null' }] },
    },
  },
  {
    $id: 'User',
    type: 'object',
    description: 'Текущий пользователь',
    required: ['id', 'login', 'name', 'role', 'city', 'avatarUrl', 'logo', 'createdAt'],
    properties: {
      id,
      login: { type: 'string', example: 'ivan' },
      name: { type: 'string', example: 'Иванов Иван' },
      role: { type: 'string', enum: ['freelancer', 'company'] },
      city: { type: 'string', example: 'Москва' },
      avatarUrl: { type: ['string', 'null'] },
      logo: { anyOf: [ref('Logo'), { type: 'null' }] },
      createdAt: dateTime,
    },
  },
  {
    $id: 'AuthResult',
    type: 'object',
    required: ['token', 'user'],
    properties: {
      token: { type: 'string', description: 'Передавайте в заголовке Authorization: Bearer <token>' },
      user: ref('User'),
    },
  },
  {
    $id: 'DescriptionBlock',
    description: 'Абзац текста или список с подзаголовком',
    anyOf: [
      { type: 'string', minLength: 1, maxLength: 3000 },
      {
        type: 'object',
        required: ['title', 'items'],
        additionalProperties: false,
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 200 },
          items: { type: 'array', minItems: 1, maxItems: 30, items: { type: 'string', minLength: 1, maxLength: 500 } },
        },
      },
    ],
  },
  {
    $id: 'ListingFields',
    type: 'object',
    description: 'Редактируемые поля публикации',
    properties: {
      title: { type: 'string', minLength: 3, maxLength: 80, example: 'Дизайн макета вебсайта' },
      level: { type: 'string', enum: LEVELS },
      category: { type: 'string', enum: CATEGORIES },
      city: { type: 'string', minLength: 2, maxLength: 60, example: 'Москва' },
      workMode: { type: 'string', enum: WORK_MODES },
      rate: { type: 'string', enum: RATES },
      price: { type: 'integer', minimum: 0, maximum: 100_000_000, description: 'Цена или бюджет «от», руб.', example: 7000 },
      description: { type: 'array', minItems: 1, maxItems: 30, items: ref('DescriptionBlock') },
    },
  },
  {
    $id: 'Listing',
    type: 'object',
    description: 'Заказ компании (kind = order) или услуга фрилансера (kind = offer)',
    required: [
      'id', 'kind', 'title', 'level', 'category', 'city', 'workMode', 'rate', 'price', 'description',
      'author', 'createdAt', 'updatedAt', 'responseCount', 'isFavorite', 'hasResponded', 'isOwner',
    ],
    properties: {
      id,
      kind: { type: 'string', enum: ['order', 'offer'] },
      title: { type: 'string' },
      level: { type: 'string', enum: LEVELS },
      category: { type: 'string' },
      city: { type: 'string' },
      workMode: { type: 'string', enum: WORK_MODES },
      rate: { type: 'string', enum: RATES },
      price: { type: 'integer' },
      description: { type: 'array', items: ref('DescriptionBlock') },
      author: ref('Author'),
      createdAt: dateTime,
      updatedAt: dateTime,
      responseCount: { type: 'integer', description: 'Сколько откликов получила публикация' },
      isFavorite: { type: 'boolean', description: 'В избранном у текущего пользователя (false для гостя)' },
      hasResponded: { type: 'boolean', description: 'Текущий пользователь откликнулся' },
      isOwner: { type: 'boolean', description: 'Публикация принадлежит текущему пользователю' },
    },
  },
  {
    $id: 'ListingPage',
    type: 'object',
    required: ['items', 'total'],
    properties: {
      items: { type: 'array', items: ref('Listing') },
      total: { type: 'integer', description: 'Всего подходящих публикаций без учёта limit/offset' },
    },
  },
  {
    $id: 'Responder',
    type: 'object',
    description: 'Отклик на публикацию, виден её автору',
    required: ['user', 'message', 'createdAt'],
    properties: {
      user: ref('Author'),
      message: { type: ['string', 'null'] },
      createdAt: dateTime,
    },
  },
  {
    $id: 'MyResponse',
    type: 'object',
    description: 'Отклик текущего пользователя',
    required: ['listing', 'message', 'createdAt'],
    properties: {
      listing: ref('Listing'),
      message: { type: ['string', 'null'] },
      createdAt: dateTime,
    },
  },
  {
    $id: 'Meta',
    type: 'object',
    description: 'Справочники для фильтров и форм',
    required: ['levels', 'workModes', 'rates', 'categories', 'cities'],
    properties: {
      levels: { type: 'array', items: { type: 'string' } },
      workModes: { type: 'array', items: { type: 'string' } },
      rates: { type: 'array', items: { type: 'string' } },
      categories: { type: 'array', items: { type: 'string' } },
      cities: { type: 'array', items: { type: 'string' } },
    },
  },
];

export function registerSchemas(app: FastifyInstance) {
  for (const schema of shared) app.addSchema(schema);
}

/** Типовые ответы с ошибками для документации */
export const errors = (...codes: number[]) =>
  Object.fromEntries(codes.map((code) => [code, { description: ERROR_TEXT[code], ...ref('Error') }]));

const ERROR_TEXT: Record<number, string> = {
  400: 'Некорректный запрос',
  401: 'Нужно войти в аккаунт',
  403: 'Недостаточно прав',
  404: 'Не найдено',
  409: 'Конфликт с текущим состоянием',
};

export const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1, description: 'id публикации' } },
} as const;

/** Маршруты с этим полем требуют заголовок Authorization: Bearer <token> */
export const secured = { security: [{ bearerAuth: [] }] };
