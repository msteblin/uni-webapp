import type { DescriptionBlock, ListingKind, Role } from './catalog.ts';
import { pool, type Db } from './db.ts';

export interface Author {
  id: number;
  name: string;
  role: Role;
  city: string;
  avatarUrl: string | null;
  logo: { icon: string; color: string; mark: string } | null;
}

export interface Listing {
  id: number;
  kind: ListingKind;
  title: string;
  level: string;
  category: string;
  city: string;
  workMode: string;
  rate: string;
  price: number;
  description: DescriptionBlock[];
  author: Author;
  createdAt: Date;
  updatedAt: Date;
  responseCount: number;
  isFavorite: boolean;
  hasResponded: boolean;
  isOwner: boolean;
}

export interface ListingFields {
  title: string;
  level: string;
  category: string;
  city: string;
  workMode: string;
  rate: string;
  price: number;
  description: DescriptionBlock[];
}

/** Колонки пользователя для публичного Author; алиас таблицы передаётся параметром */
export const authorColumns = (u: string, prefix = 'author_') => `
  ${u}.id AS ${prefix}id, ${u}.name AS ${prefix}name, ${u}.role AS ${prefix}role, ${u}.city AS ${prefix}city,
  ${u}.avatar_url AS ${prefix}avatar_url, ${u}.logo_icon AS ${prefix}logo_icon,
  ${u}.logo_color AS ${prefix}logo_color, ${u}.logo_mark AS ${prefix}logo_mark`;

type Row = Record<string, unknown>;

export function toAuthor(row: Row, prefix = 'author_'): Author {
  const icon = row[`${prefix}logo_icon`] as string | null;
  return {
    id: row[`${prefix}id`] as number,
    name: row[`${prefix}name`] as string,
    role: row[`${prefix}role`] as Role,
    city: row[`${prefix}city`] as string,
    avatarUrl: row[`${prefix}avatar_url`] as string | null,
    logo: icon
      ? { icon, color: row[`${prefix}logo_color`] as string, mark: (row[`${prefix}logo_mark`] as string | null) ?? '' }
      : null,
  };
}

/**
 * SELECT публикаций с автором, числом откликов и флагами для зрителя.
 * $1 всегда id текущего пользователя (или null), дальнейшие параметры — от вызывающего.
 */
const selectListings = (extraColumns = '') => `
  SELECT ${extraColumns} l.id, l.kind, l.title, l.level, l.category, l.city, l.work_mode, l.rate, l.price,
         l.description, l.created_at, l.updated_at, l.owner_id,
         ${authorColumns('u')},
         (SELECT count(*)::int FROM responses r WHERE r.listing_id = l.id) AS response_count,
         EXISTS (SELECT 1 FROM favorites f WHERE f.listing_id = l.id AND f.user_id = $1) AS is_favorite,
         EXISTS (SELECT 1 FROM responses r WHERE r.listing_id = l.id AND r.user_id = $1) AS has_responded
    FROM listings l
    JOIN users u ON u.id = l.owner_id`;

export function toListing(row: Row, viewerId: number | null): Listing {
  return {
    id: row.id as number,
    kind: row.kind as ListingKind,
    title: row.title as string,
    level: row.level as string,
    category: row.category as string,
    city: row.city as string,
    workMode: row.work_mode as string,
    rate: row.rate as string,
    price: row.price as number,
    description: row.description as DescriptionBlock[],
    author: toAuthor(row),
    createdAt: row.created_at as Date,
    updatedAt: row.updated_at as Date,
    responseCount: row.response_count as number,
    isFavorite: row.is_favorite as boolean,
    hasResponded: row.has_responded as boolean,
    isOwner: viewerId !== null && row.owner_id === viewerId,
  };
}

export interface ListingFilter {
  kind: ListingKind;
  q?: string;
  level?: string[];
  category?: string[];
  workMode?: string[];
  limit: number;
  offset: number;
}

