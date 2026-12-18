import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { COMPANY, currentPath, makeListing, renderApp, signedInApi } from '../test/utils';

async function fillForm() {
  await userEvent.type(await screen.findByRole('textbox', { name: 'Название' }), 'Мобильное приложение');
  await userEvent.click(screen.getByRole('button', { name: 'Senior' }));
  await userEvent.click(screen.getByRole('button', { name: 'Разработка' }));
  await userEvent.click(screen.getByRole('button', { name: 'Гибрид' }));
  await userEvent.type(screen.getByRole('spinbutton', { name: 'Бюджет от, руб.' }), '120000');
  // Ввод с переводами строк через fireEvent: userEvent.type трактует Enter как отправку
  fireEvent.change(screen.getByRole('textbox', { name: 'Описание' }), {
    target: { value: 'Первый абзац.\n\n  Второй абзац.  \n\n\n' },
  });
}

describe('новая публикация', () => {
  it('компания создаёт заказ; описание делится на абзацы', async () => {
    const server = signedInApi(COMPANY)
      .on('POST', '/listings', { status: 201, body: makeListing({ id: 77, title: 'Мобильное приложение' }) })
      .on('GET', '/listings/77', { body: makeListing({ id: 77, title: 'Мобильное приложение', isOwner: true }) })
      .on('GET', '/listings/77/responses', { body: [] })
      .on('GET', '/listings/77/similar', { body: [] });
    renderApp('/new');

    expect(await screen.findByRole('heading', { name: 'Новый заказ' })).toBeInTheDocument();
    await fillForm();
    await userEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));

    await waitFor(() => expect(currentPath()).toBe('/orders/77'));
    expect(server.find('POST', '/listings')[0]!.body).toEqual({
      title: 'Мобильное приложение',
      level: 'Senior',
      category: 'Разработка',
      city: 'Казань',
      workMode: 'Гибрид',
      rate: 'Полная',
      price: 120000,
      description: ['Первый абзац.', 'Второй абзац.'],
    });
  });

  it('предпросмотр обновляется по мере ввода', async () => {
    signedInApi(COMPANY);
    renderApp('/new');
    await screen.findByRole('heading', { name: 'Предпросмотр' });
    const card = () => within(screen.getByRole('article'));
    expect(card().getByRole('heading')).toHaveTextContent('Название заказа');
    await fillForm();
    expect(card().getByRole('heading')).toHaveTextContent('Мобильное приложение');
    expect(screen.getByRole('article')).toHaveTextContent('от 120 000 руб.');
    expect(screen.getByRole('article')).toHaveTextContent('Студия Пиксель');
    // В предпросмотре нет ссылок и избранного
    expect(card().queryByRole('link')).toBeNull();
  });

  it('фрилансер создаёт услугу', async () => {
    signedInApi();
    renderApp('/new');
    expect(await screen.findByRole('heading', { name: 'Новая услуга' })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Цена от, руб.' })).toBeInTheDocument();
  });

  it('ошибка сервера остаётся на форме', async () => {
    signedInApi(COMPANY).on('POST', '/listings', { status: 400, body: { message: 'Некорректные данные: body/title' } });
    renderApp('/new');
    await fillForm();
    await userEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Некорректные данные');
    expect(currentPath()).toBe('/new');
    expect(screen.getByRole('button', { name: 'Опубликовать' })).toBeEnabled();
  });
});
