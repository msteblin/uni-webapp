import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeListing, mockApi, renderWithProviders } from '../test/utils';
import { ListingCard, listingPath, ListingRow } from './ListingCards';

describe('listingPath', () => {
  it('ведёт заказы в /orders, услуги — в /freelancers', () => {
    expect(listingPath({ kind: 'order', id: 3 })).toBe('/orders/3');
    expect(listingPath({ kind: 'offer', id: 4 })).toBe('/freelancers/4');
  });
});

describe('ListingRow', () => {
  it('заказ: автор, теги, город, формат и цена; ссылка на карточку', () => {
    mockApi();
    const listing = makeListing({ id: 7, city: 'Казань', workMode: 'Гибрид', price: 60000 });
    renderWithProviders(<ListingRow listing={listing} />);
    const card = screen.getByRole('article');

    expect(within(card).getByText('Компания')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Дизайн макета вебсайта' })).toHaveAttribute('href', '/orders/7');
    expect(card).toHaveTextContent('г. Казань');
    expect(card).toHaveTextContent('Гибрид');
    expect(card).toHaveTextContent('от 60 000 руб.');
    expect(within(card).getByRole('button', { name: 'Добавить в избранное' })).toBeInTheDocument();
  });

  it('услуга: только цена, без города и формата — как в макете', () => {
    mockApi();
    renderWithProviders(<ListingRow listing={makeListing({ kind: 'offer', id: 8 })} />);
    const card = screen.getByRole('article');
    expect(within(card).getByRole('link')).toHaveAttribute('href', '/freelancers/8');
    expect(card).not.toHaveTextContent('г. Москва');
    expect(card).not.toHaveTextContent('Удалённо');
  });

  it('предпросмотр: без ссылки и кнопки избранного', () => {
    renderWithProviders(<ListingRow listing={makeListing()} preview />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('heading')).toHaveTextContent('Дизайн макета вебсайта');
  });
});

describe('ListingCard', () => {
  it('компактная карточка с заголовком-ссылкой', () => {
    mockApi();
    renderWithProviders(<ListingCard listing={makeListing({ id: 9, title: 'Логотип' })} />);
    expect(screen.getByRole('link', { name: 'Логотип' })).toHaveAttribute('href', '/orders/9');
  });
});
