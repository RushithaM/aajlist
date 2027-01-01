import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { Task } from '../api';
import { countOpen, plural, useBulk, useDesktop, useLists, useSummary, useTasks, useToday } from '../data';
import { addDays } from '../dates';
import { glide } from '../motion';
import { useKeys } from '../quick';
import { Empty, Head, Icon, Status, TaskRow, toast } from '../ui';
import { TaskDetail } from './TaskDetail';

const RECENT = 10;
/** Long groups open a part at a time. */
const PART = 20;
type Group = { key: string; title: string; tasks: Task[]; count: number };

/** The groups on screen for the chosen filter, list and search. The panel beside them picks its task from the same ones. */
function useGroups() {
  const day = useToday();
  const tasks = useTasks().data;
  const [params] = useSearchParams();
  const filter = params.get('show') ?? 'all', list = params.get('list'), q = params.get('q')?.trim().toLowerCase();
  if (!tasks) return null;
  const found = tasks.filter((t) => (!list || t.listId === list) && (!q || `${t.title}\n${t.notes}`.toLowerCase().includes(q)));
  const open = found.filter((t) => !t.completedAt);
  const done = found.filter((t) => t.completedAt).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));
  const tomorrow = addDays(day, 1);
  const earlier = done.filter((t) => t.dueDate !== day);
  const next = open.filter((t) => t.dueDate === tomorrow);
  // A repeating task shows its next day only. The calendar has the rest.
  const seen = new Set(next.map((t) => t.routineId));
  const later = open.filter((t) => t.dueDate > tomorrow && (!t.routineId || (!seen.has(t.routineId) && seen.add(t.routineId))));
  const all: Record<string, [string, Task[], number?]> = {
    overdue: ['Overdue', open.filter((t) => t.dueDate < day)],
    today: ['Today', found.filter((t) => t.dueDate === day).sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt))],
    tomorrow: ['Tomorrow', next], later: ['Later', later],
    earlier: ['Done', q ? earlier : earlier.slice(0, RECENT), earlier.length], done: ['Done', done],
  };
  const keys = filter === 'all' ? ['overdue', 'today', 'tomorrow', 'later', 'earlier'] : filter === 'upcoming' ? ['tomorrow', 'later'] : [filter];
  return keys.filter((k) => all[k]?.[1].length).map<Group>((k) => ({ key: k, title: all[k]![0], tasks: all[k]![1], count: all[k]![2] ?? all[k]![1].length }));
}

