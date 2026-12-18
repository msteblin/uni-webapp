import { Link } from 'react-router';
import { Page } from '../components/Layouts';
import { buttonClass, Logo } from '../components/ui';
import { cx } from '../lib/format';

/** embedded — внутри шапки приложения, иначе отдельный экран */
export function NotFound({ embedded = false }: { embedded?: boolean }) {
  return (
    <Page className={cx('grid place-items-center text-center', embedded ? 'min-h-[60vh]' : 'min-h-screen')}>
      <div className="flex max-w-xl flex-col items-center">
        <Logo className="size-24 sm:size-32" />
        <h1 className="mt-8 text-3xl font-bold sm:text-5xl">Страница не найдена</h1>
        <p className="mt-4 text-lg text-muted sm:text-2xl">Возможно, публикацию удалили или в адресе опечатка.</p>
        <Link to="/orders" className={cx(buttonClass('yellow'), 'mt-10 h-16 px-8 text-xl sm:h-20 sm:text-2xl')}>
          К заказам
        </Link>
      </div>
    </Page>
  );
}
