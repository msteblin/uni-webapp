const env = process.env;

export const config = {
  port: Number(env.PORT ?? 3000),
  host: env.HOST ?? '0.0.0.0',
  databaseUrl: env.DATABASE_URL ?? 'postgres://freelance:freelance@localhost:5432/freelance',
  /** Пароль всех демо-аккаунтов из начальных данных */
  seedPassword: env.SEED_PASSWORD ?? 'demo1234',
  sessionTtlDays: Number(env.SESSION_TTL_DAYS ?? 30),
  logLevel: env.LOG_LEVEL ?? 'info',
};
