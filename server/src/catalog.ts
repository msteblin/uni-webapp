/** Справочники платформы — единый источник для API, проверки ввода и клиента (GET /api/meta) */
export const LEVELS = ['Junior', 'Middle', 'Senior'] as const;
export const WORK_MODES = ['Удалённо', 'Гибрид', 'В офисе'] as const;
export const RATES = ['Полная', 'Частичная', 'Проектная'] as const;
export const CATEGORIES = ['Дизайн', 'Разработка', 'Копирайтинг', 'Маркетинг', 'Иллюстрация', 'Видео'] as const;
/** Подсказки для поля «Город»; ввести можно любой */
export const CITIES = ['Москва', 'Санкт-Петербург', 'Казань', 'Новосибирск', 'Екатеринбург', 'Нижний Новгород'] as const;

export type Level = (typeof LEVELS)[number];
export type WorkMode = (typeof WORK_MODES)[number];
export type Rate = (typeof RATES)[number];
export type Role = 'freelancer' | 'company';
export type ListingKind = 'order' | 'offer';
export type DescriptionBlock = string | { title: string; items: string[] };
