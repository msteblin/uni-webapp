import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Page } from '../components/Layouts';
import { ListingCard } from '../components/ListingCards';
import { Avatar, AuthorMedia, buttonClass, focusRing, Icon, Notice, QueryState, Tag } from '../components/ui';
import { useAuth, useUser } from '../lib/auth';
import { cx, formatDate } from '../lib/format';
import { useMyFavorites, useMyListings, useMyResponses } from '../lib/queries';
import type { Listing } from '../lib/types';

type Tab = 'favorites' | 'responses' | 'listings';
const TABS: Tab[] = ['favorites', 'responses', 'listings'];

export function Profile() {
  const user = useUser();
  const { logout } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab') as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'favorites';
  const isCompany = user.role === 'company';

  const favorites = useMyFavorites();
  const responses = useMyResponses();
  const mine = useMyListings();

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'favorites', label: 'Избранное', count: favorites.data?.length },
    { id: 'responses', label: 'Мои отклики', count: responses.data?.length },
    { id: 'listings', label: isCompany ? 'Мои заказы' : 'Мои услуги', count: mine.data?.length },
  ];

  return (
    <Page>
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex gap-4">
          {isCompany ? (
            <AuthorMedia author={user} size="lg" />
          ) : (
            <Avatar
              name={user.name}
              photo={user.avatarUrl}
              className="size-24 shrink-0 border-6 border-ink text-4xl shadow-hard sm:size-[196px] sm:text-7xl"
            />
          )}
          <div className="min-w-0">
            <p className="text-xl font-bold text-muted sm:text-4xl">{isCompany ? 'Компания' : 'Фрилансер'}</p>
            <h1 className="mt-2 text-2xl font-bold leading-tight sm:mt-7 sm:text-[40px]">{user.name}</h1>
            <ul className="mt-3 flex flex-wrap gap-2 sm:mt-6" aria-label="О себе">
              <Tag accent>@{user.login}</Tag>
              <Tag>г. {user.city}</Tag>
            </ul>
          </div>
        </div>
        <div className="flex flex-wrap gap-4">
          <Link to="/new" className={cx(buttonClass('orange'), 'h-16 text-lg sm:h-20 sm:text-2xl')}>
            <Icon name="add" className="text-[32px]" />
            {isCompany ? 'Новый заказ' : 'Предложить услугу'}
          </Link>
          <button type="button" onClick={logout} className={cx(buttonClass('cream'), 'h-16 text-lg sm:h-20 sm:text-2xl')}>
            <Icon name="logout" className="text-[32px]" />
            Выйти
          </button>
        </div>
      </header>

      <div role="tablist" aria-label="Разделы профиля" className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-3 sm:gap-6">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="tab-panel"
            onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={cx(
              'flex h-14 items-center justify-center gap-3 border-6 border-ink text-lg font-bold shadow-hard transition hover:brightness-105 sm:h-20 sm:text-2xl',
              tab === t.id ? 'bg-brand-orange' : 'bg-brand-yellow',
              focusRing,
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="border-4 border-ink bg-white px-2 text-base sm:text-xl">{t.count}</span>}
          </button>
        ))}
      </div>

      <section id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-8">
        {tab === 'favorites' &&
          (favorites.data ? (
            <CardGrid
              items={favorites.data.map((listing) => ({ listing }))}
              empty={<>В избранном пока пусто. Нажмите на сердечко у заказа или фрилансера, чтобы сохранить его.</>}
            />
          ) : (
            <QueryState error={favorites.error} onRetry={() => favorites.refetch()} />
          ))}
        {tab === 'responses' &&
          (responses.data ? (
            <CardGrid
              items={responses.data.map(({ listing, createdAt, message }) => ({
                listing,
                caption: `Отклик от ${formatDate(createdAt)}${message ? ` — «${message}»` : ''}`,
              }))}
              empty={<>Вы ещё не откликались. Откройте публикацию и нажмите «Откликнуться».</>}
            />
          ) : (
            <QueryState error={responses.error} onRetry={() => responses.refetch()} />
          ))}
        {tab === 'listings' &&
          (mine.data ? (
            <CardGrid
              items={mine.data.map((listing) => ({
                listing,
                caption: listing.responseCount ? `Откликов: ${listing.responseCount}` : 'Откликов пока нет',
              }))}
              empty={
                <>
                  {isCompany ? 'У вас пока нет заказов.' : 'У вас пока нет опубликованных услуг.'}{' '}
                  <Link to="/new" className="italic underline underline-offset-4 hover:text-brand-orange">
                    Создать
                  </Link>
                </>
              }
            />
          ) : (
            <QueryState error={mine.error} onRetry={() => mine.refetch()} />
          ))}
      </section>
    </Page>
  );
}

function CardGrid({ items, empty }: { items: { listing: Listing; caption?: string }[]; empty: ReactNode }) {
  if (!items.length) return <Notice icon="inbox">{empty}</Notice>;
  return (
    <ul className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {items.map(({ listing, caption }) => (
        <li key={listing.id}>
          {caption && <p className="mb-2 line-clamp-2 text-base italic text-muted sm:text-xl">{caption}</p>}
          <ListingCard listing={listing} />
        </li>
      ))}
    </ul>
  );
}
