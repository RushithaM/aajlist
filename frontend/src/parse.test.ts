import { expect, it } from 'vitest';
import { parseTask } from './parse';

const lists = [{ id: 'w', name: 'Work', color: 'indigo' }, { id: 'p', name: 'Personal', color: 'amber' }];
const read = (text: string) => { const { found, ...rest } = parseTask(text, lists, '2027-01-01'); return rest; }; // a Friday

it('reads everything out of one sentence', () => {
  expect(read('Pay rent tomorrow at 5pm #pers !high')).toEqual({ title: 'Pay rent', dueDate: '2027-01-02', dueTime: '17:00', listId: 'p', priority: 'high' });
});
it('reads dates', () => {
  expect(read('Gym on monday').dueDate).toBe('2027-01-04');
  expect(read('Gym friday').dueDate).toBe('2027-01-08');
  expect(read('Report in 3 days').dueDate).toBe('2027-01-04');
  expect(read('Plan next week').dueDate).toBe('2027-01-04');
  expect(read('Trip 15 Feb').dueDate).toBe('2027-02-15');
  expect(read('Trip 31 Dec').dueDate).toBe('2027-12-31');
  expect(read('Trip 30 feb')).toEqual({ title: 'Trip 30 feb' });
});
it('reads times', () => {
  expect(read('Call 12am').dueTime).toBe('00:00');
  expect(read('Call 12.30 pm').dueTime).toBe('12:30');
  expect(read('Call 18:45').dueTime).toBe('18:45');
  expect(read('Call 25:00').dueTime).toBeUndefined();
});
it('leaves ordinary words alone', () => {
  for (const text of ['Buy sun cream', 'Read 5 pages', 'Fix issue #42', 'Marry May', 'Todayish things']) expect(read(text)).toEqual({ title: text });
});
