import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { COMPANY, currentPath, makeListing, renderApp, signedInApi, type ApiCall } from '../test/utils';

/** Каталог на «сервере»: фильтрует по kind и q, отдаёт страницы */
function catalogApi(total: number, user = undefined as Parameters<typeof signedInApi>[0]) {
  const all = Array.from({ length: total }, (_, i) => makeListing({ id: i + 1, title: `Заказ №${i + 1}` }));
  return signedInApi(user).on('GET', '/listings', (call: ApiCall) => {
    const q = call.query.get('q')?.toLowerCase() ?? '';
    const matching = all.filter((l) => l.title.toLowerCase().includes(q));
    const offset = Number(call.query.get('offset'));
    const limit = Number(call.query.get('limit'));
    return { body: { items: matching.slice(offset, offset + limit), total: matching.length } };
  });
}

const titles = () => screen.getAllByRole('article').map((a) => within(a).getByRole('heading').textContent);

describe('каталог', () => {
  it('показывает заказы и общее число; навигация выделяет текущий раздел', async () => {
    const server = catalogApi(3);
    renderApp('/orders');
    expect(await screen.findByText('Всего: 3')).toBeInTheDocument();
    expect(titles()).toEqual(['Заказ №1', 'Заказ №2', 'Заказ №3']);
    expect(server.find('GET', '/listings')[0]!.query.get('kind')).toBe('order');
    expect(screen.getByRole('link', { name: 'Заказы' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Фрилансеры' })).not.toHaveAttribute('aria-current');
  });

  it('поиск отправляется по кнопке и сохраняется в адресе', async () => {
    const server = catalogApi(12);
    renderApp('/orders');
    await screen.findByText('Всего: 12');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Поиск заказов' }), '№1');
    expect(server.find('GET', '/listings')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Найти' }));

    expect(await screen.findByText('Найдено: 4')).toBeInTheDocument();
    expect(server.find('GET', '/listings').at(-1)!.query.get('q')).toBe('№1');
    expect(currentPath()).toBe(`/orders?q=${encodeURIComponent('№1')}`);
  });

  it('фильтры передаются в запрос и считаются на кнопке', async () => {
    const server = catalogApi(2);
    renderApp('/orders');
    await screen.findByText('Всего: 2');

    await userEvent.click(screen.getByRole('button', { name: 'Фильтры' }));
    await userEvent.click(screen.getByRole('button', { name: 'Senior' }));
    await userEvent.click(screen.getByRole('button', { name: 'Middle' }));

    await waitFor(() => expect(server.find('GET', '/listings').at(-1)!.query.getAll('level')).toEqual(['Senior', 'Middle']));
    expect(screen.getByRole('button', { name: 'Фильтры, выбрано: 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Senior' })).toHaveAttribute('aria-pressed', 'true');

    // Сброс возвращает к исходному списку; он уже в кэше, поэтому без нового запроса
    await userEvent.click(screen.getByRole('button', { name: 'Сбросить всё' }));
    expect(currentPath()).toBe('/orders');
    expect(screen.getByRole('button', { name: 'Фильтры' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Всего: 2')).toBeInTheDocument();
  });

  it('фильтры из адреса применяются сразу, панель открыта', async () => {
    const server = catalogApi(1);
    renderApp('/orders?category=Дизайн&workMode=Гибрид');
    await screen.findByText('Найдено: 1');
    const query = server.find('GET', '/listings')[0]!.query;
    expect(query.getAll('category')).toEqual(['Дизайн']);
    expect(query.getAll('workMode')).toEqual(['Гибрид']);
    expect(screen.getByRole('region', { name: 'Фильтры' })).toBeInTheDocument();
  });

  it('«Показать ещё» догружает следующую страницу', async () => {
    const server = catalogApi(25);
    renderApp('/orders');
    await screen.findByText('Всего: 25');
    expect(screen.getAllByRole('article')).toHaveLength(20);

    await userEvent.click(screen.getByRole('button', { name: 'Показать ещё' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(25));
    expect(server.find('GET', '/listings').at(-1)!.query.get('offset')).toBe('20');
    expect(screen.queryByRole('button', { name: 'Показать ещё' })).toBeNull();
  });

  it('пустой результат предлагает сбросить поиск', async () => {
    catalogApi(3);
    renderApp('/orders?q=нет-такого');
    expect(await screen.findByText(/Ничего не нашлось/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Сбросить поиск' }));
    expect(await screen.findByText('Всего: 3')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('ошибка загрузки показывается с повтором', async () => {
    signedInApi().on('GET', '/listings', { status: 500, body: { message: 'Внутренняя ошибка сервера' } });
    renderApp('/orders');
    expect(await screen.findByText('Внутренняя ошибка сервера')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument();
  });

  it('кнопка создания — компаниям в заказах, фрилансерам в услугах', async () => {
    catalogApi(1, COMPANY);
    renderApp('/orders');
    expect(await screen.findByRole('link', { name: 'Новый заказ' })).toHaveAttribute('href', '#/new');
    await userEvent.click(screen.getByRole('link', { name: 'Фрилансеры' }));
    await screen.findByText('Всего: 1');
    expect(screen.queryByRole('link', { name: 'Предложить услугу' })).toBeNull();
  });
});
