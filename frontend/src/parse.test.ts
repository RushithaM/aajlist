import { describe, expect, it } from 'vitest';
import { parseTask } from './parse';

const lists = [{ id: 'w', name: 'Work', color: 'indigo' }, { id: 'p', name: 'Personal', color: 'amber' }] as any;
const NOW = '2027-01-01'; // a Friday
const read = (text: string, options = {}) => { const { found, ...rest } = parseTask(text, lists, NOW, options); return rest; };
const short = (text: string) => { const r = read(text); return [r.title, r.dueDate, r.dueTime].filter((x) => x !== undefined).join(' | '); };

it('reads everything out of one sentence', () => {
  expect(read('Pay rent tomorrow at 5pm #pers !high')).toEqual({ title: 'Pay rent', dueDate: '2027-01-02', dueTime: '17:00', listId: 'p', priority: 'high' });
  expect(read('Pay rent tomorrow 5pm high priority').priority).toBe('high');
});
it.each([
  ['Gym on monday', 'Gym | 2027-01-04'], ['Gym friday', 'Gym | 2027-01-08'], ['Report in 3 days', 'Report | 2027-01-04'], ['Plan next week', 'Plan | 2027-01-04'],
  ['Trip 15 Feb', 'Trip | 2027-02-15'], ['Trip 31 Dec', 'Trip | 2027-12-31'], ['pay rent on 5th', 'pay rent | 2027-01-05'], ['pay rent on the 5th', 'pay rent | 2027-01-05'], ['pay rent on jan 5', 'pay rent | 2027-01-05'],
  ['pay rent 5/1/2027', 'pay rent | 2027-01-05'], ['pay rent 5/2', 'pay rent | 2027-02-05'], ['team call mon', 'team call | 2027-01-04'], ['renew pass in two days', 'renew pass | 2027-01-03'],
  ['submit report by friday', 'submit report | 2027-01-08'], ['buy gift for 14 feb', 'buy gift | 2027-02-14'], ['pay emi 31 jan 2028', 'pay emi | 2028-01-31'], ['call amma kal', 'call amma | 2027-01-02'],
  ['renew insurance next month', 'renew insurance | 2027-02-01'], ['clean house this weekend', 'clean house | 2027-01-02'], ['file papers month end', 'file papers | 2027-01-31'],
  ['tomorrow buy milk', 'buy milk | 2027-01-02'], ['call mom tomorrow about tickets', 'call mom about tickets | 2027-01-02'], ['visit on 31st', 'visit | 2027-01-31'],
])('reads the date in "%s"', (text, want) => { expect(short(text)).toBe(want); });
it.each([
  ['Call 12am', 'Call | 00:00'], ['Call 12.30 pm', 'Call | 12:30'], ['Call 18:45', 'Call | 18:45'], ['call at 5 p.m.', 'call | 17:00'], ['meeting tomorrow at 5', 'meeting | 2027-01-02 | 17:00'],
  ['meeting day after tomorrow 3.30', 'meeting | 2027-01-03 | 15:30'], ['standup at 9.30', 'standup | 09:30'], ['dinner tonight', 'dinner | 2027-01-01 | 20:00'], ['call mom tomorrow evening 6', 'call mom | 2027-01-02 | 18:00'],
  ['gym tomorrow morning', 'gym | 2027-01-02 | 09:00'], ['tea 6 baje', 'tea | 18:00'], ['lunch 1pm with Sara', 'lunch with Sara | 13:00'], ['call mom 6pm tomorrow', 'call mom | 2027-01-02 | 18:00'], ['5pm call dad', 'call dad | 17:00'],
])('reads the time in "%s"', (text, want) => { expect(short(text)).toBe(want); });
it.each(['Buy sun cream', 'Read 5 pages', 'Fix issue #42', 'Marry May', 'Todayish things', 'Trip 30 feb', 'Call 25:00', 'buy 3 decorations', 'buy 5 marigold garlands', 'buy 12 mayonnaise packets', 'read The Day After Tomorrow',
  'plan Sunday brunch menu', 'get 2 am radios', 'Evening walk', 'look at 5 houses', 'buy 1/2 kg paneer', 'march 5 km', 'enjoy the sun', 'Log in', 'read 7th chapter notes', 'buy 24/7 stickers'])('leaves "%s" alone', (text) => { expect(read(text)).toEqual({ title: text }); });

describe('repeats', () => {
  const rep = (text: string) => { const r = read(text); return [r.title, r.dueDate, r.dueTime, r.repeat?.freq, r.repeat?.days.join(''), r.repeat?.ends].filter((x) => x).join(' | '); };
  it.each([
    ['gym every day 7am', 'gym | 2027-01-01 | 07:00 | week | 1234567'], ['save 20 rupees daily', 'save 20 rupees | 2027-01-01 | week | 1234567'],
    ['razorpay checkin monday to friday 9am until 31 dec', 'razorpay checkin | 2027-01-01 | 09:00 | week | 12345 | 2027-12-31'], ['yoga every tue and thu', 'yoga | 2027-01-05 | week | 24'],
    ['water plants every sunday', 'water plants | 2027-01-03 | week | 7'], ['pay rent every month on 5th', 'pay rent | 2027-01-05 | month'], ['standup weekdays at 10', 'standup | 2027-01-01 | 10:00 | week | 12345'],
    ['review weekly', 'review | 2027-01-01 | week | 5'], ['save daily until year end', 'save | 2027-01-01 | week | 1234567 | 2027-12-31'],
  ])('reads "%s"', (text, want) => { expect(rep(text)).toBe(want); });
  it('keeps titles that only sound like it', () => { expect(read('read the daily news').repeat).toBeUndefined(); });
});
it('moves a time that has passed to tomorrow', () => {
  expect(read('gym 7am', { clock: '15:00' }).dueDate).toBe('2027-01-02');
  expect(read('gym 7pm', { clock: '15:00' }).dueDate).toBeUndefined();
  expect(read('gym today 7am', { clock: '15:00' }).dueDate).toBe('2027-01-01');
});
it('puts the words back when a part is turned off', () => {
  expect(read('watch friday', { skip: new Set(['date']) })).toEqual({ title: 'watch friday' });
});
it('starts a daily task tomorrow when its time has passed today', () => {
  expect(parseTask('gym every day 7am', [], '2027-01-01', { clock: '15:00' }).dueDate).toBe('2027-01-02');
  expect(parseTask('gym every day 7am', [], '2027-01-01', { clock: '06:00' }).dueDate).toBe('2027-01-01');
});
