import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useListing } from '../lib/queries';
import { COMPANY, FREELANCER, makeListing, mockApi, renderWithProviders } from '../test/utils';
import { AuthorMedia, Avatar, FavoriteButton, initials, ListingTags, QueryState } from './ui';

describe('initials', () => {
  it('берёт первые буквы двух первых слов', () => {
    expect(initials('Иванов Иван Иванович')).toBe('ИИ');
    expect(initials('  студия   пиксель ')).toBe('СП');
    expect(initials('Кодекс')).toBe('К');
  });
});

describe('AuthorMedia', () => {
  it('компания: значок и подпись логотипа в его цвете', () => {
    const { container } = render(<AuthorMedia author={COMPANY} size="md" />);
    const box = container.firstElementChild as HTMLElement;
    expect(box).toHaveStyle({ color: '#141414' });
    expect(box).toHaveTextContent('business');
    expect(box).toHaveTextContent('СП');
  });

  it('компания без логотипа получает заглушку с инициалами', () => {
    const { container } = render(<AuthorMedia author={{ ...COMPANY, logo: null, name: 'Новая Фирма' }} size="md" />);
    expect(container).toHaveTextContent('НФ');
  });

  it('фрилансер: фото, а без фото — инициалы', () => {
    const { container, rerender } = render(<AuthorMedia author={FREELANCER} size="md" />);
    expect(container.querySelector('img')).toHaveAttribute('src', FREELANCER.avatarUrl);
    rerender(<AuthorMedia author={{ ...FREELANCER, avatarUrl: null }} size="md" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('ИИ');
  });
});

describe('Avatar', () => {
  it('фото декоративное: alt пустой', () => {
    const { container } = render(<Avatar name="Анна" photo="https://example.com/a.jpg" />);
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });
});

describe('ListingTags', () => {
  it('показывает уровень и категорию', () => {
    render(<ListingTags listing={{ level: 'Senior', category: 'Видео' }} />);
    expect(screen.getByRole('list', { name: 'Теги' })).toHaveTextContent('SeniorВидео');
  });
});

describe('FavoriteButton', () => {
  it('добавляет в избранное и после перезагрузки данных остаётся нажатой', async () => {
    // Состояние на «сервере»: кнопка берёт публикацию из запроса, как на страницах приложения
    const listing = makeListing({ id: 42 });
    let favorite = false;
    const server = mockApi()
      .on('GET', '/listings/42', () => ({ body: { ...listing, isFavorite: favorite } }))
      .on('PUT', '/listings/42/favorite', () => {
        favorite = true;
        return { status: 204 };
      });
    function FromQuery() {
      const query = useListing(42);
      return query.data ? <FavoriteButton listing={query.data} shape="square" /> : null;
    }
    renderWithProviders(<FromQuery />);

    const button = await screen.findByRole('button', { name: 'Добавить в избранное' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(button);

    expect(await screen.findByRole('button', { name: 'Убрать из избранного' })).toHaveAttribute('aria-pressed', 'true');
    // После изменения публикация перезапрошена
    await waitFor(() => expect(server.find('GET', '/listings/42')).toHaveLength(2));
    expect(screen.getByRole('button', { name: 'Убрать из избранного' })).toBeInTheDocument();
  });

  it('убирает из избранного запросом DELETE', async () => {
    const server = mockApi().on('DELETE', /\/favorite$/, { status: 204 });
    const listing = makeListing({ isFavorite: true });
    renderWithProviders(<FavoriteButton listing={listing} shape="tall" />);
    await userEvent.click(screen.getByRole('button', { name: 'Убрать из избранного' }));
    await waitFor(() => expect(server.find('DELETE', `/listings/${listing.id}/favorite`)).toHaveLength(1));
  });

  it('не показывается на своей публикации', () => {
    renderWithProviders(<FavoriteButton listing={makeListing({ isOwner: true })} shape="square" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('QueryState', () => {
  it('без ошибки показывает загрузку', () => {
    render(<QueryState />);
    expect(screen.getByRole('status')).toHaveTextContent('Загрузка…');
  });

  it('с ошибкой показывает сообщение и кнопку повтора', async () => {
    let retried = 0;
    render(<QueryState error={new Error('Сервер недоступен')} onRetry={() => retried++} />);
    expect(screen.getByText('Сервер недоступен')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(retried).toBe(1);
  });
});
