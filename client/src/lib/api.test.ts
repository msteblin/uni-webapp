import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '../test/utils';
import { api, ApiError, setUnauthorizedHandler, tokenStore } from './api';

afterEach(() => setUnauthorizedHandler(null));

describe('api', () => {
  it('без токена не шлёт Authorization, JSON-заголовок — только с телом', async () => {
    const server = mockApi().on('GET', '/meta', { body: { levels: [] } });
    await api.meta();
    expect(server.calls[0]!.headers).toEqual({});

    server.on('POST', '/auth/login', { body: { token: 't', user: {} } });
    await api.login('ivan', 'demo1234');
    expect(server.calls[1]!.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(server.calls[1]!.body).toEqual({ login: 'ivan', password: 'demo1234' });
  });

  it('добавляет сохранённый токен', async () => {
    tokenStore.set('abc');
    const server = mockApi().on('GET', '/me/favorites', { body: [] });
    await api.myFavorites();
    expect(server.calls[0]!.headers.Authorization).toBe('Bearer abc');
  });

  it('logout использует переданный токен, а не сохранённый', async () => {
    tokenStore.set(null);
    const server = mockApi().on('POST', '/auth/logout', { status: 204 });
    await expect(api.logout('old')).resolves.toBeUndefined();
    expect(server.calls[0]!.headers.Authorization).toBe('Bearer old');
  });

  it('повторяет массивы фильтров в строке запроса и пропускает пустые значения', async () => {
    const server = mockApi().on('GET', '/listings', { body: { items: [], total: 0 } });
    await api.listings({ kind: 'order', q: '', level: ['Middle', 'Senior'], category: [], limit: 20, offset: 0 });
    const { query } = server.calls[0]!;
    expect(query.getAll('level')).toEqual(['Middle', 'Senior']);
    expect(query.has('q')).toBe(false);
    expect(query.has('category')).toBe(false);
    expect(query.get('kind')).toBe('order');
  });

  it('ошибка сервера превращается в ApiError с его сообщением', async () => {
    mockApi().on('POST', '/auth/login', { status: 401, body: { statusCode: 401, message: 'Неверный логин или пароль' } });
    const error = await api.login('x', 'y').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, message: 'Неверный логин или пароль' });
  });

  it('ответ без JSON — общее сообщение', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })));
    await expect(api.meta()).rejects.toMatchObject({ status: 502, message: 'Что-то пошло не так' });
  });

  it('сетевой сбой — понятное сообщение', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(api.meta()).rejects.toMatchObject({ status: 0, message: expect.stringContaining('Сервер недоступен') });
  });

  it('401 с токеном сообщает об истёкшей сессии, без токена — нет', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockApi().on('GET', '/auth/me', { status: 401, body: { message: 'Нужно войти в аккаунт' } });

    await expect(api.me()).rejects.toBeInstanceOf(ApiError);
    expect(handler).not.toHaveBeenCalled();

    tokenStore.set('expired');
    await expect(api.me()).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('отклик и отзыв отклика используют PUT и DELETE', async () => {
    const server = mockApi().on('PUT', '/listings/5/response', { status: 204 }).on('DELETE', '/listings/5/response', { status: 204 });
    await api.respond(5, 'Готов');
    await api.withdrawResponse(5);
    expect(server.calls.map((c) => [c.method, c.body])).toEqual([
      ['PUT', { message: 'Готов' }],
      ['DELETE', undefined],
    ]);
  });
});

describe('tokenStore', () => {
  it('сохраняет и удаляет токен', () => {
    tokenStore.set('t1');
    expect(tokenStore.get()).toBe('t1');
    tokenStore.set(null);
    expect(tokenStore.get()).toBeNull();
  });

  it('не падает, если хранилище недоступно', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(tokenStore.get()).toBeNull();
    expect(() => tokenStore.set('x')).not.toThrow();
  });
});
