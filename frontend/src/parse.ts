import { addDays, dayLabel, timeLabel, toDate, toDay, weekOf, type Day } from './dates';
import type { List, Priority } from './api';

export type Repeat = { freq: 'week' | 'month'; days: number[]; ends: Day | null };
/** What a chip stands for. Removing the chip leaves that part of the sentence in the title. */
export type Part = 'date' | 'time' | 'repeat' | 'priority' | 'list';
export type Parsed = { title: string; dueDate?: Day; dueTime?: string; repeat?: Repeat; priority?: Priority; listId?: string; found: { part: Part | null; kind: string; label: string }[] };

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const SHORT: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NUMBERS = ['a', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const DAY = `(${WEEKDAYS.join('|')}|${Object.keys(SHORT).join('|')})`;
const pad = (n: number) => String(n).padStart(2, '0');
const weekday = (name: string) => SHORT[name.toLowerCase()] ?? WEEKDAYS.indexOf(name.toLowerCase());
const iso = (day: number) => day || 7;

export function repeatLabel({ freq, days, ends }: Repeat, now: Day) {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const sorted = [...days].sort();
  const base = freq === 'month' ? 'Every month' : sorted.length === 7 ? 'Every day' : sorted.join() === '1,2,3,4,5' ? 'Monday to Friday' : `Every ${sorted.map((d) => names[d - 1]).join(', ')}`;
  return ends ? `${base} until ${dayLabel(ends, now).replace(/^T/, 't')}` : base;
}

/** Marks where a part was taken out, so the words beside it know they are next to a gap. */
const GAP = '\u0001';
/** Words that can follow a date or time in the middle of a sentence: "lunch 1pm with Sara", but not "get 2 am radios". */
const AFTER = `$|${GAP}|[,.;!]|(?:with|about|at|to|for|in|from|and|before|after|regarding|by|on|near|via|if|or|until|till|every|daily|today|tomorrow|tmrw|tonight|kal|day after|next|this|morning|afternoon|evening|night|${DAY}|\\d{1,2}(?:[:.]\\d{2})? ?(?:am|pm|a\\.m|p\\.m|baje)|\\d{1,2}[:.]\\d{2})(?=\\s|$)`;

/**
 * Reads dates, times, repeats, lists and priorities out of a sentence such as "Pay rent tomorrow 5pm #personal !high".
 * A date without a word such as "on" or "by" only counts at the edge of the sentence, so ordinary words stay in the title.
 */
export function parseTask(text: string, lists: List[], now: Day, { skip, clock }: { skip?: ReadonlySet<Part>; clock?: string } = {}): Parsed {
  const out: Parsed = { title: '', found: [] };
  let rest = ` ${text.replace(/\s+/g, ' ')} `;
  /** Uses the first match that `read` accepts. `loose` parts need an edge or a neighbour that fits. */
  const take = (pattern: string, read: (m: string[]) => boolean, loose = false) => {
    for (const m of rest.matchAll(new RegExp(`(?<=\\s)(?:${pattern})(?=[\\s,.;]|$)`, 'gi'))) {
      const before = rest.slice(0, m.index).trimEnd(), after = rest.slice(m.index + m[0].length).trimStart();
      if (/\b(?:the|a|an|day after)$/i.test(before) || (/\d$/.test(m[0]) && /^(?:km|kgs?|g|ml|l|litres?|liters?|rs|rupees|pages?|%)\b/i.test(after))) continue;
      if (loose && before && !before.endsWith(GAP) && !new RegExp(`^(?:${AFTER})`, 'i').test(after)) continue;
      if (!read(m as string[])) continue;
      rest = `${rest.slice(0, m.index)}${GAP}${rest.slice(m.index + m[0].length)}`;
      return true;
    }
    return false;
  };
  const wants = (part: Part) => !skip?.has(part);
  const note = (part: Part, kind: string, label: string) => { out.found.push({ part, kind, label }); return true; };
  const date = (day: Day) => { out.dueDate = day; return true; };
  const real = (y: number, m: number, d: number) => { const at = new Date(y, m, d, 12); return at.getMonth() === m && at.getDate() === d ? toDay(at) : null; };
  const year = Number(now.slice(0, 4)), month = Number(now.slice(5, 7)) - 1;
  /** Without a year, the next time that date comes round. */
  const dated = (d: string, m: number, y?: string) => {
    if (y) { const day = real(y.length === 2 ? 2000 + Number(y) : Number(y), m, Number(d)); return day; }
    const day = real(year, m, Number(d));
    return day && day >= now ? day : real(year + 1, m, Number(d));
  };
  const nextWeekday = (name: string) => addDays(now, ((weekday(name) - toDate(now).getDay() + 6) % 7) + 1);
  const time = (h: number, m: number) => { if (h > 23 || m > 59) return false; out.dueTime = `${pad(h)}:${pad(m)}`; return true; };
  /** A bare hour means the part of the day people are usually awake for: 1 to 7 is afternoon or evening. */
  const bare = (h: number, m: number) => h >= 1 && h <= 12 && time(h < 8 ? h + 12 : h, m);
  const PRE = '(?:(?:on|by|for|before|due|from|starting) )';

  if (wants('priority')) take('!(high|medium|low)|(high|medium|low) priority', (m) => {
    const level = (m[1] ?? m[2])!.toLowerCase() as Priority;
    out.priority = level;
    return note('priority', level, `${level[0]!.toUpperCase()}${level.slice(1)} priority`);
  });
  if (wants('list')) take('#([^\\s,.]+)', (m) => {
    const list = lists.find((l) => l.name.toLowerCase().replace(/\s/g, '').startsWith(m[1]!.toLowerCase()));
    if (!list) return false;
    out.listId = list.id;
    return note('list', `list-${list.color}`, list.name);
  });

  if (wants('repeat')) {
    const every = (days: number[], freq: 'week' | 'month' = 'week') => { out.repeat = { freq, days, ends: null }; return true; };
    const all = [1, 2, 3, 4, 5, 6, 7], work = [1, 2, 3, 4, 5];
    void (take('(?:every|each) ?day|daily|everyday|roz', () => every(all), true)
      || take('(?:(?:every|each) weekday|(?:on )?weekdays|(?:from )?mon(?:day)?s? (?:to|-) fri(?:day)?s?)', () => every(work), true)
      || take('(?:every|each) weekend|(?:on )?weekends', () => every([6, 7]), true)
      || take(`(?:every|each) ((?:${DAY.slice(1, -1)})s?(?:(?:, ?| and | & |, and )(?:${DAY.slice(1, -1)})s?)*)`, (m) =>
        every([...new Set(m[1]!.split(/, ?and |, ?| and | & /).map((d) => iso(weekday(d in SHORT || WEEKDAYS.includes(d.toLowerCase()) ? d : d.replace(/s$/i, '')))))].sort()))
      || take('(?:every|each) month|monthly', () => every([], 'month'), true)
      || take('(?:every|each) week|weekly', () => every([]), true));
    if (out.repeat) take(`(?:until|till|upto|up to) (?:the )?(?:(\\d{1,2})(?:st|nd|rd|th)? ${MONTH}(?: (\\d{4}))?|${MONTH} (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?|(?:this )?(year ?end|end of (?:the )?year)|(?:this )?(month ?end|end of (?:the )?month))`, (m) => {
      const name = (m[2] ?? m[4])?.slice(0, 3).toLowerCase();
      const day = m[7] ? `${year}-12-31` : m[8] ? toDay(new Date(year, month + 1, 0, 12)) : dated((m[1] ?? m[5])!, MONTHS.indexOf(name!), m[3] ?? m[6]);
      if (!day) return false;
      out.repeat!.ends = day;
      return true;
    });
  }

  const withAmPm = () => take('(?:at |by |@ ?)?(\\d{1,2})(?:[:.](\\d{2}))? ?(a\\.?m|p\\.?m)\\.?', (m) => {
    const h = Number(m[1]);
    return h >= 1 && h <= 12 && time((h % 12) + (m[3]![0]!.toLowerCase() === 'p' ? 12 : 0), Number(m[2] ?? 0));
  }, true);
  if (wants('time')) withAmPm();

  if (wants('date')) void (take(`${PRE}?day after tomorrow|parso(?:n)?`, () => date(addDays(now, 2)), true)
    || take(`${PRE}?(?:today|aaj)`, () => date(now), true)
    || take('tonight', () => { if (wants('time') && !out.dueTime) out.dueTime = '20:00'; return date(now); }, true)
    || take(`${PRE}?(?:tomorrow|tmrw|tmr|kal)`, () => date(addDays(now, 1)), true)
    || take(`(?:in|after) (\\d{1,3}|${NUMBERS.join('|')}) (day|week)s?`, (m) => {
      const n = /^\d/.test(m[1]!) ? Number(m[1]) : Math.max(1, NUMBERS.indexOf(m[1]!.toLowerCase()));
      return date(addDays(now, n * (m[2]!.toLowerCase() === 'week' ? 7 : 1)));
    })
    || take(`${PRE}?next week`, () => date(addDays(weekOf(now)[0]!, 7)), true)
    || take(`${PRE}?next month`, () => date(toDay(new Date(year, month + 1, 1, 12))), true)
    || take(`${PRE}?(?:(?:this )?month ?end|end of (?:the |this )?month)`, () => date(toDay(new Date(year, month + 1, 0, 12))), true)
    || take(`${PRE}?(?:this |the )?weekend`, () => date(toDate(now).getDay() === 0 ? now : weekOf(now)[5]!), true)
    || take(`${PRE}?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}(?:,? (\\d{4}))?`, (m) => { const d = dated(m[1]!, MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()), m[3]); return !!d && date(d); }, true)
    || take(`${PRE}?${MONTH} (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?`, (m) => { const d = dated(m[2]!, MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase()), m[3]); return !!d && date(d); }, true)
    || take(`${PRE}?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`, (m) => { const d = Number(m[2]) >= 1 && Number(m[2]) <= 12 && dated(m[1]!, Number(m[2]) - 1, m[3]); return !!d && date(d); }, true)
    || take(`${PRE}?(?:the )?(\\d{1,2})(?:st|nd|rd|th)`, (m) => {
      const d = Number(m[1]), here = real(year, month, d), later = real(year, month + 1, d);
      return here && here >= now ? date(here) : !!later && date(later);
    }, true)
    || take(`(?:${PRE}|(?:${PRE}?(?:this|next|coming) ))${DAY}`, (m) => date(nextWeekday(m[1]!)))
    // On their own, "sun", "sat" and "wed" are usually other words.
    || take(`(${WEEKDAYS.join('|')}|mon|tues?|thur?s?|fri)`, (m) => date(nextWeekday(m[1]!)), true));

  if (wants('time') && !out.dueTime) void (withAmPm()
    || take('(?:at |by |@ ?)(\\d{1,2})[:.](\\d{2})', (m) => (Number(m[1]) > 12 || m[1]!.startsWith('0') ? time(Number(m[1]), Number(m[2])) : bare(Number(m[1]), Number(m[2]))), true)
    || take('(\\d{1,2}):(\\d{2})', (m) => (Number(m[1]) > 12 || m[1]!.startsWith('0') ? time(Number(m[1]), Number(m[2])) : bare(Number(m[1]), Number(m[2]))), true)
    || take('(?:at )?(\\d{1,2})(?:[:.](\\d{2}))? baje', (m) => bare(Number(m[1]), Number(m[2] ?? 0)), true)
    || take('(?:at )?noon', () => time(12, 0), true)
    || take('(?:at |@ ?)(\\d{1,2})(?: in the (morning|afternoon|evening))?', (m) => (m[2]?.toLowerCase() === 'morning' ? time(Number(m[1]), 0) : bare(Number(m[1]), 0)), true)
    || take('in the (morning|afternoon|evening)', (m) => time({ morning: 9, afternoon: 15, evening: 18 }[m[1]!.toLowerCase()]!, 0), true)
    // Right after a date: "tomorrow 3.30", "tomorrow evening 6", "tomorrow morning".
    || (() => {
      const m = rest.match(new RegExp(`${GAP} (?:(\\d{1,2})[.](\\d{2})|(morning|afternoon|evening|night)(?: (?:at )?(\\d{1,2})(?:[:.](\\d{2}))?)?)(?=[\\s,.;]*(?:$|${GAP}|(?:with|about|at|to|for|in|and|on)\\s))`, 'i'));
      if (!m) return false;
      const part = m[3]?.toLowerCase(), h = Number(m[1] ?? m[4] ?? 0), min = Number(m[2] ?? m[5] ?? 0);
      const ok = !part ? bare(h, min) : h ? time(part === 'morning' ? h % 12 : (h % 12) + 12, min) : time({ morning: 9, afternoon: 15, evening: 18, night: 21 }[part]!, 0);
      if (ok) rest = rest.replace(m[0], GAP);
      return ok;
    })());

  // A time that has passed means tomorrow, unless a day was given.
  const start = out.dueTime && clock && out.dueTime <= clock ? addDays(now, 1) : now;
  if (start !== now && !out.dueDate && !out.repeat) out.dueDate = start;
  if (out.repeat?.freq === 'week' && !out.repeat.days.length) out.repeat.days = [iso(toDate(out.dueDate ?? now).getDay())];
  if (out.repeat?.freq === 'week' && !out.dueDate) for (let d = start; ; d = addDays(d, 1)) if (out.repeat.days.includes(iso(toDate(d).getDay()))) { out.dueDate = d; break; }
  if (out.repeat) out.found.unshift({ part: 'repeat', kind: 'repeat', label: repeatLabel(out.repeat, now) });
  if (out.dueTime) out.found.unshift({ part: 'time', kind: 'time', label: timeLabel(out.dueTime) });
  if (out.dueDate) out.found.unshift({ part: 'date', kind: 'date', label: dayLabel(out.dueDate, now) });
  out.title = rest.replace(new RegExp(`\\b(?:by|for|from|due|at|before) ${GAP}`, 'gi'), GAP).replaceAll(GAP, ' ').replace(/\s+([,.;])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '');
  if (!out.dueDate && !skip?.size && /\b(?:every|daily|weekly|monthly|\d{1,2}(?:st|nd|rd|th))\b/i.test(out.title)) out.found.push({ part: null, kind: 'hint', label: 'No day found: today' });
  return out;
}
