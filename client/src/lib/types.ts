// Типы ответов API (см. Swagger: /api/docs)

export type Level = 'Junior' | 'Middle' | 'Senior';
export type WorkMode = 'Удалённо' | 'Гибрид' | 'В офисе';
export type Rate = 'Полная' | 'Частичная' | 'Проектная';
export type Role = 'freelancer' | 'company';
export type ListingKind = 'order' | 'offer';

/** Абзац текста или список с подзаголовком */
export type DescriptionBlock = string | { title: string; items: string[] };

export interface Logo {
  icon: string;
  color: string;
  mark: string;
}

export interface Author {
  id: number;
  name: string;
  role: Role;
  city: string;
  avatarUrl: string | null;
  logo: Logo | null;
}

export interface User extends Author {
  login: string;
  createdAt: string;
}

export interface ListingFields {
  title: string;
  level: Level;
  category: string;
  city: string;
  workMode: WorkMode;
  rate: Rate;
  price: number;
  description: DescriptionBlock[];
}

/** Заказ компании (order) или услуга фрилансера (offer) */
export interface Listing extends ListingFields {
  id: number;
  kind: ListingKind;
  author: Author;
  createdAt: string;
  updatedAt: string;
  responseCount: number;
  isFavorite: boolean;
  hasResponded: boolean;
  isOwner: boolean;
}

export interface ListingPage {
  items: Listing[];
  total: number;
}

export interface Responder {
  user: Author;
  message: string | null;
  createdAt: string;
}

export interface MyResponse {
  listing: Listing;
  message: string | null;
  createdAt: string;
}

export interface Meta {
  levels: Level[];
  workModes: WorkMode[];
  rates: Rate[];
  categories: string[];
  cities: string[];
}

export interface AuthResult {
  token: string;
  user: User;
}
