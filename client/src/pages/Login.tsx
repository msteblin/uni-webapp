import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '../components/Layouts';
import { buttonClass, ErrorText, focusRing, Icon, IconField } from '../components/ui';
import { cx } from '../lib/format';
import { useAuth } from '../lib/auth';

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const from = (location.state as { from?: Location } | null)?.from?.pathname ?? '/orders';

  // Во время отправки переходом управляет submit
  if (user && !pending) return <Navigate to={from} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await login(String(data.get('login')).trim(), String(data.get('password')));
      navigate(from, { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Вход в аккаунт">
      <form onSubmit={submit} className="flex flex-col gap-8">
        <IconField icon="person" label="Логин" name="login" autoComplete="username" required />
        <IconField
          icon="key"
          label="Пароль"
          name="password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          required
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              className={cx('grid place-items-center rounded-sm', focusRing)}
            >
              <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="text-[36px] sm:text-[48px]" />
            </button>
          }
        />

        {error && <ErrorText>{error}</ErrorText>}

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8">
          <button type="submit" disabled={pending} className={cx(buttonClass('orange'), 'h-[72px] text-xl sm:h-[84px] sm:text-2xl')}>
            {pending ? 'Входим…' : 'Войти'}
          </button>
          <Link to="/register" className={cx(buttonClass('yellow'), 'h-[72px] px-2 text-xl sm:h-[84px] sm:text-2xl')}>
            Зарегистрироваться
          </Link>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setForgot((v) => !v)}
            aria-expanded={forgot}
            className="text-xl italic underline underline-offset-4 hover:text-brand-orange sm:text-2xl"
          >
            Забыли пароль?
          </button>
          {forgot && (
            <p className="mt-3 text-lg text-muted sm:text-xl">
              Восстановление пароля по почте пока не подключено. Для знакомства с платформой войдите в демо-аккаунт:
              фрилансер <b>ivan</b> или компания <b>business</b>, пароль <b>demo1234</b>.
            </p>
          )}
        </div>
      </form>
    </AuthLayout>
  );
}
