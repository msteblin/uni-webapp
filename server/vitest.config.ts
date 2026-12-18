import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
    // Интеграционные тесты делят одну базу: файлы выполняются по очереди
    fileParallelism: false,
  },
});