export async function findListings(filter: ListingFilter, viewerId: number | null) {
  const params: unknown[] = [viewerId, filter.kind];
  const where = ['l.kind = $2'];
  const add = (sql: (n: number) => string, value: unknown) => {
    params.push(value);
    where.push(sql(params.length));
  };

  if (filter.level?.length) add((n) => `l.level = ANY($${n})`, filter.level);
  if (filter.category?.length) add((n) => `l.category = ANY($${n})`, filter.category);
  if (filter.workMode?.length) add((n) => `l.work_mode = ANY($${n})`, filter.workMode);
  if (filter.q?.trim()) {
    // Экранируем спецсимволы LIKE, чтобы «%» и «_» искались буквально
    const pattern = `%${filter.q.trim().replace(/[\\%_]/g, '\\$&')}%`;
    add((n) => `concat_ws(' ', l.title, u.name, l.category, l.city, l.level) ILIKE $${n}`, pattern);
  }

  params.push(filter.limit, filter.offset);
  const { rows } = await pool.query(
    `SELECT *, count(*) OVER()::int AS total_count FROM (${selectListings()}
      WHERE ${where.join(' AND ')}) listing
     ORDER BY created_at DESC, id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  let total = (rows[0]?.total_count as number | undefined) ?? 0;
  // Страница за пределами выборки: число всё равно нужно клиенту
  if (!rows.length && filter.offset > 0) {
    const { rows: countRows } = await pool.query(
      `SELECT count(*)::int AS total FROM (${selectListings()} WHERE ${where.join(' AND ')}) listing`,
      params.slice(0, -2),
    );
    total = countRows[0].total;
  }

  return { items: rows.map((row) => toListing(row, viewerId)), total };
}

export async function findListing(db: Db, id: number, viewerId: number | null) {
  const { rows } = await db.query(`${selectListings()} WHERE l.id = $2`, [viewerId, id]);
  return rows[0] ? toListing(rows[0], viewerId) : null;
}

/** Та же категория — выше, затем самые свежие */
export async function findSimilar(listing: Listing, limit: number, viewerId: number | null) {
  const { rows } = await pool.query(
    `${selectListings()}
      WHERE l.kind = $2 AND l.id <> $3
      ORDER BY (l.category = $4) DESC, l.created_at DESC, l.id DESC
      LIMIT $5`,
    [viewerId, listing.kind, listing.id, listing.category, limit],
  );
  return rows.map((row) => toListing(row, viewerId));
}

export async function findOwnedListings(ownerId: number) {
  const { rows } = await pool.query(
    `${selectListings()} WHERE l.owner_id = $1 ORDER BY l.created_at DESC, l.id DESC`,
    [ownerId],
  );
  return rows.map((row) => toListing(row, ownerId));
}

export async function findFavoriteListings(userId: number) {
  const { rows } = await pool.query(
    `${selectListings()}
      JOIN favorites fav ON fav.listing_id = l.id AND fav.user_id = $1
      ORDER BY fav.created_at DESC`,
    [userId],
  );
  return rows.map((row) => toListing(row, userId));
}

export async function findMyResponses(userId: number) {
  const { rows } = await pool.query(
    `${selectListings('resp.message AS response_message, resp.created_at AS responded_at,')}
      JOIN responses resp ON resp.listing_id = l.id AND resp.user_id = $1
      ORDER BY resp.created_at DESC`,
    [userId],
  );
  return rows.map((row) => ({
    listing: toListing(row, userId),
    message: row.response_message as string | null,
    createdAt: row.responded_at as Date,
  }));
}

/** Порядок колонок для INSERT/UPDATE */
export const FIELD_COLUMNS: [keyof ListingFields, string][] = [
  ['title', 'title'],
  ['level', 'level'],
  ['category', 'category'],
  ['city', 'city'],
  ['workMode', 'work_mode'],
  ['rate', 'rate'],
  ['price', 'price'],
  ['description', 'description'],
];

export const columnValue = (key: keyof ListingFields, fields: Partial<ListingFields>) =>
  key === 'description' ? JSON.stringify(fields.description) : fields[key];