/** On wide screens the open task sits beside the list. */
export function TasksSplit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  const groups = useGroups();
  const shown = groups?.flatMap((g) => g.tasks) ?? [];
  const first = groups?.find((g) => g.key === 'today')?.tasks.find((t) => !t.completedAt) ?? shown.find((t) => !t.completedAt) ?? shown[0];
  const selected = id ?? first?.id;
  const move = (by: number) => {
    const ids = [...document.querySelectorAll<HTMLElement>('.tasks [data-row]')].map((el) => el.dataset.row!);
    const next = ids[Math.max(0, Math.min(ids.length - 1, ids.indexOf(selected ?? '') + by))];
    if (!next) return;
    navigate(`/tasks/${next}${search}`, { replace: true });
    document.querySelector(`[data-row="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  useKeys({
    j: () => move(1), arrowdown: () => move(1), k: () => move(-1), arrowup: () => move(-1),
    x: () => document.querySelector<HTMLElement>(`[data-row="${selected}"] .check`)?.click(),
  });
  return <Tasks selected={selected} panel={selected && <aside className="card panel" aria-label="Task details"><TaskDetail key={selected} taskId={selected} /></aside>} />;
}

export function Tasks({ selected, panel }: { selected?: string; panel?: React.ReactNode }) {
  const day = useToday();
  const tasks = useTasks();
  const lists = useLists();
  const groups = useGroups();
  const bulk = useBulk();
  const [params, setParams] = useSearchParams();
  const filter = params.get('show') ?? 'all', query = params.get('q');
  const [searching, setSearching] = useState(false);
  const view = params.toString();
  const [more, setMore] = useState({ view, extra: 0 });
  const limit = PART + (more.view === view ? more.extra : 0);
  const list = lists.data?.find((l) => l.id === params.get('list'));
  const desktop = useDesktop();
  const s = useSummary(day);
  useEffect(() => { if (query) setSearching(true); }, [query]);
  const change = (key: string, value: string | null) => setParams((old) => { if (value) old.set(key, value); else old.delete(key); return old; }, { replace: true });
  const filters = [['all', 'All'], ...(s.overdue.length || filter === 'overdue' ? [['overdue', 'Overdue']] : []), ['today', 'Today'], ['upcoming', 'Upcoming'], ['done', 'Done']] as [string, string][];
  const newTask = `/new${list ? `?list=${list.id}` : ''}`;

  /** Changes everything late in one go, and can put each task back on its own day. */
  const clear = (late: Task[], how: 'today' | 'done') => {
    const ids = late.map((t) => t.id);
    const undo = how === 'done' ? () => bulk.mutate({ ids, completed: false }) : () => {
      const byDay = new Map<string, string[]>();
      for (const t of late) byDay.set(t.dueDate, [...(byDay.get(t.dueDate) ?? []), t.id]);
      for (const [dueDate, some] of byDay) bulk.mutate({ ids: some, dueDate });
    };
    bulk.mutate(how === 'done' ? { ids, completed: true } : { ids, dueDate: day }, { onSuccess: () => toast(how === 'done' ? `${plural(ids.length, 'task')} marked done` : `${plural(ids.length, 'task')} moved to today`, { label: 'Undo', run: undo }) });
  };

  const body = !groups ? <Status error={tasks.error} retry={() => tasks.refetch()} />
    : groups.length ? groups.map(({ key, title, tasks: rows, count }) => (
      <section key={key}>
        <div className="group"><h2 className={key === 'overdue' ? 'overdue' : undefined}>{title}</h2><span>{plural(count, 'task')}</span>
          {key === 'overdue' && <span className="group-actions"><button type="button" disabled={bulk.isPending} onClick={() => clear(rows, 'today')}>Move to today</button><button type="button" disabled={bulk.isPending} onClick={() => clear(rows, 'done')}>Mark done</button></span>}
          {key === 'earlier' && count > rows.length && <span className="group-actions"><button type="button" onClick={() => change('show', 'done')}>See all</button></span>}</div>
        <ul className="card rows">{rows.slice(0, limit).map((t) =>
          <TaskRow key={t.id} task={t} today={day} tag={desktop} selected={t.id === selected} list={lists.data?.find((l) => l.id === t.listId)} />)}</ul>
        {rows.length > limit && <button type="button" className="button small quiet show-more" onClick={() => setMore({ view, extra: limit - PART + 50 })}>Show more</button>}
        {key === 'done' && <p className="hint">Tasks finished in the last 90 days. Older ones are in the calendar.</p>}
      </section>
    )) : query ? <Empty><p>Nothing matches “{query}”.</p></Empty> : filter === 'done' ? <Empty><p>Finished tasks will show here.</p></Empty> : filter === 'overdue' ? <Empty><p>Nothing is overdue.</p></Empty>
      : <Empty><p>{list ? `Nothing to do in ${list.name}.` : filter === 'all' ? 'No tasks yet. Add the first thing on your mind.' : 'Nothing here.'}</p><Link className="button quiet" to={newTask}>Add a task</Link></Empty>;
  return (
    <div className="page tasks-page">
      <Head title={list ? list.name : 'My tasks'} sub={!groups ? undefined : list ? `${countOpen(s.open.filter((t) => t.listId === list.id))} to do` : `${s.toDo} to do${s.hasStats ? `, ${s.doneToday} done today` : ''}`}>
        <Link className="icon-button" to="/lists" aria-label="Lists"><Icon name="list" size={20} /></Link>
        <button type="button" className="icon-button" aria-label="Search tasks" aria-expanded={searching} onClick={() => { if (searching) change('q', null); setSearching(!searching); }}><Icon name={searching ? 'close' : 'search'} size={20} /></button>
      </Head>
      {((searching && !desktop) || (desktop && query)) && <label className="search"><Icon name="search" size={19} />
        <input type="search" autoFocus={!desktop} aria-label="Search tasks" placeholder="Search tasks and notes" value={query ?? ''} onChange={(e) => change('q', e.target.value)} />
        {desktop && <button type="button" aria-label="Clear search" onClick={() => change('q', null)}><Icon name="close" size={18} /></button>}</label>}
      <div className="filter-bar">
        <div className="choices" role="group" aria-label="Filter tasks">
          {filters.map(([value, label]) => <button key={value} type="button" className="choice" aria-pressed={filter === value} onClick={() => glide(() => change('show', value === 'all' ? null : value))}>{label}</button>)}
        </div>
        {desktop && <Link className="button small" to={newTask}><Icon name="plus" size={19} weight={2} />New task</Link>}
      </div>
      {panel ? <div className="split"><div className="tasks">{body}</div>{panel}</div> : <div className="tasks">{body}</div>}
    </div>
  );
}
