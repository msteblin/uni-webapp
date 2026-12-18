import { buildApp } from './app.ts';
import { purgeExpiredSessions } from './auth.ts';
import { config } from './config.ts';
import { pool, waitForDatabase } from './db.ts';
import { migrate } from './migrate.ts';

const app = await buildApp();

try {
  await waitForDatabase();
  await migrate(app.log);
  await purgeExpiredSessions();
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Swagger UI: http://localhost:${config.port}/api/docs`);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    app.log.info(`${signal}: shutting down`);
    await app.close();
    await pool.end();
    process.exit(0);
  });
}
