import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { COMPANY, currentPath, FREELANCER, META, mockApi, renderApp, signedInApi } from '../test/utils';

const catalog = { items: [], total: 0 };

describe('защита страниц', () => {
  it('гостя с закрытой страницы отправляет на вход, а после входа возвращает обратно', async () => {
    const server = mockApi()
      .on('GET', '/meta', { body: META })
      .on('GET', '/listings', { body: catalog })
      .on('POST', '/auth/login', { body: { token: 'new-token', user: FREELANCER } });
    renderApp('/freelancers');

    const login = await screen.findByRole('textbox', { name: 'Логин' });
    expect(currentPath()).toBe('/login');
    await userEvent.type(login, ' ivan ');
    await userEvent.type(screen.getByPlaceholderText('Пароль'), 'demo1234');
    await userEvent.click(screen.getByRole('button', { name: 'Войти' }));

    await waitFor(() => expect(currentPath()).toBe('/freelancers'));
    expect(server.find('POST', '/auth/login')[0]!.body).toEqual({ login: 'ivan', password: 'demo1234' });
    expect(localStorage.getItem('freelance-client:token')).toBe('new-token');
  });

  it('истёкший токен удаляется, пользователь попадает на вход', async () => {
    localStorage.setItem('freelance-client:token', 'expired');
    mockApi().on('GET', '/auth/me', { status: 401, body: { message: 'Нужно войти в аккаунт' } });
    renderApp('/orders');
    await screen.findByRole('textbox', { name: 'Логин' });
    expect(localStorage.getItem('freelance-client:token')).toBeNull();
  });

  it('если сервер недоступен, показывает ошибку и повтор, а не форму входа', async () => {
    localStorage.setItem('freelance-client:token', 'token');
    mockApi().on('GET', '/auth/me', { status: 503, body: { message: 'Сервер недоступен' } });
    renderApp('/orders');
    expect(await screen.findByText('Сервер недоступен')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument();
  });
});

describe('вход', () => {
  it('показывает сообщение сервера при неверном пароле', async () => {
    mockApi().on('POST', '/auth/login', { status: 401, body: { message: 'Неверный логин или пароль' } });
    renderApp('/login');
    await userEvent.type(screen.getByRole('textbox', { name: 'Логин' }), 'ivan');
    await userEvent.type(screen.getByPlaceholderText('Пароль'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный логин или пароль');
    expect(screen.getByRole('button', { name: 'Войти' })).toBeEnabled();
  });

  it('кнопка с глазом показывает и скрывает пароль', async () => {
    mockApi();
    renderApp('/login');
    const password = screen.getByPlaceholderText('Пароль');
    expect(password).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Показать пароль' }));
    expect(password).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Скрыть пароль' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('«Забыли пароль?» подсказывает демо-аккаунты', async () => {
    mockApi();
    renderApp('/login');
    await userEvent.click(screen.getByRole('button', { name: 'Забыли пароль?' }));
    expect(screen.getByText(/demo1234/)).toBeInTheDocument();
  });

  it('вошедшего пользователя сразу уводит в каталог', async () => {
    signedInApi().on('GET', '/listings', { body: catalog });
    renderApp('/login');
    await waitFor(() => expect(currentPath()).toBe('/orders'));
  });
});

describe('регистрация', () => {
  const fill = async () => {
    await userEvent.type(screen.getByRole('textbox', { name: 'Название компании' }), 'Студия Пиксель');
    await userEvent.type(screen.getByRole('textbox', { name: 'Логин' }), 'pixel');
    await userEvent.type(screen.getByPlaceholderText('Пароль'), 'secret12');
    const city = screen.getByRole('combobox', { name: 'Город' });
    await userEvent.clear(city);
    await userEvent.type(city, 'Казань');
  };

  it('компания регистрируется и попадает в профиль', async () => {
    const server = mockApi()
      .on('GET', '/meta', { body: META })
      .on('POST', '/auth/register', { status: 201, body: { token: 't', user: COMPANY } })
      .on('GET', /^\/me\//, { body: [] });
    renderApp('/register');

    await userEvent.click(screen.getByRole('button', { name: /Я компания/ }));
    expect(screen.getByRole('button', { name: /Я компания/ })).toHaveAttribute('aria-pressed', 'true');
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));

    await waitFor(() => expect(currentPath()).toBe('/profile'));
    expect(server.find('POST', '/auth/register')[0]!.body).toEqual({
      role: 'company',
      name: 'Студия Пиксель',
      login: 'pixel',
      password: 'secret12',
      city: 'Казань',
    });
    expect(await screen.findByRole('heading', { name: 'Студия Пиксель' })).toBeInTheDocument();
  });

  it('занятый логин — сообщение сервера под формой', async () => {
    mockApi()
      .on('GET', '/meta', { body: META })
      .on('POST', '/auth/register', { status: 409, body: { message: 'Этот логин уже занят' } });
    renderApp('/register');
    await userEvent.click(screen.getByRole('button', { name: /Я компания/ }));
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Этот логин уже занят');
    expect(currentPath()).toBe('/register');
    // Ошибка исчезает, как только логин начинают править
    await userEvent.type(screen.getByRole('textbox', { name: 'Логин' }), '2');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
