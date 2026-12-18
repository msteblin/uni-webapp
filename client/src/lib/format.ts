const number = new Intl.NumberFormat('ru-RU');

/** «7 000» с неразрывными пробелами */
export const formatNumber = (value: number) => number.format(value).replace(/\s/g, ' ');

export const priceLong = (value: number) => `от ${formatNumber(value)} руб.`;

export const priceShort = (value: number) => `от ${formatNumber(value)}р.`;

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

/** Склеивает классы, пропуская пустые значения */
export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');
