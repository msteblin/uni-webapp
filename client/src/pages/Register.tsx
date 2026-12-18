import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { AuthLayout } from '../components/Layouts';
import { buttonClass, ErrorText, Icon, IconField } from '../components/ui';
import { cx } from '../lib/format';
import { useAuth } from '../lib/auth';
import { useMeta } from '../lib/queries';
import type { Role } from '../lib/types';

const ROLES: { value: Role; label: string; icon: string; hint: string }[] = [
  { value: 'freelancer', label: 'Я фрилансер', icon: 'person', hint: 'Публикую услуги и откликаюсь на заказы' },
  { value: 'company', label: 'Я компания', icon: 'business', hint: 'Размещаю заказы и ищу исполнителей' },
];

export function Register() {
  const { user, register } = useAuth();
  const meta = useMeta();
  const [pending, setPending] = useState(false);
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>('freelancer');
  const [error, setError] = useState<string | null>(null);

  // Во время отправки переходом управляет submit, иначе редирект сработает раньше
  if (user && !pending) return <Navigate to="/orders" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await register({
        role,
        name: String(data.get('name')).trim(),
        login: String(data.get('login')).trim(),
        password: String(data.get('password')),
        city: String(data.get('city')).trim(),
      });
      navigate('/profile', { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Регистрация">
      <form onSubmit={submit} className="flex flex-col gap-8">
        <fieldset className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8">
          <legend className="sr-only">Тип аккаунта</legend>
          {ROLES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={role === option.value}
              onClick={() => setRole(option.value)}
              className={cx(
                buttonClass(role === option.value ? 'orange' : 'cream'),
                'min-h-[72px] flex-col py-3 text-xl sm:min-h-[84px] sm:text-2xl',
              )}
            >
              <span className="flex items-center gap-2">
                <Icon name={option.icon} className="text-[28px]" />
                {option.label}
              </span>
              <span className="text-sm font-normal sm:text-base">{option.hint}</span>
            </button>
          ))}
        </fieldset>

        <IconField
          icon={role === 'company' ? 'business' : 'badge'}
          label={role === 'company' ? 'Название компании' : 'Имя и фамилия'}
          name="name"
          autoComplete={role === 'company' ? 'organization' : 'name'}
          required
        />
        <IconField
          icon="alternate_email"
          label="Логин"
          name="login"
          autoComplete="username"
          required
          pattern="[A-Za-z0-9_.\-]{3,32}"
          title="От 3 до 32 символов: латинские буквы, цифры, «_», «.», «-»"
          onChange={() => setError(null)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'register-error' : undefined}
        />
        <IconField icon="key" label="Пароль" name="password" type="password" autoComplete="new-password" minLength={6} required title="Не короче 6 символов" />
        <IconField icon="location_on" label="Город" name="city" list="cities" defaultValue="Москва" required />
        <datalist id="cities">
          {meta.data?.cities.map((city) => (
            <option key={city} value={city} />
          ))}
        </datalist>

        {error && <ErrorText id="register-error">{error}</ErrorText>}

        <button type="submit" disabled={pending} className={cx(buttonClass('yellow'), 'h-[72px] text-xl sm:h-[84px] sm:text-2xl')}>
          {pending ? 'Создаём…' : 'Создать аккаунт'}
        </button>

        <p className="text-xl sm:text-2xl">
          Уже есть аккаунт?{' '}
          <Link to="/login" className="italic underline underline-offset-4 hover:text-brand-orange">
            Войти
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
