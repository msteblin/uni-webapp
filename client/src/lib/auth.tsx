import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from './api';
import type { AuthResult, Role, User } from './types';

interface Auth {
  user: User | null;
  /** true, пока проверяется сохранённый токен */
  loading: boolean;
  /** Не удалось проверить токен (например, сервер недоступен) */
  error: Error | null;
  retry: () => void;
  /** Пользователь вышел сам: после входа не возвращаем его на прежнюю страницу */
  signedOut: boolean;
  login: (login: string, password: string) => Promise<void>;
  register: (input: { login: string; password: string; name: string; role: Role; city: string }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<Auth | null>(null);
const ME_KEY = ['auth', 'me'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(tokenStore.get);
  const [signedOut, setSignedOut] = useState(false);

  const me = useQuery({ queryKey: ME_KEY, queryFn: api.me, enabled: Boolean(token), retry: false, staleTime: Infinity });

  const reset = useCallback(
    (next: string | null) => {
      tokenStore.set(next);
      setToken(next);
      // Флаги избранного и откликов зависят от пользователя: сбрасываем весь кэш
      queryClient.clear();
    },
    [queryClient],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => reset(null));
    return () => setUnauthorizedHandler(null);
  }, [reset]);

  const accept = useCallback(
    (result: AuthResult) => {
      setSignedOut(false);
      reset(result.token);
      queryClient.setQueryData(ME_KEY, result.user);
    },
    [queryClient, reset],
  );

  const value = useMemo<Auth>(
    () => ({
      user: token ? (me.data ?? null) : null,
      loading: Boolean(token) && me.isPending,
      error: token && me.isError ? me.error : null,
      retry: () => void me.refetch(),
      signedOut,
      login: async (login, password) => accept(await api.login(login, password)),
      register: async (input) => accept(await api.register(input)),
      // Сначала выходим локально, затем завершаем сессию на сервере в фоне
      logout: () => {
        if (token) void api.logout(token).catch(() => undefined);
        setSignedOut(true);
        reset(null);
      },
    }),
    [token, me, signedOut, accept, reset],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}

/** Пользователь на страницах внутри AppLayout, где вход уже проверен */
export function useUser() {
  const { user } = useAuth();
  if (!user) throw new Error('useUser requires a signed-in user');
  return user;
}
