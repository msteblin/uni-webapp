import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { COMPANY, currentPath, makeListing, renderApp, signedInApi } from '../test/utils';
import type { Listing } from '../lib/types';

/** Публикация на «сервере», отклики меняют её состояние */
function detailApi(listing: Listing, user = undefined as Parameters<typeof signedInApi>[0]) {
  let state = listing;
  const server = signedInApi(user)
    .on('GET', `/listings/${listing.id}`, () => ({ body: state }))
    .on('GET', `/listings/${listing.id}/similar`, { body: [makeListing({ id: 900, title: 'Похожий заказ' })] })
    .on('PUT', `/listings/${listing.id}/response`, () => {
      state = { ...state, hasResponded: true, responseCount: state.responseCount + 1 };
      return { status: 204 };
    })
    .on('DELETE', `/listings/${listing.id}/response`, () => {
      state = { ...state, hasResponded: false };
      return { status: 204 };
    });
  return server;
}

describe('страница публикации', () => {
  it('показывает описание, условия и похожие заказы', async () => {
    detailApi(makeListing({ id: 1, rate: 'Частичная', price: 15000 }));
    renderApp('/orders/1');

    expect(await screen.findByRole('heading', { level: 1, name: 'Дизайн макета вебсайта' })).toBeInTheDocument();
    expect(screen.getByText('Первый абзац')).toBeInTheDocument();
    expect(screen.getByText('Что потребуется:')).toBeInTheDocument();
    expect(screen.getByText('прототип').tagName).toBe('LI');

    // Условия — список определений: термин и значение рядом
    expect(screen.getByText('Ставка').nextElementSibling).toHaveTextContent('Частичная');
    expect(screen.getByText('Зарплата').nextElementSibling).toHaveTextContent('от 15 000р.');

    expect(await screen.findByRole('heading', { name: 'Похожие заказы' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Похожий заказ' })).toHaveAttribute('href', '#/orders/900');
  });

  it('отклик с сообщением, затем отзыв', async () => {
    const server = detailApi(makeListing({ id: 2 }));
    renderApp('/orders/2');

    await userEvent.click(await screen.findByRole('button', { name: 'Добавить сообщение к отклику' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Сообщение автору' }), '  Готов начать завтра  ');
    await userEvent.click(screen.getByRole('button', { name: 'Откликнуться' }));

    const sent = await screen.findByRole('button', { name: 'Отклик отправлен' });
    expect(sent).toHaveAttribute('aria-pressed', 'true');
    expect(server.find('PUT', '/listings/2/response')[0]!.body).toEqual({ message: 'Готов начать завтра' });
    expect(screen.queryByRole('textbox', { name: 'Сообщение автору' })).toBeNull();

    await userEvent.click(sent);
    expect(await screen.findByRole('button', { name: 'Откликнуться' })).toBeInTheDocument();
    expect(server.find('DELETE', '/listings/2/response')).toHaveLength(1);
  });

  it('отклик без сообщения не отправляет текст', async () => {
    const server = detailApi(makeListing({ id: 3 }));
    renderApp('/orders/3');
    await userEvent.click(await screen.findByRole('button', { name: 'Откликнуться' }));
    await screen.findByRole('button', { name: 'Отклик отправлен' });
    expect(server.find('PUT', '/listings/3/response')[0]!.body).toEqual({});
  });

  it('ошибка отклика показывается пользователю', async () => {
    detailApi(makeListing({ id: 4 })).on('PUT', '/listings/4/response', { status: 409, body: { message: 'Нельзя откликнуться на свою публикацию' } });
    renderApp('/orders/4');
    await userEvent.click(await screen.findByRole('button', { name: 'Откликнуться' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Нельзя откликнуться на свою публикацию');
  });

  it('автор видит отклики и может удалить публикацию', async () => {
    const listing = makeListing({ id: 5, isOwner: true, responseCount: 1, author: COMPANY });
    const server = detailApi(listing, COMPANY)
      .on('GET', '/listings/5/responses', {
        body: [{ user: { id: 20, name: 'Иванов Иван', role: 'freelancer', city: 'Москва', avatarUrl: null, logo: null }, message: 'Готов!', createdAt: '2026-11-15T12:00:00Z' }],
      })
      .on('DELETE', '/listings/5', { status: 204 })
      .on('GET', /^\/me\//, { body: [] });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp('/orders/5');

    expect(await screen.findByText('Ваша публикация')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Откликнуться' })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Отклики (1)' })).toBeInTheDocument();
    expect(screen.getByText('Готов!')).toBeInTheDocument();
    expect(screen.getByText('15 ноября')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(currentPath()).toBe('/profile?tab=listings'));
    expect(server.find('DELETE', '/listings/5')).toHaveLength(1);
  });

  it('отмена подтверждения ничего не удаляет', async () => {
    const server = detailApi(makeListing({ id: 6, isOwner: true }), COMPANY).on('GET', '/listings/6/responses', { body: [] });
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp('/orders/6');
    expect(await screen.findByText('Пока никто не откликнулся.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
    expect(server.find('DELETE', '/listings/6')).toHaveLength(0);
  });

  it('несуществующая публикация и чужой тип по адресу — страница 404', async () => {
    detailApi(makeListing({ id: 7, kind: 'order' }));
    renderApp('/freelancers/7');
    expect(await screen.findByRole('heading', { name: 'Страница не найдена' })).toBeInTheDocument();
  });

  it('ответ 404 от сервера — страница 404', async () => {
    signedInApi().on('GET', '/listings/404', { status: 404, body: { message: 'Публикация не найдена' } });
    renderApp('/orders/404');
    expect(await screen.findByRole('heading', { name: 'Страница не найдена' })).toBeInTheDocument();
  });
});
