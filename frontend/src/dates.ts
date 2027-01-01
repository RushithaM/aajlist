/** Days are handled as plain 'YYYY-MM-DD' text, so a due date never shifts with the time zone. */
export type Day = string;
const LOCALE = 'en-GB';
const pad = (n: number) => String(n).padStart(2, '0');
export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Midday avoids landing on the wrong day when clocks change. */
export const toDate = (day: Day) => new Date(`${day}T12:00:00`);
export const today = () => toDay(new Date());

export function addDays(day: Day, n: number): Day {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}
/** Monday to Sunday. */
export function weekOf(day: Day): Day[] {
  const monday = addDays(day, -((toDate(day).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
export const format = (day: Day, options: Intl.DateTimeFormatOptions) => toDate(day).toLocaleDateString(LOCALE, options);

export function dayLabel(day: Day, now: Day = today()) {
  if (day === now) return 'Today';
  if (day === addDays(now, 1)) return 'Tomorrow';
  if (day === addDays(now, -1)) return 'Yesterday';
  const base = `${format(day, { weekday: 'short' })} ${format(day, { day: 'numeric', month: 'short' })}`;
  return day.slice(0, 4) === now.slice(0, 4) ? base : `${base} ${day.slice(0, 4)}`;
}
export function timeLabel(time: string) {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}
/** Days in a row with something finished. Today only counts once something is done. */
export function streak(done: Set<Day>, now: Day = today()) {
  let day = done.has(now) ? now : addDays(now, -1);
  let n = 0;
  while (done.has(day)) { n++; day = addDays(day, -1); }
  return n;
}
/** The whole weeks that hold a month, Monday first. */
export function monthOf(day: Day): Day[] {
  const first = `${day.slice(0, 8)}01`;
  const days: Day[] = [];
  for (let monday = weekOf(first)[0]!; monday <= first || monday.slice(0, 7) === day.slice(0, 7); monday = addDays(monday, 7)) days.push(...weekOf(monday));
  return days;
}
/** The same view one or more months away, on today's date when that month is this one. */
export function shiftMonth(day: Day, by: number, now: Day = today()): Day {
  const d = toDate(`${day.slice(0, 8)}01`);
  d.setMonth(d.getMonth() + by);
  const first = toDay(d);
  return first.slice(0, 7) === now.slice(0, 7) ? now : first;
}
/** When a timed task's reminder comes: ten minutes before. */
export function earlier(time: string) {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const t = (h * 60 + m + 1430) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}
