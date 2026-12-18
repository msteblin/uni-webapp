import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Page } from '../components/Layouts';
import { ListingRow } from '../components/ListingCards';
import { buttonClass, Chip, Icon, Notice, QueryState } from '../components/ui';
import { useUser } from '../lib/auth';
import { cx } from '../lib/format';
import { useListings, useMeta } from '../lib/queries';
import type { ListingKind, Meta } from '../lib/types';

/** Фильтр → параметр в адресе страницы и в запросе к API */
const FILTERS = [
  { param: 'level', label: 'Уровень', options: (meta: Meta) => meta.levels },
  { param: 'category', label: 'Категория', options: (meta: Meta) => meta.categories },
  { param: 'workMode', label: 'Формат работы', options: (meta: Meta) => meta.workModes },
] as const;

/** Экраны «Заказы» и «Фрилансеры»: поиск, фильтры и список */
export function Catalog({ kind }: { kind: ListingKind }) {
  const user = useUser();
  const meta = useMeta();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(() => FILTERS.some((f) => params.has(f.param)));
  const query = params.get('q') ?? '';
  const [draft, setDraft] = useState(query);

  const listings = useListings({
    kind,
    q: query || undefined,
    level: params.getAll('level'),
    category: params.getAll('category'),
    workMode: params.getAll('workMode'),
  });
  const items = listings.data?.pages.flatMap((page) => page.items) ?? [];
  const total = listings.data?.pages[0]?.total ?? 0;

  const activeFilters = FILTERS.reduce((n, f) => n + params.getAll(f.param).length, 0);

  function update(mutate: (next: URLSearchParams) => void) {
    const next = new URLSearchParams(params);
    mutate(next);
    setParams(next, { replace: true });
  }

  function toggle(param: string, value: string) {
    update((next) => {
      const values = next.getAll(param);
      next.delete(param);
      const updated = values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
      updated.forEach((v) => next.append(param, v));
    });
  }

  function search(event: FormEvent) {
    event.preventDefault();
    update((next) => (draft.trim() ? next.set('q', draft.trim()) : next.delete('q')));
  }

  function reset() {
    setDraft('');
    setParams(new URLSearchParams(), { replace: true });
  }

  const title = kind === 'order' ? 'Заказы' : 'Фрилансеры';
  // Компании создают заказы, фрилансеры — предложения
  const canCreate = (user.role === 'company') === (kind === 'order');

  return (
    <Page>
      <h1 className="sr-only">{title}</h1>

      <form onSubmit={search} role="search" className="flex items-stretch gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          aria-controls="filters"
          aria-label={activeFilters ? `Фильтры, выбрано: ${activeFilters}` : 'Фильтры'}
          className={cx(
            'relative grid w-14 shrink-0 place-items-center border-6 border-ink shadow-hard transition sm:w-16',
            'focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ink',
            filtersOpen || activeFilters ? 'bg-brand-yellow' : 'bg-cream-light hover:bg-white',
          )}
        >
          <Icon name="filter_alt" className="text-[32px] sm:text-[40px]" />
          {activeFilters > 0 && (
            <span className="absolute -right-3 -top-3 grid size-7 place-items-center border-4 border-ink bg-brand-orange text-sm font-bold">
              {activeFilters}
            </span>
          )}
        </button>
        <div className="flex h-20 min-w-0 flex-1 items-center gap-4 border-6 border-ink bg-cream-light pl-5 pr-4 shadow-hard focus-within:bg-white sm:h-[108px] sm:pl-8 sm:pr-8">
          <label htmlFor="search" className="sr-only">
            {kind === 'order' ? 'Поиск заказов' : 'Поиск фрилансеров'}
          </label>
          <input
            id="search"
            type="search"
            maxLength={100}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Поиск..."
            className="min-w-0 flex-1 bg-transparent text-xl placeholder:italic placeholder:text-muted focus:outline-none sm:text-2xl"
          />
          <button
            type="submit"
            aria-label="Найти"
            className="grid size-12 shrink-0 place-items-center border-4 border-ink bg-brand-orange shadow-hard-sm transition hover:brightness-105 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ink active:translate-x-0.5 active:translate-y-1 active:shadow-none sm:size-16"
          >
            <Icon name="search" className="text-[28px] sm:text-[40px]" />
          </button>
        </div>
      </form>

      {filtersOpen && meta.data && (
        <section id="filters" aria-label="Фильтры" className="mt-8 border-6 border-ink bg-cream-light p-4 shadow-hard sm:p-6">
          <div className="grid gap-6 lg:grid-cols-3">
            {FILTERS.map((filter) => (
              <fieldset key={filter.param}>
                <legend className="mb-3 text-lg italic text-muted sm:text-2xl">{filter.label}</legend>
                <div className="flex flex-wrap gap-2">
                  {filter.options(meta.data).map((option) => (
                    <Chip
                      key={option}
                      active={params.getAll(filter.param).includes(option)}
                      onClick={() => toggle(filter.param, option)}
                    >
                      {option}
                    </Chip>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          {activeFilters > 0 && (
            <button type="button" onClick={reset} className="mt-6 text-lg italic underline underline-offset-4 hover:text-brand-orange sm:text-xl">
              Сбросить всё
            </button>
          )}
        </section>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 sm:mt-10">
        <p className="text-lg text-muted sm:text-2xl" aria-live="polite">
          {listings.isSuccess && (query || activeFilters ? `Найдено: ${total}` : `Всего: ${total}`)}
        </p>
        {canCreate && (
          <Link to="/new" className={cx(buttonClass('orange'), 'h-14 text-lg sm:h-16 sm:text-2xl')}>
            <Icon name="add" className="text-[32px]" />
            {kind === 'order' ? 'Новый заказ' : 'Предложить услугу'}
          </Link>
        )}
      </div>

      {!listings.isSuccess ? (
        <QueryState error={listings.error} onRetry={() => listings.refetch()} className="mt-4" />
      ) : items.length ? (
        <>
          <ul className="mt-4 flex flex-col gap-4">
            {items.map((listing) => (
              <li key={listing.id}>
                <ListingRow listing={listing} />
              </li>
            ))}
          </ul>
          {listings.hasNextPage && (
            <button
              type="button"
              onClick={() => listings.fetchNextPage()}
              disabled={listings.isFetchingNextPage}
              className={cx(buttonClass('yellow'), 'mx-auto mt-10 h-16 px-10 text-lg sm:h-20 sm:text-2xl')}
            >
              {listings.isFetchingNextPage ? 'Загрузка…' : 'Показать ещё'}
            </button>
          )}
        </>
      ) : (
        <Notice icon="search_off" className="mt-4">
          <p>Ничего не нашлось. Попробуйте изменить запрос или фильтры.</p>
          {(query || activeFilters > 0) && (
            <button type="button" onClick={reset} className={cx(buttonClass('yellow'), 'mt-4 h-14 text-lg sm:text-xl')}>
              Сбросить поиск
            </button>
          )}
        </Notice>
      )}
    </Page>
  );
}
