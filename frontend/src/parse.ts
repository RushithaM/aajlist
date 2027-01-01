import { addDays, dayLabel, timeLabel, toDate, toDay, weekOf, type Day } from './dates';
import type { List, Priority } from './api';

export type Parsed = { title: string; dueDate?: Day; dueTime?: string; priority?: Priority; listId?: string; found: { kind: string; label: string }[] };

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Reads dates, times, lists and priorities out of a sentence such as "Pay rent tomorrow 5pm #personal !high". */
export function parseTask(text: string, lists: List[], now: Day): Parsed {
  const out: Parsed = { title: '', found: [] };
  let rest = ` ${text} `;
  /** Uses the first match that `read` accepts, and removes it from the title. */
  const take = (pattern: string, read: (m: string[]) => boolean) => {
    const m = rest.match(new RegExp(`\\s(?:${pattern})(?=[\\s,.]|$)`, 'i'));
    if (!m || !read(m as string[])) return false;
    rest = rest.replace(m[0], ' ');
    return true;
  };
  const date = (day: Day) => { out.dueDate = day; out.found.push({ kind: 'date', label: dayLabel(day, now) }); return true; };
  const time = (h: number, m: number) => {
    if (h > 23 || m > 59) return false;
    out.dueTime = `${pad(h)}:${pad(m)}`;
    out.found.push({ kind: 'time', label: timeLabel(out.dueTime) });
    return true;
  };

  void (take('(?:on )?day after tomorrow', () => date(addDays(now, 2)))
    || take('today', () => date(now))
    || take('tomorrow|tmrw', () => date(addDays(now, 1)))
    || take('in (\\d{1,3}) days?', (m) => date(addDays(now, Number(m[1]))))
    || take('next week', () => date(addDays(weekOf(now)[0]!, 7)))
    || take(`(?:(?:on|next|this) )?(${WEEKDAYS.join('|')})`, (m) =>
      date(addDays(now, ((WEEKDAYS.indexOf(m[1]!.toLowerCase()) - toDate(now).getDay() + 6) % 7) + 1)))
    || take(`(?:on )?(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS.join('|')})[a-z]*`, (m) => {
      const year = Number(now.slice(0, 4)), month = MONTHS.indexOf(m[2]!.toLowerCase());
      const on = (y: number) => new Date(y, month, Number(m[1]), 12);
      if (on(year).getMonth() !== month) return false;
      const day = toDay(on(year));
      return date(day < now ? toDay(on(year + 1)) : day);
    }));
  void (take('(?:at |by )?(\\d{1,2})(?:[:.](\\d{2}))? ?(am|pm)', (m) => {
      const h = Number(m[1]);
      return h >= 1 && h <= 12 && time((h % 12) + (m[3]!.toLowerCase() === 'pm' ? 12 : 0), Number(m[2] ?? 0));
    })
    || take('(?:at |by )?(\\d{1,2}):(\\d{2})', (m) => time(Number(m[1]), Number(m[2])))
    || take('(?:at )?noon', () => time(12, 0)));
  take('!(high|medium|low)', (m) => {
    out.priority = m[1]!.toLowerCase() as Priority;
    out.found.push({ kind: out.priority, label: `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1).toLowerCase()} priority` });
    return true;
  });
  take('#([^\\s,.]+)', (m) => {
    const list = lists.find((l) => l.name.toLowerCase().replace(/\s/g, '').startsWith(m[1]!.toLowerCase()));
    if (!list) return false;
    out.listId = list.id;
    out.found.push({ kind: `list-${list.color}`, label: list.name });
    return true;
  });
  out.title = rest.replace(/\s+([,.])/g, '$1').replace(/\s+/g, ' ').trim();
  return out;
}
