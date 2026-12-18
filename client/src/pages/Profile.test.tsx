import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { COMPANY, currentPath, FREELANCER, makeListing, renderApp, signedInApi } from '../test/utils';

function profileApi(user = FREELANCER) {
  return signedInApi(user)
    .on('GET', '/me/favorites', { body: [makeListing({ id: 1, title: 'Избранный заказ', isFavorite: true })] })
    .on('GET', '/me/responses', {
      body: [
        { listing: makeListing({ id: 2, title: 'Заказ с откликом', hasResponded: true }), message: 'Готов', createdAt: '2026-11-15T12:00:00Z' },
        { listing: makeListing({ id: 3, title: 'Без сообщения', hasResponded: true }), message: null, createdAt: '2026-11-14T12:00:00Z' },
      ],
    })
    .on('GET', '/me/listings', { body: [] })
    .on('POST', '/auth/logout', { status: 204 })
    .on('GET', '/listings', { body: { items: [], total: 0 } });
}

describe('профиль', () => {
  it('показывает данные пользователя и счётчики вкладок', async () => {
    profileApi();
    renderApp('/profile');
    expect(await screen.findByRole('heading', { name: 'Иванов Иван' })).toBeInTheDocument();
    expect(screen.getByText('@ivan')).toBeInTheDocument();
    expect(screen.getByText('Фрилансер')).toBeInTheDocument();

    // Счётчики появляются, когда загрузятся списки
    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Избранное1', 'Мои отклики2', 'Мои услуги0']),
    );
    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Избранный заказ');
  });

  it('вкладки переключаются и запоминаются в адресе', async () => {
    profileApi();
    renderApp('/profile');
    await userEvent.click(await screen.findByRole('tab', { name: /Мои отклики/ }));
    expect(currentPath()).toBe('/profile?tab=responses');

    const panel = within(screen.getByRole('tabpanel'));
    expect(panel.getByText('Отклик от 15 ноября — «Готов»')).toBeInTheDocument();
    expect(panel.getByText('Отклик от 14 ноября')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Мои услуги/ }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('У вас пока нет опубликованных услуг.');
  });

  it('неизвестная вкладка в адресе открывает избранное', async () => {
    profileApi();
    renderApp('/profile?tab=hack');
    expect(await screen.findByRole('tab', { name: /Избранное/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('у компании — заказы и кнопка «Новый заказ»', async () => {
    profileApi(COMPANY);
    renderApp('/profile');
    expect(await screen.findByRole('tab', { name: /Мои заказы/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Новый заказ' })).toHaveAttribute('href', '#/new');
    expect(screen.getByText('Компания')).toBeInTheDocument();
  });

  it('выход завершает сессию и после повторного входа ведёт в каталог', async () => {
    const server = profileApi().on('POST', '/auth/login', { body: { token: 'next', user: FREELANCER } });
    renderApp('/profile');
    await userEvent.click(await screen.findByRole('button', { name: 'Выйти' }));

    await waitFor(() => expect(currentPath()).toBe('/login'));
    expect(localStorage.getItem('freelance-client:token')).toBeNull();
    await waitFor(() => expect(server.find('POST', '/auth/logout')).toHaveLength(1));
    expect(server.find('POST', '/auth/logout')[0]!.headers.Authorization).toBe('Bearer test-token');

    // Регрессия: раньше после выхода и входа пользователя возвращало в профиль
    await userEvent.type(screen.getByRole('textbox', { name: 'Логин' }), 'ivan');
    await userEvent.type(screen.getByPlaceholderText('Пароль'), 'demo1234');
    await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
    await waitFor(() => expect(currentPath()).toBe('/orders'));
  });
});
