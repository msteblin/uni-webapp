import { describe, expect, it } from 'vitest';
import { cx, formatDate, formatNumber, priceLong, priceShort } from './format';

describe('format', () => {
  it('разбивает разряды неразрывными пробелами', () => {
    expect(formatNumber(7000)).toBe('7 000');
    expect(formatNumber(1234567)).toBe('1 234 567');
    expect(formatNumber(500)).toBe('500');
  });

  it('форматирует цены как в макетах', () => {
    expect(priceLong(7000)).toBe('от 7 000 руб.');
    expect(priceShort(7000)).toBe('от 7 000р.');
  });

  it('пишет дату по-русски', () => {
    expect(formatDate('2026-11-15T12:00:00Z')).toBe('15 ноября');
  });

  it('cx пропускает пустые значения', () => {
    expect(cx('a', false, null, undefined, '', 'b')).toBe('a b');
  });
});
