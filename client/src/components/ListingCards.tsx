import { Link } from 'react-router';
import { priceLong } from '../lib/format';
import type { Listing } from '../lib/types';
import { AuthorMedia, FavoriteButton, ListingTags } from './ui';

export const listingPath = (listing: Pick<Listing, 'kind' | 'id'>) =>
  `/${listing.kind === 'order' ? 'orders' : 'freelancers'}/${listing.id}`;

/** Ссылка на всю карточку; кнопка избранного лежит поверх (z-10) */
function StretchedLink({ listing }: { listing: Listing }) {
  return (
    <Link
      to={listingPath(listing)}
      className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-4 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand-orange"
    >
      {listing.title}
    </Link>
  );
}

/** Строка каталога: экраны «Заказы» и «Фрилансеры» */
export function ListingRow({ listing, preview = false }: { listing: Listing; preview?: boolean }) {
  return (
    <article className="relative flex gap-3 border-6 border-ink bg-cream-light p-3 shadow-hard transition hover:-translate-y-0.5 hover:bg-white sm:gap-8 sm:p-[18px]">
      <div className="self-center">
        <AuthorMedia author={listing.author} size="md" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 self-center md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="min-w-0">
          <p className="text-base text-muted sm:text-2xl">{listing.author.name}</p>
          <h2 className="text-xl font-bold leading-tight sm:text-4xl">
            {preview ? listing.title : <StretchedLink listing={listing} />}
          </h2>
          <ListingTags listing={listing} className="mt-1" />
        </div>
        {listing.kind === 'order' ? (
          <div className="shrink-0 md:text-right">
            <p className="text-base text-muted sm:text-2xl">г. {listing.city}</p>
            <p className="text-lg font-bold leading-tight sm:text-4xl">{listing.workMode}</p>
            <p className="text-lg font-bold leading-tight sm:text-4xl">{priceLong(listing.price)}</p>
          </div>
        ) : (
          <p className="shrink-0 text-lg font-bold leading-tight sm:text-4xl md:text-right">{priceLong(listing.price)}</p>
        )}
      </div>
      {!preview && <FavoriteButton listing={listing} shape="tall" />}
    </article>
  );
}

/** Компактная карточка: «Похожие заказы», профиль */
export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <article className="relative flex items-center gap-4 border-6 border-ink bg-cream-light px-4 py-6 shadow-hard transition hover:-translate-y-0.5 hover:bg-white sm:gap-7 sm:px-8 sm:py-10">
      <AuthorMedia author={listing.author} size={listing.kind === 'order' ? 'sm' : 'md'} />
      <div className="min-w-0 flex-1">
        <p className="text-base text-muted sm:text-2xl">{listing.author.name}</p>
        <h3 className="text-xl font-bold leading-tight sm:text-4xl">
          <StretchedLink listing={listing} />
        </h3>
        <ListingTags listing={listing} className="mt-2" />
      </div>
      <FavoriteButton listing={listing} shape="square" />
    </article>
  );
}
