import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/format';
import { useFavoriteMutation } from '../lib/queries';
import type { Author, Listing } from '../lib/types';

export const focusRing =
  'focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ink';

/** Классы «кирпичной» кнопки из макета */
export const buttonClass = (color: 'orange' | 'yellow' | 'cream' = 'yellow') =>
  cx(
    'flex items-center justify-center gap-2 border-6 border-ink px-4 font-bold shadow-hard transition',
    'hover:brightness-105 active:translate-x-1 active:translate-y-2 active:shadow-none',
    'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-0 disabled:active:shadow-hard',
    color === 'orange' && 'bg-brand-orange',
    color === 'yellow' && 'bg-brand-yellow',
    color === 'cream' && 'bg-cream-light hover:bg-white',
    focusRing,
  );

export function Icon({ name, className }: { name: string; className?: string }) {
  return (
    // Размер и цвет задаются на обёртке: стили Google Fonts не входят в слои
    // Tailwind и иначе перебивают утилиты вроде text-[32px]
    <span className={cx('icon inline-flex shrink-0 leading-none', className)} aria-hidden="true">
      <span className="material-symbols-outlined">{name}</span>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 192 192" fill="none" stroke="currentColor" strokeWidth="18" aria-hidden="true">
      <path d="M96 0v192M0 96h192" />
      <path d="M48 14l48 48 48-48M48 178l48-48 48 48M14 48l48 48-48 48M178 48l-48 48 48 48" />
    </svg>
  );
}

export function Tag({ children, accent = false }: { children: ReactNode; accent?: boolean }) {
  return (
    <li className={cx('border-4 border-ink px-2 text-base sm:py-1 sm:text-2xl', accent ? 'bg-brand-yellow' : 'bg-white')}>
      {children}
    </li>
  );
}

export function ListingTags({ listing, className }: { listing: Pick<Listing, 'level' | 'category'>; className?: string }) {
  return (
    <ul className={cx('flex flex-wrap gap-2', className)} aria-label="Теги">
      <Tag accent>{listing.level}</Tag>
      <Tag>{listing.category}</Tag>
    </ul>
  );
}

/** fill — заполняет родителя (аватар в шапке) */
type MediaSize = 'fill' | 'xs' | 'sm' | 'md' | 'lg';

const mediaBox: Record<MediaSize, string> = {
  fill: 'size-full',
  xs: 'size-14 border-4 shadow-hard-sm sm:size-16',
  sm: 'size-16 border-6 shadow-hard-sm sm:size-24',
  md: 'size-16 border-6 shadow-hard-sm sm:size-32',
  lg: 'size-24 border-6 shadow-hard sm:size-[196px]',
};
const mediaIcon: Record<MediaSize, string> = {
  fill: 'text-[28px] sm:text-[48px] xl:text-[72px]',
  xs: 'text-[28px] sm:text-[32px]',
  sm: 'text-[32px] sm:text-[48px]',
  md: 'text-[32px] sm:text-[60px]',
  lg: 'text-[48px] sm:text-[100px]',
};
const mediaMark: Record<MediaSize, string> = {
  fill: 'hidden xl:block text-[10px]',
  xs: 'hidden',
  sm: 'hidden sm:block text-[7px]',
  md: 'hidden sm:block text-[10px]',
  lg: 'hidden sm:block text-[14px]',
};
const initialsText: Record<MediaSize, string> = {
  fill: 'text-lg sm:text-3xl xl:text-5xl',
  xs: 'text-xl',
  sm: 'text-2xl sm:text-3xl',
  md: 'text-2xl sm:text-4xl',
  lg: 'text-4xl sm:text-7xl',
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

/** Логотип компании или фото фрилансера (инициалы, если фото нет) */
export function AuthorMedia({ author, size }: { author: Author; size: MediaSize }) {
  const box = cx('shrink-0 border-ink bg-white', mediaBox[size]);

  if (author.role === 'company') {
    const logo = author.logo ?? { icon: 'business', color: '#141414', mark: initials(author.name) };
    return (
      <div className={cx(box, 'flex flex-col items-center justify-center')} style={{ color: logo.color }} aria-hidden="true">
        <Icon name={logo.icon} className={mediaIcon[size]} />
        <span className={cx('max-w-full truncate px-1 font-extrabold tracking-[0.2em]', mediaMark[size])}>
          {logo.mark}
        </span>
      </div>
    );
  }

  return <Avatar name={author.name} photo={author.avatarUrl} className={cx(box, initialsText[size])} />;
}

export function Avatar({ name, photo, className }: { name: string; photo?: string | null; className?: string }) {
  if (photo) {
    return (
      <div className={cx('overflow-hidden', className)}>
        <img src={photo} alt="" className="size-full object-cover" />
      </div>
    );
  }
  return (
    <div className={cx('grid place-items-center bg-brand-yellow font-bold', className)} aria-hidden="true">
      {initials(name)}
    </div>
  );
}

export function FavoriteButton({ listing, shape }: { listing: Listing; shape: 'tall' | 'square' }) {
  const mutation = useFavoriteMutation(listing.id);
  // Пока запрос и перезагрузка данных идут, показываем ожидаемое состояние
  const active = mutation.isPending ? mutation.variables : listing.isFavorite;

  if (listing.isOwner) return null;

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? 'Убрать из избранного' : 'Добавить в избранное'}
      onClick={() => mutation.mutate(!active)}
      className={cx(
        'group relative z-10 grid shrink-0 place-items-center border-6 border-ink bg-cream-light shadow-hard transition',
        'aria-pressed:bg-brand-yellow focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ink',
        shape === 'tall' ? 'w-12 sm:-ml-4 sm:w-16' : 'size-12 sm:size-16',
      )}
    >
      <Icon name="favorite" className="text-[32px] text-brand-yellow group-aria-pressed:text-ink sm:text-[40px]" />
    </button>
  );
}

