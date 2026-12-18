import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Page } from '../components/Layouts';
import { ListingCard } from '../components/ListingCards';
import { AuthorMedia, buttonClass, ErrorText, Icon, ListingTags, Notice, QueryState } from '../components/ui';
import { ApiError } from '../lib/api';
import { cx, formatDate, priceShort } from '../lib/format';
import { useDeleteListing, useListing, useListingResponses, useResponseMutation, useSimilar } from '../lib/queries';
import type { Listing, ListingKind } from '../lib/types';
import { NotFound } from './NotFound';

/** Экраны «Заказ» и «Предложение фрилансера» */
export function ListingDetail({ kind }: { kind: ListingKind }) {
  const id = Number(useParams().id);
  const listing = useListing(id);

  // /orders/:id открывает только заказы, /freelancers/:id — только услуги
  if ((listing.error instanceof ApiError && listing.error.status === 404) || !Number.isInteger(id) || (listing.data && listing.data.kind !== kind)) {
    return <NotFound embedded />;
  }
  if (!listing.data) {
    return (
      <Page>
        <QueryState error={listing.error} onRetry={() => listing.refetch()} />
      </Page>
    );
  }
  // key сбрасывает состояние формы при переходе к похожей публикации
  return <Detail key={listing.data.id} listing={listing.data} />;
}

