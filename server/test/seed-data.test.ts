import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, LEVELS, RATES, WORK_MODES } from '../src/catalog.ts';

interface Seed {
  users: { login: string; role: string; name: string; city: string; logo?: { color: string } }[];
  listings: { key: string; kind: string; owner: string; title: string; level: string; category: string; workMode: string; rate: string; price: number; description: unknown[] }[];
  favorites: { user: string; listing: string }[];
  responses: { user: string; listing: string; message: string | null }[];
}

const seed = JSON.parse(readFileSync(new URL('../src/seed-data.json', import.meta.url), 'utf8')) as Seed;
const users = new Map(seed.users.map((u) => [u.login, u]));
const listings = new Map(seed.listings.map((l) => [l.key, l]));

// Ограничения повторяют CHECK-констрейнты из 001_schema.sql: ошибка в данных иначе всплывёт только при первом запуске
describe('seed-data.json', () => {
  it('логины уникальны (без учёта регистра) и подходят под правило регистрации', () => {
    const logins = seed.users.map((u) => u.login.toLowerCase());
    expect(new Set(logins).size).toBe(logins.length);
    for (const user of seed.users) {
      expect(user.login).toMatch(/^[A-Za-z0-9_.-]{3,32}$/);
      expect(user.name.length).toBeGreaterThanOrEqual(2);
      expect(['freelancer', 'company']).toContain(user.role);
    }
  });

  it('у компаний есть логотип с корректным цветом', () => {
    for (const user of seed.users.filter((u) => u.role === 'company')) {
      expect(user.logo?.color, user.login).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('публикации ссылаются на существующих авторов подходящей роли', () => {
    for (const listing of seed.listings) {
      const owner = users.get(listing.owner);
      expect(owner, listing.key).toBeDefined();
      expect(owner!.role).toBe(listing.kind === 'order' ? 'company' : 'freelancer');
    }
  });

  it('значения полей входят в справочники', () => {
    for (const listing of seed.listings) {
      expect(LEVELS).toContain(listing.level);
      expect(CATEGORIES).toContain(listing.category);
      expect(WORK_MODES).toContain(listing.workMode);
      expect(RATES).toContain(listing.rate);
      expect(listing.title.length).toBeGreaterThanOrEqual(3);
      expect(listing.title.length).toBeLessThanOrEqual(80);
      expect(Number.isInteger(listing.price) && listing.price >= 0).toBe(true);
    }
  });

  it('описания — непустые массивы абзацев и списков', () => {
    for (const listing of seed.listings) {
      expect(listing.description.length).toBeGreaterThan(0);
      for (const block of listing.description) {
        if (typeof block === 'string') expect(block.trim()).not.toBe('');
        else expect(block).toEqual({ title: expect.any(String), items: expect.arrayContaining([expect.any(String)]) });
      }
    }
  });

  it('избранное и отклики ссылаются на существующие записи без дублей', () => {
    for (const list of [seed.favorites, seed.responses]) {
      const pairs = list.map((x) => `${x.user}/${x.listing}`);
      expect(new Set(pairs).size).toBe(pairs.length);
      for (const item of list) {
        expect(users.has(item.user), item.user).toBe(true);
        expect(listings.has(item.listing), item.listing).toBe(true);
      }
    }
  });

  it('никто не откликается на свою публикацию', () => {
    for (const response of seed.responses) {
      expect(listings.get(response.listing)!.owner).not.toBe(response.user);
    }
  });

  it('содержит демо-аккаунты из README', () => {
    expect(users.get('ivan')?.role).toBe('freelancer');
    expect(users.get('business')?.role).toBe('company');
  });
});
