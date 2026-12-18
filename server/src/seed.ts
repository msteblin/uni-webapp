import { readFile } from 'node:fs/promises';
import type pg from 'pg';
import { hashPassword } from './auth.ts';
import type { DescriptionBlock, ListingKind, Role } from './catalog.ts';
import { config } from './config.ts';

interface SeedData {
  users: {
    login: string;
    role: Role;
    name: string;
    city: string;
    avatarUrl?: string;
    logo?: { icon: string; color: string; mark: string };
  }[];
  listings: {
    key: string;
    kind: ListingKind;
    owner: string;
    title: string;
    level: string;
    category: string;
    city: string;
    workMode: string;
    rate: string;
    price: number;
    description: DescriptionBlock[];
  }[];
  favorites: { user: string; listing: string }[];
  responses: { user: string; listing: string; message: string | null }[];
}

/** Наполняет пустую базу начальными данными из seed-data.json */
export async function seed(client: pg.PoolClient) {
  const data = JSON.parse(await readFile(new URL('./seed-data.json', import.meta.url), 'utf8')) as SeedData;

  const userIds = new Map<string, number>();
  for (const user of data.users) {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO users (login, password_hash, role, name, city, avatar_url, logo_icon, logo_color, logo_mark)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        user.login,
        await hashPassword(config.seedPassword),
        user.role,
        user.name,
        user.city,
        user.avatarUrl ?? null,
        user.logo?.icon ?? null,
        user.logo?.color ?? null,
        user.logo?.mark ?? null,
      ],
    );
    userIds.set(user.login, rows[0]!.id);
  }

  // Первые записи в файле должны быть самыми свежими в каталоге: сдвигаем даты назад
  const listingIds = new Map<string, number>();
  for (const [index, listing] of data.listings.entries()) {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO listings (kind, owner_id, title, level, category, city, work_mode, rate, price, description, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now() - make_interval(hours => $11), now() - make_interval(hours => $11))
       RETURNING id`,
      [
        listing.kind,
        userIds.get(listing.owner),
        listing.title,
        listing.level,
        listing.category,
        listing.city,
        listing.workMode,
        listing.rate,
        listing.price,
        JSON.stringify(listing.description),
        index * 7,
      ],
    );
    listingIds.set(listing.key, rows[0]!.id);
  }

  for (const favorite of data.favorites) {
    await client.query('INSERT INTO favorites (user_id, listing_id) VALUES ($1, $2)', [
      userIds.get(favorite.user),
      listingIds.get(favorite.listing),
    ]);
  }

  for (const [index, response] of data.responses.entries()) {
    await client.query(
      `INSERT INTO responses (user_id, listing_id, message, created_at)
       VALUES ($1, $2, $3, now() - make_interval(hours => $4))`,
      [userIds.get(response.user), listingIds.get(response.listing), response.message, index * 5 + 1],
    );
  }

  return { users: data.users.length, listings: data.listings.length };
}
