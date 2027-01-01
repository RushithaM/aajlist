import { expect, it } from 'vitest';
import { addDays, dayLabel, streak, timeLabel, weekOf } from './dates';

it('moves across months and years', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
});
it('starts weeks on Monday', () => {
  expect(weekOf('2027-01-03')[0]).toBe('2026-12-28');
  expect(weekOf('2026-12-28')[6]).toBe('2027-01-03');
});
it('names days', () => {
  expect(dayLabel('2027-01-02', '2027-01-01')).toBe('Tomorrow');
  expect(dayLabel('2026-12-31', '2027-01-01')).toBe('Yesterday');
  expect(dayLabel('2027-01-03', '2027-01-01')).toBe('Sun 3 Jan');
  expect(dayLabel('2028-01-03', '2027-01-01')).toBe('Mon 3 Jan 2028');
});
it('writes times', () => {
  expect(['00:05', '12:00', '16:30'].map(timeLabel)).toEqual(['12:05 AM', '12:00 PM', '4:30 PM']);
});
it('counts streaks, and keeps yesterday\'s until today ends', () => {
  const days = new Set(['2026-12-30', '2026-12-31']);
  expect(streak(days, '2027-01-01')).toBe(2);
  expect(streak(days.add('2027-01-01'), '2027-01-01')).toBe(3);
  expect(streak(new Set(['2026-12-30']), '2027-01-01')).toBe(0);
});
