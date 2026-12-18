import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Page } from '../components/Layouts';
import { listingPath, ListingRow } from '../components/ListingCards';
import { buttonClass, Chip, ErrorText, QueryState } from '../components/ui';
import { useUser } from '../lib/auth';
import { cx } from '../lib/format';
import { useCreateListing, useMeta } from '../lib/queries';
import type { Level, Listing, ListingFields, Meta, Rate, WorkMode } from '../lib/types';

const boxClass =
  'w-full border-6 border-ink bg-cream-light px-4 text-xl shadow-hard placeholder:italic placeholder:text-muted focus:bg-white focus:outline-none sm:px-6 sm:text-2xl';

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-3 block text-lg italic text-muted sm:text-2xl">
        {label}
      </label>
      {children}
    </div>
  );
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-3 text-lg italic text-muted sm:text-2xl">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip key={option} active={value === option} onClick={() => onChange(option)}>
            {option}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/** Создание заказа (для компаний) или услуги (для фрилансеров) */
export function NewListing() {
  const meta = useMeta();
  if (!meta.data) {
    return (
      <Page>
        <QueryState error={meta.error} onRetry={() => meta.refetch()} />
      </Page>
    );
  }
  return <ListingForm meta={meta.data} />;
}

function ListingForm({ meta }: { meta: Meta }) {
  const user = useUser();
  const navigate = useNavigate();
  const create = useCreateListing();
  const isCompany = user.role === 'company';

  const [form, setForm] = useState({
    title: '',
    level: (meta.levels[1] ?? meta.levels[0]) as Level,
    category: meta.categories[0]!,
    city: user.city,
    workMode: meta.workModes[0] as WorkMode,
    rate: meta.rates[0] as Rate,
    price: '',
    description: '',
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const fields: ListingFields = {
    title: form.title.trim(),
    level: form.level,
    category: form.category,
    city: form.city.trim(),
    workMode: form.workMode,
    rate: form.rate,
    price: Number(form.price) || 0,
    description: form.description
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean),
  };

  const preview: Listing = {
    ...fields,
    title: fields.title || (isCompany ? 'Название заказа' : 'Название услуги'),
    city: fields.city || user.city,
    id: 0,
    kind: isCompany ? 'order' : 'offer',
    author: user,
    createdAt: '',
    updatedAt: '',
    responseCount: 0,
    isFavorite: false,
    hasResponded: false,
    isOwner: true,
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const listing = await create.mutateAsync(fields).catch(() => null);
    if (listing) navigate(listingPath(listing));
  }

  return (
    <Page className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-8">
      <form onSubmit={submit} className="flex flex-col gap-8">
        <div>
          <h1 className="text-2xl font-bold sm:text-[40px]">{isCompany ? 'Новый заказ' : 'Новая услуга'}</h1>
          <p className="mt-2 text-lg text-muted sm:text-2xl">
            {isCompany ? 'Опишите задачу — фрилансеры откликнутся на неё.' : 'Расскажите, что вы умеете, — компании смогут вам написать.'}
          </p>
        </div>

        <Field label="Название" htmlFor="title">
          <input
            id="title"
            required
            minLength={3}
            maxLength={80}
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder={isCompany ? 'Например, дизайн макета вебсайта' : 'Например, вёрстка лендингов'}
            className={cx(boxClass, 'h-16 sm:h-20')}
          />
        </Field>

        <Choice label="Уровень" options={meta.levels} value={form.level} onChange={(v) => set('level', v)} />
        <Choice label="Категория" options={meta.categories} value={form.category} onChange={(v) => set('category', v)} />
        <Choice label="Режим работы" options={meta.workModes} value={form.workMode} onChange={(v) => set('workMode', v)} />
        <Choice label="Ставка" options={meta.rates} value={form.rate} onChange={(v) => set('rate', v)} />

        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <Field label="Город" htmlFor="city">
            <input
              id="city"
              required
              minLength={2}
              maxLength={60}
              list="new-cities"
              value={form.city}
              onChange={(e) => set('city', e.target.value)}
              className={cx(boxClass, 'h-16 sm:h-20')}
            />
            <datalist id="new-cities">
              {meta.cities.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </Field>
          <Field label={isCompany ? 'Бюджет от, руб.' : 'Цена от, руб.'} htmlFor="price">
            <input
              id="price"
              type="number"
              inputMode="numeric"
              required
              min={0}
              max={100_000_000}
              step={100}
              value={form.price}
              onChange={(e) => set('price', e.target.value)}
              placeholder="7000"
              className={cx(boxClass, 'h-16 sm:h-20')}
            />
          </Field>
        </div>

        <Field label="Описание" htmlFor="description">
          <textarea
            id="description"
            required
            rows={8}
            maxLength={20_000}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Пустая строка начинает новый абзац"
            className={cx(boxClass, 'resize-y py-4 leading-[1.17]')}
          />
        </Field>

        {create.isError && <ErrorText>{create.error.message}</ErrorText>}

        <button
          type="submit"
          disabled={create.isPending}
          className={cx(buttonClass('yellow'), 'h-[72px] text-xl sm:h-[84px] sm:text-2xl')}
        >
          {create.isPending ? 'Публикуем…' : 'Опубликовать'}
        </button>
      </form>

      <aside className="lg:sticky lg:top-8 lg:self-start">
        <h2 className="mb-4 text-center text-2xl sm:text-[32px]">Предпросмотр</h2>
        <ListingRow listing={preview} preview />
      </aside>
    </Page>
  );
}