/** Поле ввода в рамке с иконкой слева, как на экране входа */
export function IconField({
  icon,
  label,
  trailing,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { icon: string; label: string; trailing?: ReactNode }) {
  return (
    <label className="flex h-[72px] items-center gap-4 border-6 border-ink bg-cream-light px-4 shadow-hard focus-within:bg-white sm:h-[92px] sm:gap-5 sm:px-5">
      <Icon name={icon} className="text-[36px] sm:text-[48px]" />
      <span className="sr-only">{label}</span>
      <input
        placeholder={label}
        className="min-w-0 flex-1 bg-transparent text-xl placeholder:text-ink focus:outline-none sm:text-2xl"
        {...props}
      />
      {trailing}
    </label>
  );
}

/** Кнопка-переключатель для групп фильтров и выбора в формах */
export function Chip({ active, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cx(
        'border-4 border-ink px-3 py-1 text-base transition sm:text-xl',
        active ? 'bg-brand-yellow' : 'bg-white hover:bg-cream-light',
        'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ink',
        className,
      )}
      {...props}
    />
  );
}

/** Рамка для пустых состояний и уведомлений */
export function Notice({ icon, children, className }: { icon: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center gap-4 border-6 border-ink bg-cream-light p-5 shadow-hard sm:p-8', className)}>
      <Icon name={icon} className="text-[40px]" />
      <div className="min-w-0 text-lg sm:text-2xl">{children}</div>
    </div>
  );
}

/** Состояния загрузки и ошибки для запросов */
export function QueryState({ error, onRetry, className }: { error?: Error | null; onRetry?: () => void; className?: string }) {
  if (error) {
    return (
      <Notice icon="error" className={className}>
        <p>{error.message}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className={cx(buttonClass('yellow'), 'mt-4 h-14 text-lg sm:text-xl')}>
            Повторить
          </button>
        )}
      </Notice>
    );
  }
  return (
    <div className={cx('flex items-center gap-3 py-6 text-lg text-muted sm:text-2xl', className)} role="status">
      <Icon name="progress_activity" className="animate-spin text-[32px]" />
      Загрузка…
    </div>
  );
}

export function ErrorText({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} role="alert" className="border-4 border-ink bg-white px-4 py-2 text-lg font-bold sm:text-xl">
      {children}
    </p>
  );
}
