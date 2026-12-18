import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { cx } from '../lib/format';
import { AuthorMedia, focusRing, Logo, QueryState } from './ui';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'flex h-12 flex-1 items-center justify-center border-6 border-ink text-sm font-bold shadow-hard transition hover:brightness-105 sm:h-20 sm:text-2xl',
    isActive ? 'bg-brand-orange' : 'bg-brand-yellow',
    focusRing,
  );

/** Шапка и защита страниц, доступных только после входа */
export function AppLayout() {
  const { user, loading, error, retry, signedOut } = useAuth();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (loading || error) return <Page><QueryState error={error} onRetry={retry} /></Page>;
  if (!user) return <Navigate to="/login" replace state={signedOut ? undefined : { from: location }} />;

  return (
    <>
      <header className="border-b-8 border-ink bg-peach">
        <nav className="flex items-center gap-3 px-4 py-3 sm:gap-8 sm:px-10 sm:py-4" aria-label="Основная навигация">
          <Link to="/orders" className={cx('shrink-0 rounded-sm', focusRing)} aria-label="На главную">
            <Logo className="size-10 sm:size-20 xl:size-28" />
          </Link>
          <div className="flex flex-1 gap-3 sm:gap-6 xl:gap-9 xl:px-[104px]">
            <NavLink to="/orders" className={navClass}>
              Заказы
            </NavLink>
            <NavLink to="/freelancers" className={navClass}>
              Фрилансеры
            </NavLink>
          </div>
          <Link
            to="/profile"
            aria-label="Мой профиль"
            className={cx('block size-12 shrink-0 border-6 border-ink bg-white shadow-hard sm:size-20 xl:size-32', focusRing)}
          >
            <AuthorMedia author={user} size="fill" />
          </Link>
        </nav>
      </header>
      <Outlet />
    </>
  );
}

/** Двухколоночный экран входа и регистрации */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-cream-light lg:grid-cols-2">
      <main className="flex flex-col justify-center bg-cream px-4 py-16 sm:px-16 xl:px-40">
        <div className="w-full max-w-[640px]">
          <Logo className="mb-16 size-24 sm:mb-24 sm:size-48 xl:mb-44" />
          <h1 className="sr-only">{title}</h1>
          {children}
        </div>
      </main>
      <aside className="hidden bg-cream-light lg:block" aria-hidden="true" />
    </div>
  );
}

/** Страница с поясом отступов, как в макетах */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx('px-4 py-6 sm:px-8 sm:py-8', className)}>{children}</main>;
}
