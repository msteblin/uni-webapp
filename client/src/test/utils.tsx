import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { App } from '../App';
import type { Listing, Meta, User } from '../lib/types';

export interface ApiCall {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  headers: Record<string, string>;
}

type Reply = { status?: number; body?: unknown } | ((call: ApiCall) => { status?: number; body?: unknown });

interface Route {
  method: string;
  path: string | RegExp;
  reply: Reply;
}

/**
 * Подменяет fetch: запросы к /api отвечаются по таблице маршрутов (последний подходящий побеждает),
 * остальные — 404. Все вызовы сохраняются для проверок.
 */
export function mockApi() {
  const routes: Route[] = [];
  const calls: ApiCall[] = [];

  const fetchMock = vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const call: ApiCall = {
      method: init.method ?? 'GET',
      path: url.pathname.replace(/^\/api/, ''),
      query: url.searchParams,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      headers: (init.headers ?? {}) as Record<string, string>,
    };
    calls.push(call);

    const route = [...routes]
      .reverse()
      .find((r) => r.method === call.method && (typeof r.path === 'string' ? r.path === call.path : r.path.test(call.path)));
    const { status = 200, body } = route
      ? typeof route.reply === 'function'
        ? route.reply(call)
        : route.reply
      : { status: 404, body: { statusCode: 404, error: 'Not Found', message: 'Маршрут не найден' } };

    return new Response(status === 204 ? null : JSON.stringify(body ?? null), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);

  const api = {
    calls,
    on(method: string, path: string | RegExp, reply: Reply) {
      routes.push({ method, path, reply });
      return api;
    },
    /** Вызовы конкретного метода и пути */
    find(method: string, path: string | RegExp) {
      return calls.filter((c) => c.method === method && (typeof path === 'string' ? c.path === path : path.test(c.path)));
    },
  };
  return api;
}

export const META: Meta = {
  levels: ['Junior', 'Middle', 'Senior'],
  workModes: ['Удалённо', 'Гибрид', 'В офисе'],
  rates: ['Полная', 'Частичная', 'Проектная'],
  categories: ['Дизайн', 'Разработка', 'Копирайтинг'],
  cities: ['Москва', 'Казань'],
};

export const FREELANCER: User = {
  id: 20,
  login: 'ivan',
  name: 'Иванов Иван',
  role: 'freelancer',
  city: 'Москва',
  avatarUrl: 'https://example.com/ivan.jpg',
  logo: null,
  createdAt: '2026-11-01T00:00:00.000Z',
};

export const COMPANY: User = {
  id: 10,
  login: 'business',
  name: 'Студия Пиксель',
  role: 'company',
  city: 'Казань',
  avatarUrl: null,
  logo: { icon: 'business', color: '#141414', mark: 'СП' },
  createdAt: '2026-11-01T00:00:00.000Z',
};

let nextId = 100;

export function makeListing(overrides: Partial<Listing> = {}): Listing {
  const kind = overrides.kind ?? 'order';
  return {
    id: nextId++,
    kind,
    title: 'Дизайн макета вебсайта',
    level: 'Middle',
    category: 'Дизайн',
    city: 'Москва',
    workMode: 'Удалённо',
    rate: 'Полная',
    price: 7000,
    description: ['Первый абзац', { title: 'Что потребуется:', items: ['прототип', 'макеты'] }],
    author:
      kind === 'order'
        ? { id: 1, name: 'Компания', role: 'company', city: 'Москва', avatarUrl: null, logo: { icon: 'language', color: '#1e3a9e', mark: 'BUSINESS' } }
        : { id: 2, name: 'Петрова Анна', role: 'freelancer', city: 'Москва', avatarUrl: null, logo: null },
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    responseCount: 0,
    isFavorite: false,
    hasResponded: false,
    isOwner: false,
    ...overrides,
  };
}

/** API с вошедшим пользователем и справочниками; токен кладётся в localStorage */
export function signedInApi(user: User = FREELANCER) {
  localStorage.setItem('freelance-client:token', 'test-token');
  return mockApi()
    .on('GET', '/auth/me', { body: user })
    .on('GET', '/meta', { body: META });
}

const testQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });

/** Всё приложение целиком (HashRouter) с нужного адреса */
export function renderApp(path: string) {
  window.location.hash = `#${path}`;
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

/** Отдельный компонент с роутером и кэшем запросов */
export function renderWithProviders(ui: ReactNode, path = '/') {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Текущий маршрут HashRouter */
export const currentPath = () => window.location.hash.slice(1);
