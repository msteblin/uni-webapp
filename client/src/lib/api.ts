import type {
  AuthResult,
  ListingFields,
  Listing,
  ListingKind,
  ListingPage,
  Meta,
  MyResponse,
  Responder,
  Role,
  User,
} from './types';

const TOKEN_KEY = 'freelance-client:token';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string | null) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // без хранилища сессия живёт до перезагрузки
    }
  },
};

/** Вызывается, когда сервер отклонил токен (сессия истекла) */
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

async function request<T>(method: string, path: string, body?: unknown, token = tokenStore.get()): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Сервер недоступен. Проверьте подключение и попробуйте ещё раз.');
  }

  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    throw new ApiError(response.status, (data as { message?: string } | null)?.message ?? 'Что-то пошло не так');
  }
  return data as T;
}

export interface ListingQuery {
  kind: ListingKind;
  q?: string;
  level?: string[];
  category?: string[];
  workMode?: string[];
  limit?: number;
  offset?: number;
}

function toSearch(query: ListingQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === '') continue;
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, String(item));
  }
  return params.toString();
}

export const api = {
  meta: () => request<Meta>('GET', '/meta'),

  login: (login: string, password: string) => request<AuthResult>('POST', '/auth/login', { login, password }),
  register: (input: { login: string; password: string; name: string; role: Role; city: string }) =>
    request<AuthResult>('POST', '/auth/register', input),
  /** Токен передаётся явно: локально сессия к этому моменту уже сброшена */
  logout: (token: string) => request<void>('POST', '/auth/logout', undefined, token),
  me: () => request<User>('GET', '/auth/me'),

  listings: (query: ListingQuery) => request<ListingPage>('GET', `/listings?${toSearch(query)}`),
  listing: (id: number) => request<Listing>('GET', `/listings/${id}`),
  similar: (id: number) => request<Listing[]>('GET', `/listings/${id}/similar`),
  createListing: (fields: ListingFields) => request<Listing>('POST', '/listings', fields),
  deleteListing: (id: number) => request<void>('DELETE', `/listings/${id}`),

  setFavorite: (id: number, favorite: boolean) => request<void>(favorite ? 'PUT' : 'DELETE', `/listings/${id}/favorite`),
  respond: (id: number, message?: string) => request<void>('PUT', `/listings/${id}/response`, { message }),
  withdrawResponse: (id: number) => request<void>('DELETE', `/listings/${id}/response`),
  responses: (id: number) => request<Responder[]>('GET', `/listings/${id}/responses`),

  myFavorites: () => request<Listing[]>('GET', '/me/favorites'),
  myResponses: () => request<MyResponse[]>('GET', '/me/responses'),
  myListings: () => request<Listing[]>('GET', '/me/listings'),
};