function Detail({ listing }: { listing: Listing }) {
  const similar = useSimilar(listing.id);

  const facts = [
    ['Режим работы', listing.workMode],
    ['Город', listing.city],
    ['Ставка', listing.rate],
    ['Зарплата', priceShort(listing.price)],
  ];

  return (
    <Page className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-8">
      <article>
        <header className="flex gap-4">
          <AuthorMedia author={listing.author} size="lg" />
          <div className="min-w-0">
            <p className="text-xl font-bold text-muted sm:text-4xl">{listing.author.name}</p>
            <h1 className="mt-2 text-2xl font-bold leading-tight sm:mt-7 sm:text-[40px]">{listing.title}</h1>
            <ListingTags listing={listing} className="mt-3 sm:mt-6" />
          </div>
        </header>

        <div className="mt-8 space-y-7 text-lg leading-[1.17] sm:mt-10 sm:px-4 sm:text-2xl sm:leading-[1.17]">
          {listing.description.map((block, index) =>
            typeof block === 'string' ? (
              <p key={index} className="whitespace-pre-line">
                {block}
              </p>
            ) : (
              <div key={index}>
                <p>{block.title}</p>
                <ul className="mt-2 list-disc space-y-1 pl-8 marker:text-brand-orange">
                  {block.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ),
          )}
        </div>
      </article>

      <aside>
        <dl className="space-y-5 text-lg sm:pt-2 sm:text-2xl">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="italic text-muted">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-10 sm:mt-[52px]">{listing.isOwner ? <OwnerPanel listing={listing} /> : <RespondPanel listing={listing} />}</div>

        {similar.data && similar.data.length > 0 && (
          <>
            <h2 className="mt-8 text-center text-2xl sm:text-[32px]">
              {listing.kind === 'order' ? 'Похожие заказы' : 'Похожие фрилансеры'}
            </h2>
            <ul className="mt-4 flex flex-col gap-4">
              {similar.data.map((item) => (
                <li key={item.id}>
                  <ListingCard listing={item} />
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </Page>
  );
}

/** Кнопка «Откликнуться» с необязательным сообщением */
function RespondPanel({ listing }: { listing: Listing }) {
  const mutation = useResponseMutation(listing.id);
  const [withMessage, setWithMessage] = useState(false);
  const [message, setMessage] = useState('');
  const responded = mutation.isPending ? mutation.variables.respond : listing.hasResponded;

  function toggle() {
    mutation.mutate(
      { respond: !responded, message: message.trim() || undefined },
      {
        onSuccess: () => {
          setWithMessage(false);
          setMessage('');
        },
      },
    );
  }

  return (
    <>
      {withMessage && !responded && (
        <div className="mb-6">
          <label htmlFor="response-message" className="mb-3 block text-lg italic text-muted sm:text-2xl">
            Сообщение автору
          </label>
          <textarea
            id="response-message"
            rows={4}
            maxLength={2000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Коротко о себе, сроки и вопросы по задаче"
            className="w-full resize-y border-6 border-ink bg-cream-light px-4 py-3 text-lg shadow-hard placeholder:italic placeholder:text-muted focus:bg-white focus:outline-none sm:px-6 sm:text-2xl"
          />
        </div>
      )}
      <button
        type="button"
        aria-pressed={responded}
        disabled={mutation.isPending}
        onClick={toggle}
        className={cx(buttonClass(responded ? 'cream' : 'yellow'), 'h-[72px] w-full text-xl sm:h-[84px] sm:text-2xl')}
      >
        {responded && <Icon name="check_circle" className="text-[32px]" />}
        {responded ? 'Отклик отправлен' : 'Откликнуться'}
      </button>
      {mutation.isError && (
        <div className="mt-4">
          <ErrorText>{mutation.error.message}</ErrorText>
        </div>
      )}
      <p className="mt-4 text-center text-base text-muted sm:text-xl">
        {responded ? (
          'Нажмите ещё раз, чтобы отозвать отклик. Все отклики — в профиле.'
        ) : (
          <button
            type="button"
            onClick={() => setWithMessage((v) => !v)}
            aria-expanded={withMessage}
            aria-controls="response-message"
            className="italic underline underline-offset-4 hover:text-brand-orange"
          >
            {withMessage ? 'Откликнуться без сообщения' : 'Добавить сообщение к отклику'}
          </button>
        )}
      </p>
    </>
  );
}

/** Для автора: удаление и список откликнувшихся */
function OwnerPanel({ listing }: { listing: Listing }) {
  const navigate = useNavigate();
  const remove = useDeleteListing();
  const responses = useListingResponses(listing.id, true);

  async function onDelete() {
    if (!window.confirm('Удалить публикацию вместе с откликами? Это действие нельзя отменить.')) return;
    await remove.mutateAsync(listing.id);
    navigate('/profile?tab=listings', { replace: true });
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto]">
        <p className="flex h-[72px] items-center justify-center gap-2 border-6 border-ink bg-cream-light text-xl font-bold sm:h-[84px] sm:text-2xl">
          <Icon name="verified" className="text-[32px]" />
          Ваша публикация
        </p>
        <button
          type="button"
          onClick={onDelete}
          disabled={remove.isPending}
          className={cx(buttonClass('orange'), 'h-[72px] text-xl sm:h-[84px] sm:text-2xl')}
        >
          <Icon name="delete" className="text-[32px]" />
          Удалить
        </button>
      </div>
      {remove.isError && (
        <div className="mt-4">
          <ErrorText>{remove.error.message}</ErrorText>
        </div>
      )}

      <h2 className="mt-8 text-center text-2xl sm:text-[32px]">Отклики{responses.data ? ` (${responses.data.length})` : ''}</h2>
      {!responses.data ? (
        <QueryState error={responses.error} onRetry={() => responses.refetch()} className="mt-4" />
      ) : responses.data.length ? (
        <ul className="mt-4 flex flex-col gap-4">
          {responses.data.map((response) => (
            <li key={response.user.id} className="flex gap-4 border-6 border-ink bg-cream-light p-4 shadow-hard sm:p-6">
              <AuthorMedia author={response.user} size="xs" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-lg sm:text-2xl">
                  <span className="font-bold">{response.user.name}</span>
                  <span className="text-base italic text-muted sm:text-xl">{formatDate(response.createdAt)}</span>
                </p>
                <p className="text-base text-muted sm:text-xl">г. {response.user.city}</p>
                {response.message && <p className="mt-2 whitespace-pre-line text-lg sm:text-xl">{response.message}</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Notice icon="hourglass_empty" className="mt-4">
          Пока никто не откликнулся.
        </Notice>
      )}
    </>
  );
}
